import { planForWeek } from './schedule';
import { itemStatus } from './status';
import type { AppData, Entry, PersonIndex, PlanItem } from './types';
import { shiftWeek, weekIndex, weekNumber, type WeekKey } from './weeks';

/** 'Snel' telt alleen mee voor de snel-regel als de status niet "Nog niet gedaan" is. */
export function countsAsQuick(item: PlanItem, entry: Entry | undefined): boolean {
  return !!entry && entry.mode === 'snel' && itemStatus(item, entry) !== 'niet';
}

function entryOf(data: AppData, key: WeekKey, taskId: string): Entry | undefined {
  return data.weeks[key]?.entries?.[taskId];
}

/** Heeft persoon p in deze week bij minstens één hoofdtaak (meetellend) 'Snel' gedaan? */
export function personUsedQuick(data: AppData, key: WeekKey, p: PersonIndex): boolean {
  if (weekIndex(data.settings.startMonday, key) < 0) return false;
  return planForWeek(data, key).some(
    (it) => it.person === p && countsAsQuick(it, entryOf(data, key, it.taskId)),
  );
}

export interface Execution {
  key: WeekKey;
  index: number;
  quick: boolean;
}

/** Alle uitvoeringen (status ≠ "Nog niet gedaan") van een taak, op volgorde. */
export function executionsOf(data: AppData, taskId: string): Execution[] {
  const out: Execution[] = [];
  for (const [key, rec] of Object.entries(data.weeks)) {
    const entry = rec.entries?.[taskId];
    if (!entry) continue;
    const index = weekIndex(data.settings.startMonday, key);
    if (index < 0) continue;
    const item = planForWeek(data, key).find((it) => it.taskId === taskId);
    if (!item || itemStatus(item, entry) === 'niet') continue;
    out.push({ key, index, quick: entry.mode === 'snel' });
  }
  return out.sort((a, b) => a.index - b.index);
}

export interface QuickCheck {
  allowed: boolean;
  reason?: string;
}

export const REASON_PERSON = 'Vorige week was snel — deze week grondig';
export const REASON_TASK = 'Vorige beurt was snel — deze keer grondig';

/** Is persoon p in deze week geblokkeerd voor 'Snel' (variant per persoon)? */
export function personMustBeThorough(data: AppData, key: WeekKey, p: PersonIndex): boolean {
  return personUsedQuick(data, shiftWeek(key, -1), p);
}

/** Is de vorige uitvoering van deze taak 'Snel' geweest (variant per taak)? */
export function taskMustBeThorough(data: AppData, key: WeekKey, taskId: string): boolean {
  const idx = weekIndex(data.settings.startMonday, key);
  const prev = executionsOf(data, taskId).filter((e) => e.index < idx);
  return prev.length > 0 && prev[prev.length - 1].quick;
}

/** Mag voor deze taak in deze week 'Snel' gekozen worden? */
export function quickAllowed(data: AppData, key: WeekKey, taskId: string): QuickCheck {
  const item = planForWeek(data, key).find((it) => it.taskId === taskId);
  if (!item) return { allowed: false };
  if (data.settings.quickRule === 'per-persoon') {
    return personMustBeThorough(data, key, item.person)
      ? { allowed: false, reason: REASON_PERSON }
      : { allowed: true };
  }
  return taskMustBeThorough(data, key, taskId)
    ? { allowed: false, reason: REASON_TASK }
    : { allowed: true };
}

/**
 * Alle schendingen van de snel-regel in de gegevens. Wordt gebruikt om te
 * controleren of een wijziging een nieuwe schending veroorzaakt; in dat geval
 * wordt de wijziging geblokkeerd.
 */
export function violations(data: AppData): Set<string> {
  const out = new Set<string>();
  if (data.settings.quickRule === 'per-persoon') {
    for (const key of Object.keys(data.weeks)) {
      for (const p of [0, 1] as PersonIndex[]) {
        const next = shiftWeek(key, 1);
        if (personUsedQuick(data, key, p) && personUsedQuick(data, next, p)) {
          out.add(`p|${p}|${key}|${next}`);
        }
      }
    }
  } else {
    for (const t of data.tasks) {
      const ex = executionsOf(data, t.id);
      for (let i = 1; i < ex.length; i++) {
        if (ex[i - 1].quick && ex[i].quick) out.add(`t|${t.id}|${ex[i - 1].key}|${ex[i].key}`);
      }
    }
  }
  return out;
}

/** Geeft een foutmelding als `after` een schending bevat die `before` nog niet had. */
export function newViolationMessage(before: AppData, after: AppData, changedKey: WeekKey): string | null {
  const old = violations(before);
  const added = [...violations(after)].filter((v) => !old.has(v));
  if (added.length === 0) return null;
  const [kind, who, a, b] = added[0].split('|');
  if (kind === 'p') {
    const name = after.settings.names[Number(who)];
    if (a === changedKey) {
      return `Dit kan niet: ${name} heeft in week ${weekNumber(b)} al iets 'Snel' gedaan. 'Snel' mag nooit twee weken achter elkaar. Zet eerst week ${weekNumber(b)} op 'Grondig'.`;
    }
    return `Dit kan niet: ${name} heeft vorige week (week ${weekNumber(a)}) al iets 'Snel' gedaan. Deze week moet grondig.`;
  }
  const task = after.tasks.find((t) => t.id === who)?.name ?? who;
  if (a === changedKey) {
    return `Dit kan niet: de volgende beurt van "${task}" (week ${weekNumber(b)}) staat al op 'Snel'. 'Snel' mag nooit twee keer achter elkaar.`;
  }
  if (b === changedKey) {
    return `Dit kan niet: de vorige beurt van "${task}" (week ${weekNumber(a)}) was al 'Snel'. Deze beurt moet grondig.`;
  }
  return `Dit kan niet: dan zouden twee beurten van "${task}" (week ${weekNumber(a)} en ${weekNumber(b)}) direct na elkaar 'Snel' zijn.`;
}
