import { newViolationMessage, quickAllowed } from './quickRule';
import { basePlanForWeek, computeBasePlan, isWeekly, other, planForWeek } from './schedule';
import { DEFAULT_ENTRY, itemStatus, requiredSubtasks } from './status';
import { countSubtasks, findSubtask, freqToText, hasChildren, leaves, parseFreq } from './subtasks';
import type { AppData, Entry, Mode, PersonIndex, Result, Settings, Status, Subtask, Task } from './types';
import { keyFromIndex, mondayOf, parseDate, toIsoDate, weekIndex, weekKeyOf, type WeekKey } from './weeks';

export function newId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const clone = <T,>(v: T): T => structuredClone(v);
const fail = (error: string): Result => ({ ok: false, error });
const ok = (data: AppData): Result => ({ ok: true, data });

export function currentWeekKey(today: Date): WeekKey {
  return weekKeyOf(today);
}

export type WeekPhase = 'voor-start' | 'verleden' | 'huidig' | 'toekomst';

export function weekPhase(data: AppData, key: WeekKey, today: Date): WeekPhase {
  const idx = weekIndex(data.settings.startMonday, key);
  if (idx < 0) return 'voor-start';
  const cur = weekIndex(data.settings.startMonday, currentWeekKey(today));
  if (idx < cur) return 'verleden';
  if (idx === cur) return 'huidig';
  return 'toekomst';
}

/** Afvinken kan in de huidige en eerdere weken (vanaf de startweek). */
export function canCheckOff(data: AppData, key: WeekKey, today: Date): boolean {
  const p = weekPhase(data, key, today);
  return p === 'verleden' || p === 'huidig';
}

/**
 * Legt het basisrooster vast van alle verstreken weken die nog geen vastgelegd
 * rooster hebben. Wordt aangeroepen vóór elke wijziging aan taken, subtaken of
 * de pakketverdeling, zodat de geschiedenis niet met terugwerkende kracht verandert.
 */
