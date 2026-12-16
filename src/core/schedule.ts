import type { AppData, PersonIndex, PlanItem, Task } from './types';
import { activeSubtasks } from './subtasks';
import { keyFromIndex, mondayOfKey, weekIndex, type WeekKey } from './weeks';

export const other = (p: PersonIndex): PersonIndex => (p === 0 ? 1 : 0);
const parity = (n: number) => ((n % 2) + 2) % 2;

export const isWeekly = (t: Task) => t.intervalWeeks <= 1;

export interface Partition {
  /** Taak-ids van pakket 1 (bevat altijd de ankertaak, indien wekelijks). */
  pkg1: string[];
  pkg2: string[];
  pkg1Min: number;
  pkg2Min: number;
  /** Welk pakket het lichtste is (bij gelijke duur: pakket 1). */
  lighter: 1 | 2;
}

const BRUTE_FORCE_LIMIT = 20;

/**
 * Verdeelt de wekelijkse taken over twee pakketten met een zo klein mogelijk
 * verschil in duur. Deterministisch: bij gelijk verschil wint de verdeling met
 * het kleinste verschil in aantal taken, daarna de eerste in vaste volgorde.
 */
export function partitionWeekly(tasks: Task[], anchorTaskId: string): Partition {
  const weekly = tasks.filter(isWeekly);
  const n = weekly.length;
  if (n === 0) return { pkg1: [], pkg2: [], pkg1Min: 0, pkg2Min: 0, lighter: 1 };

  let anchorIdx = weekly.findIndex((t) => t.id === anchorTaskId);
  if (anchorIdx < 0) anchorIdx = 0;
  const total = weekly.reduce((s, t) => s + t.durationMin, 0);

  let inPkg1: boolean[];
  if (n <= BRUTE_FORCE_LIMIT) {
    let best = -1;
    let bestDiff = Infinity;
    let bestCountDiff = Infinity;
    for (let mask = 0; mask < 1 << n; mask++) {
      if (!(mask & (1 << anchorIdx))) continue; // ankertaak zit altijd in pakket 1
      let sum = 0;
      let count = 0;
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i)) {
          sum += weekly[i].durationMin;
          count++;
        }
      }
      const diff = Math.abs(total - 2 * sum);
      const countDiff = Math.abs(n - 2 * count);
      if (diff < bestDiff || (diff === bestDiff && countDiff < bestCountDiff)) {
        best = mask;
        bestDiff = diff;
        bestCountDiff = countDiff;
      }
    }
    inPkg1 = weekly.map((_, i) => (best & (1 << i)) !== 0);
  } else {
    // Greedy (langste taak eerst) voor grote aantallen taken.
    const order = weekly
      .map((t, i) => ({ t, i }))
      .sort((a, b) => b.t.durationMin - a.t.durationMin || a.t.id.localeCompare(b.t.id));
    inPkg1 = weekly.map(() => false);
    let s1 = 0;
    let s2 = 0;
    for (const { t, i } of order) {
      if (s1 <= s2) {
        inPkg1[i] = true;
        s1 += t.durationMin;
      } else s2 += t.durationMin;
    }
    if (!inPkg1[anchorIdx]) inPkg1 = inPkg1.map((v) => !v);
  }

  const pkg1 = weekly.filter((_, i) => inPkg1[i]);
  const pkg2 = weekly.filter((_, i) => !inPkg1[i]);
  const pkg1Min = pkg1.reduce((s, t) => s + t.durationMin, 0);
  const pkg2Min = pkg2.reduce((s, t) => s + t.durationMin, 0);
  return {
    pkg1: pkg1.map((t) => t.id),
    pkg2: pkg2.map((t) => t.id),
    pkg1Min,
    pkg2Min,
    lighter: pkg1Min <= pkg2Min ? 1 : 2,
  };
}

/** Wie heeft pakket 1 in week `index`? In de startweek de ankerpersoon, daarna om en om. */
export function pkg1Owner(data: AppData, index: number): PersonIndex {
  const a = data.settings.anchorPerson;
  return parity(index) === 0 ? a : other(a);
}

/** Of een periodieke taak in week `index` op het rooster staat. */
export function occursInWeek(task: Task, index: number): boolean {
  if (index < 0) return false;
  if (isWeekly(task)) return true;
  const rel = index - task.offsetWeeks;
  return rel >= 0 && rel % task.intervalWeeks === 0;
}

/**
 * Basisrooster (zonder handmatige ruil) berekend uit de huidige taken.
 * - Wekelijkse taken: twee pakketten die elke week van persoon wisselen.
 * - Periodieke taken: om en om; de eerste beurt gaat naar wie in die week het lichtste pakket heeft.
 */
export function computeBasePlan(data: AppData, index: number): PlanItem[] {
  if (index < 0) return [];
  const part = partitionWeekly(data.tasks, data.settings.anchorTaskId);
  const owner1 = pkg1Owner(data, index);
  const lightOwnerAt = (i: number): PersonIndex =>
    part.lighter === 1 ? pkg1Owner(data, i) : other(pkg1Owner(data, i));

  const monday = mondayOfKey(keyFromIndex(data.settings.startMonday, index));
  const items: PlanItem[] = [];
  for (const t of data.tasks) {
    if (!occursInWeek(t, index)) continue;
    let person: PersonIndex;
    let pkg: 0 | 1 | 2;
    if (isWeekly(t)) {
      pkg = part.pkg1.includes(t.id) ? 1 : 2;
      person = pkg === 1 ? owner1 : other(owner1);
    } else {
      pkg = 0;
      const occurrence = (index - t.offsetWeeks) / t.intervalWeeks;
      const first = lightOwnerAt(t.offsetWeeks);
      person = parity(occurrence) === 0 ? first : other(first);
    }
    items.push({
      taskId: t.id,
      name: t.name,
      icon: t.icon,
      durationMin: t.durationMin,
      person,
      periodic: !isWeekly(t),
      pkg,
      subtasks: activeSubtasks(data.subtasks[t.id] ?? [], index, monday),
    });
  }
  return items;
}

/** Basisrooster voor een week: het vastgelegde rooster als dat er is, anders berekend. */
export function basePlanForWeek(data: AppData, key: WeekKey): PlanItem[] {
  const idx = weekIndex(data.settings.startMonday, key);
  if (idx < 0) return [];
  return data.weeks[key]?.snapshot ?? computeBasePlan(data, idx);
}

/** Definitief rooster voor een week, inclusief handmatige ruil. */
export function planForWeek(data: AppData, key: WeekKey): PlanItem[] {
  const base = basePlanForWeek(data, key);
  const swaps = data.weeks[key]?.swaps ?? {};
  return base.map((it) => (swaps[it.taskId] !== undefined ? { ...it, person: swaps[it.taskId] } : it));
}

export function planForIndex(data: AppData, index: number): PlanItem[] {
  return planForWeek(data, keyFromIndex(data.settings.startMonday, index));
}

/** Of de taak deze week afwijkt van het basisrooster. */
export function isSwapped(data: AppData, key: WeekKey, taskId: string): boolean {
  const override = data.weeks[key]?.swaps?.[taskId];
  if (override === undefined) return false;
  const base = basePlanForWeek(data, key).find((it) => it.taskId === taskId);
  return !!base && base.person !== override;
}