export function freezePastWeeks(data: AppData, today: Date): AppData {
  const out = clone(data);
  const cur = weekIndex(out.settings.startMonday, currentWeekKey(today));
  for (let i = 0; i < cur; i++) {
    const key = keyFromIndex(out.settings.startMonday, i);
    const rec = (out.weeks[key] ??= {});
    if (!rec.snapshot) rec.snapshot = computeBasePlan(data, i);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Afvinken
// ---------------------------------------------------------------------------

function updateEntry(
  data: AppData,
  key: WeekKey,
  taskId: string,
  today: Date,
  fn: (entry: Entry, subtasks: Subtask[]) => Entry | string,
): Result {
  if (!canCheckOff(data, key, today)) {
    return fail(
      weekPhase(data, key, today) === 'toekomst'
        ? 'Toekomstige weken zijn alleen-lezen. Ruilen kan wel.'
        : 'Deze week valt vóór de startweek.',
    );
  }
  const item = planForWeek(data, key).find((it) => it.taskId === taskId);
  if (!item) return fail('Deze taak staat deze week niet op het rooster.');
  const current = data.weeks[key]?.entries?.[taskId] ?? DEFAULT_ENTRY;
  const next = fn(clone(current), item.subtasks);
  if (typeof next === 'string') return fail(next);

  const after = clone(data);
  const rec = (after.weeks[key] ??= {});
  rec.entries = { ...(rec.entries ?? {}), [taskId]: next };

  const msg = newViolationMessage(data, after, key);
  return msg ? fail(msg) : ok(after);
}

export function setMode(data: AppData, key: WeekKey, taskId: string, mode: Mode, today: Date): Result {
  const current = data.weeks[key]?.entries?.[taskId]?.mode ?? 'grondig';
  if (mode === 'snel' && current !== 'snel') {
    const check = quickAllowed(data, key, taskId);
    if (!check.allowed) return fail(`'Snel' kan nu niet: ${check.reason ?? 'niet toegestaan'}.`);
  }
  return updateEntry(data, key, taskId, today, (e) => ({ ...e, mode }));
}

export function setManualStatus(data: AppData, key: WeekKey, taskId: string, status: Status, today: Date): Result {
  return updateEntry(data, key, taskId, today, (e, subs) =>
    leaves(subs).length > 0
      ? 'Deze taak heeft subtaken; de status volgt uit de afgevinkte subtaken.'
      : { ...e, manualStatus: status },
  );
}

/**
 * Vinkt een subtaak af of uit. Bij een subtaak met onderdelen worden alle
 * onderdelen in één keer afgevinkt (of uitgevinkt als ze al allemaal af waren).
 */
export function toggleSubtask(data: AppData, key: WeekKey, taskId: string, subtaskId: string, today: Date): Result {
  return updateEntry(data, key, taskId, today, (e, subs) => {
    const found = findSubtask(subs, subtaskId);
    if (!found) return 'Onbekende subtaak.';
    const set = new Set(e.checked);
    const targets = hasChildren(found.item) ? found.item.children!.map((c) => c.id) : [subtaskId];
    const allOn = targets.every((id) => set.has(id));
    for (const id of targets) {
      if (allOn) set.delete(id);
      else set.add(id);
    }
    return { ...e, checked: leaves(subs).filter((s) => set.has(s.id)).map((s) => s.id) };
  });
}

/**
 * "Alles afvinken": vinkt alle subtaken af die voor "Helemaal klaar" nodig zijn
 * (bij Snel dus de basis-subtaken). Met `checked = false` wordt alles uitgevinkt.
 */
export function checkAll(data: AppData, key: WeekKey, taskId: string, checked: boolean, today: Date): Result {
  return updateEntry(data, key, taskId, today, (e, subs) => {
    const all = leaves(subs);
    if (all.length === 0) return 'Deze taak heeft geen subtaken.';
    if (!checked) return { ...e, checked: [] };
    const set = new Set([...e.checked, ...requiredSubtasks(subs, e.mode).map((s) => s.id)]);
    return { ...e, checked: all.filter((s) => set.has(s.id)).map((s) => s.id) };
  });
}

// ---------------------------------------------------------------------------
// Ruilen (alleen voor één week)
// ---------------------------------------------------------------------------

function applySwaps(data: AppData, key: WeekKey, taskIds: string[], target: (p: PersonIndex) => PersonIndex): Result {
  if (weekIndex(data.settings.startMonday, key) < 0) return fail('Deze week valt vóór de startweek.');
  const base = basePlanForWeek(data, key);
  const plan = planForWeek(data, key);
  const after = clone(data);
  const rec = (after.weeks[key] ??= {});
  const swaps = { ...(rec.swaps ?? {}) };
  for (const taskId of taskIds) {
    const b = base.find((it) => it.taskId === taskId);
    const cur = plan.find((it) => it.taskId === taskId);
    if (!b || !cur) return fail('Deze taak staat deze week niet op het rooster.');
    const next = target(cur.person);
    if (next === b.person) delete swaps[taskId];
    else swaps[taskId] = next;
  }
  if (Object.keys(swaps).length) rec.swaps = swaps;
  else delete rec.swaps;
  const msg = newViolationMessage(data, after, key);
  return msg ? fail(msg) : ok(after);
}

/** Ruilt één taak naar de andere persoon, alleen voor deze week. */
export function swapTask(data: AppData, key: WeekKey, taskId: string): Result {
  return applySwaps(data, key, [taskId], other);
}

/** Ruilt alle taken van deze week (bijv. bij vakantie of ziekte). */
export function swapAll(data: AppData, key: WeekKey): Result {
  return applySwaps(data, key, planForWeek(data, key).map((it) => it.taskId), other);
}

/** Geeft alle taken van deze week aan één persoon. */
export function assignAllTo(data: AppData, key: WeekKey, person: PersonIndex): Result {
  return applySwaps(data, key, planForWeek(data, key).map((it) => it.taskId), () => person);
}

export function resetSwaps(data: AppData, key: WeekKey): Result {
  const after = clone(data);
  if (after.weeks[key]) delete after.weeks[key].swaps;
  const msg = newViolationMessage(data, after, key);
  return msg ? fail(msg) : ok(after);
}

// ---------------------------------------------------------------------------
// Hoofdtaken beheren
// ---------------------------------------------------------------------------

function validateTask(t: Task): string | null {
  if (!t.name.trim()) return 'Geef de taak een naam.';
  if (!(t.durationMin > 0)) return 'De duur moet groter zijn dan 0.';
  if (!Number.isInteger(t.intervalWeeks) || t.intervalWeeks < 1) return 'De frequentie moet een heel aantal weken (≥ 1) zijn.';
  if (!Number.isInteger(t.offsetWeeks) || t.offsetWeeks < 0) return 'De eerste week moet 0 of hoger zijn.';
  return null;
}

export function addTask(data: AppData, task: Omit<Task, 'id'>, today: Date): Result {
  const t: Task = { ...task, id: newId('taak'), name: task.name.trim() };
  const err = validateTask(t);
  if (err) return fail(err);
  const out = freezePastWeeks(data, today);
  out.tasks.push(t);
  out.subtasks[t.id] = [];
  return ok(out);
}

export function updateTask(data: AppData, id: string, patch: Partial<Omit<Task, 'id'>>, today: Date): Result {
  const existing = data.tasks.find((t) => t.id === id);
  if (!existing) return fail('Onbekende taak.');
  const t: Task = { ...existing, ...patch, name: (patch.name ?? existing.name).trim() };
  if (isWeekly(t)) t.offsetWeeks = 0;
  const err = validateTask(t);
  if (err) return fail(err);
  const out = freezePastWeeks(data, today);
  out.tasks = out.tasks.map((x) => (x.id === id ? t : x));
  return ok(out);
}

export function deleteTask(data: AppData, id: string, today: Date): Result {
  if (!data.tasks.some((t) => t.id === id)) return fail('Onbekende taak.');
  const out = freezePastWeeks(data, today);
  out.tasks = out.tasks.filter((t) => t.id !== id);
  delete out.subtasks[id];
  if (out.settings.anchorTaskId === id) {
    out.settings.anchorTaskId = out.tasks.find(isWeekly)?.id ?? '';
  }
  return ok(out);
}

export function moveTask(data: AppData, id: string, delta: -1 | 1): Result {
  const i = data.tasks.findIndex((t) => t.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= data.tasks.length) return ok(data);
  const out = clone(data);
  [out.tasks[i], out.tasks[j]] = [out.tasks[j], out.tasks[i]];
  return ok(out);
}

// ---------------------------------------------------------------------------
// Subtaken beheren
// ---------------------------------------------------------------------------

function withSubtasks(data: AppData, taskId: string, today: Date, fn: (list: Subtask[]) => Subtask[] | string): Result {
  if (!data.tasks.some((t) => t.id === taskId)) return fail('Onbekende taak.');
  const next = fn(clone(data.subtasks[taskId] ?? []));
  if (typeof next === 'string') return fail(next);
  const out = freezePastWeeks(data, today);
  out.subtasks[taskId] = next;
  return ok(out);
}

/** Voegt een subtaak toe, of een onderdeel onder subtaak `parentId`. */
export function addSubtask(
  data: AppData,
  taskId: string,
  name: string,
  basic: boolean,
  today: Date,
  parentId?: string,
): Result {
  const n = name.trim();
  if (!n) return fail('Geef de subtaak een naam.');
  const item: Subtask = { id: newId('sub'), name: n, basic };
  return withSubtasks(data, taskId, today, (l) => {
    if (!parentId) return [...l, item];
    const found = findSubtask(l, parentId);
    if (!found) return 'Onbekende subtaak.';
    if (found.parent) return 'Onderdelen kunnen maar één niveau diep.';
    found.item.children = [...(found.item.children ?? []), item];
    return l;
  });
}

export function updateSubtask(
  data: AppData,
  taskId: string,
  subId: string,
  patch: Partial<Omit<Subtask, 'id' | 'children'>>,
  today: Date,
): Result {
  if (patch.name !== undefined && !patch.name.trim()) return fail('Een subtaak moet een naam hebben.');
  return withSubtasks(data, taskId, today, (l) => {
    const found = findSubtask(l, subId);
    if (!found) return 'Onbekende subtaak.';
    const next: Subtask = { ...found.item, ...patch, name: (patch.name ?? found.item.name).trim() };
    if ('freq' in patch && !patch.freq) delete next.freq;
    found.siblings[found.index] = next;
    return l;
  });
}

/** Verwijdert een subtaak (met haar onderdelen). */
export function deleteSubtask(data: AppData, taskId: string, subId: string, today: Date): Result {
  return withSubtasks(data, taskId, today, (l) => {
    const found = findSubtask(l, subId);
    if (!found) return l;
    found.siblings.splice(found.index, 1);
    if (found.parent && found.parent.children!.length === 0) delete found.parent.children;
    return l;
  });
}

/** Verplaatst een subtaak naar positie `to` binnen dezelfde lijst (dezelfde bovenliggende subtaak). */
export function moveSubtask(data: AppData, taskId: string, subId: string, to: number, today: Date): Result {
  return withSubtasks(data, taskId, today, (l) => {
    const found = findSubtask(l, subId);
    if (!found || to < 0 || to >= found.siblings.length) return l;
    const [item] = found.siblings.splice(found.index, 1);
    found.siblings.splice(to, 0, item);
    return l;
  });
}

// ---------------------------------------------------------------------------
// Import / export van subtaken
// ---------------------------------------------------------------------------

export interface SubtaskJson {
  naam: string;
  basis?: boolean;
  frequentie?: string;
  subtaken?: SubtaskJson[];
}
export type SubtaskExport = Record<string, SubtaskJson[]>;

function toJson(s: Subtask): SubtaskJson {
  const out: SubtaskJson = { naam: s.name, basis: s.basic };
  const f = freqToText(s.freq);
  if (f) out.frequentie = f;
  if (hasChildren(s)) out.subtaken = s.children!.map(toJson);
  return out;
}

export function exportSubtasks(data: AppData): SubtaskExport {
  const out: SubtaskExport = {};
  for (const t of data.tasks) out[t.id] = (data.subtasks[t.id] ?? []).map(toJson);
  return out;
}

const normalizeKey = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');

/** Zoekt een taak bij een importsleutel: op id, op naam of op het eerste woord van de naam. */
export function findTaskForKey(tasks: Task[], key: string): Task | undefined {
  const k = normalizeKey(key);
  return (
    tasks.find((t) => normalizeKey(t.id) === k) ??
    tasks.find((t) => normalizeKey(t.name) === k) ??
    tasks.find((t) => normalizeKey(t.name.split(/[\s/]/)[0]) === k)
  );
}

export interface ImportSummary {
  perTask: { taskId: string; taskName: string; count: number }[];
}

function parseItems(raw: unknown, where: string, depth: number): Subtask[] | string {
  if (!Array.isArray(raw)) return `${where} moet een lijst zijn.`;
  const items: Subtask[] = [];
  for (const [i, r] of raw.entries()) {
    const at = `${where}, item ${i + 1}`;
    if (typeof r === 'string' && r.trim()) {
      items.push({ id: newId('sub'), name: r.trim(), basic: false });
      continue;
    }
    const o = r as Partial<Record<keyof SubtaskJson, unknown>>;
    if (!o || typeof o !== 'object' || typeof o.naam !== 'string' || !o.naam.trim()) return `${at}: elk item heeft een "naam" nodig.`;
    if (o.basis !== undefined && typeof o.basis !== 'boolean') return `${at}: "basis" moet true of false zijn.`;
    const freq = parseFreq(o.frequentie);
    if (freq === 'ongeldig') return `${at}: onbekende "frequentie" (gebruik bijv. "maandelijks" of "elke 2 weken").`;
    const item: Subtask = { id: newId('sub'), name: o.naam.trim(), basic: o.basis === true };
    if (freq) item.freq = freq;
    if (o.subtaken !== undefined) {
      if (depth >= 1) return `${at}: onderdelen kunnen maar één niveau diep.`;
      const kids = parseItems(o.subtaken, `${at} ("${item.name}")`, depth + 1);
      if (typeof kids === 'string') return kids;
      if (kids.length) item.children = kids;
    }
    items.push(item);
  }
  return items;
}

/**
 * Importeert subtaken. Formaat:
 * `{ "badkamer": [{ "naam": "Douche", "subtaken": [{ "naam": "Doucheputje" }] },
 *                 { "naam": "Douchemat", "frequentie": "maandelijks", "basis": false }] }`
 * - 'vervangen': de lijst van elke genoemde hoofdtaak wordt vervangen.
 * - 'toevoegen': de subtaken worden achteraan toegevoegd.
 */
export function importSubtasks(
  data: AppData,
  json: string,
  mode: 'vervangen' | 'toevoegen',
  today: Date,
): Result<{ data: AppData; summary: ImportSummary }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (e) {
    return { ok: false, error: `Geen geldige JSON: ${(e as Error).message}` };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Verwacht een object, bijv. { "badkamer": [ { "naam": "…", "basis": true } ] }.' };
  }
  const unknownKeys: string[] = [];
  const mapped: { task: Task; items: Subtask[] }[] = [];
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    const task = findTaskForKey(data.tasks, key);
    if (!task) {
      unknownKeys.push(key);
      continue;
    }
    const items = parseItems(value, `"${key}"`, 0);
    if (typeof items === 'string') return { ok: false, error: items };
    mapped.push({ task, items });
  }
  if (unknownKeys.length) {
    const known = data.tasks.map((t) => `"${t.id}"`).join(', ');
    return {
      ok: false,
      error: `Onbekende hoofdtaak: ${unknownKeys.map((k) => `"${k}"`).join(', ')}. Gebruik een van: ${known}.`,
    };
  }
  if (mapped.length === 0) return { ok: false, error: 'Er staan geen hoofdtaken in de JSON.' };

  const out = freezePastWeeks(data, today);
  for (const { task, items } of mapped) {
    out.subtasks[task.id] = mode === 'vervangen' ? items : [...(out.subtasks[task.id] ?? []), ...items];
  }
  return {
    ok: true,
    data: {
      data: out,
      summary: { perTask: mapped.map(({ task, items }) => ({ taskId: task.id, taskName: task.name, count: countSubtasks(items) })) },
    },
  };
}

// ---------------------------------------------------------------------------
// Instellingen
// ---------------------------------------------------------------------------

export function updateSettings(data: AppData, patch: Partial<Settings>, today: Date): Result {
  const next: Settings = { ...data.settings, ...patch };
  if (patch.names) {
    next.names = [patch.names[0], patch.names[1]];
  }
  if (patch.startMonday !== undefined) {
    const d = parseDate(patch.startMonday);
    if (Number.isNaN(d.getTime())) return fail('Ongeldige startdatum.');
    next.startMonday = toIsoDate(mondayOf(d));
  }
  // Wijzigingen aan de pakketverdeling werken niet met terugwerkende kracht.
  const affectsPlan = patch.anchorPerson !== undefined || patch.anchorTaskId !== undefined;
  const base = affectsPlan ? freezePastWeeks(data, today) : clone(data);
  base.settings = next;
  return ok(base);
}

// ---------------------------------------------------------------------------
// Totalen
// ---------------------------------------------------------------------------

export interface PersonTotals {
  assignedMin: number;
  doneMin: number;
  /** Aantal taken met status ≠ "Nog niet gedaan". */
  executed: number;
  /** Waarvan grondig. */
  thorough: number;
  allDone: boolean;
  count: number;
}

export function weekTotals(data: AppData, key: WeekKey): [PersonTotals, PersonTotals] {
  const empty = (): PersonTotals => ({ assignedMin: 0, doneMin: 0, executed: 0, thorough: 0, allDone: false, count: 0 });
  const res: [PersonTotals, PersonTotals] = [empty(), empty()];
  for (const it of planForWeek(data, key)) {
    const entry = data.weeks[key]?.entries?.[it.taskId];
    const status = itemStatus(it, entry);
    const t = res[it.person];
    t.count++;
    t.assignedMin += it.durationMin;
    if (status === 'klaar') t.doneMin += it.durationMin;
    if (status !== 'niet') {
      t.executed++;
      if ((entry?.mode ?? 'grondig') === 'grondig') t.thorough++;
    }
  }
  for (const t of res) t.allDone = t.count > 0 && t.doneMin === t.assignedMin;
  return res;
}

export function formatHours(min: number): string {
  const h = min / 60;
  const s = Number.isInteger(h) ? String(h) : h.toFixed(2).replace(/0$/, '').replace('.', ',');
  return `${s} u`;
}
