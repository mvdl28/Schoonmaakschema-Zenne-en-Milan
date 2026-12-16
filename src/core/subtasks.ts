import type { Subtask, SubtaskFreq } from './types';

/**
 * Subtaken vormen een boom van één niveau diep: een subtaak kan
 * onderliggende subtaken hebben (bijv. "Douche" → "Douchewanden", "Doucheputje").
 * Afvinken en de status gaan over de "bladeren": subtaken zonder onderliggende
 * subtaken. Een bovenliggende subtaak is afgevinkt als al haar onderdelen dat zijn.
 */

export const hasChildren = (s: Subtask) => (s.children?.length ?? 0) > 0;

/** Alle afvinkbare subtaken (bladeren). `basic` geldt ook als de bovenliggende subtaak basis is. */
export function leaves(list: Subtask[]): Subtask[] {
  const out: Subtask[] = [];
  for (const s of list) {
    if (hasChildren(s)) {
      for (const c of s.children!) out.push({ id: c.id, name: c.name, basic: c.basic || s.basic, freq: c.freq });
    } else out.push(s);
  }
  return out;
}

/** Of een subtaak met deze frequentie in week `index` (maandag `monday`) aan de beurt is. */
export function freqActive(freq: SubtaskFreq | undefined, index: number, monday: Date): boolean {
  if (!freq) return true;
  if (freq.type === 'maand') return monday.getDate() <= 7;
  const every = Math.max(1, Math.floor(freq.every));
  const rel = index - (freq.offset ?? 0);
  return rel >= 0 && rel % every === 0;
}

/** De subtaken die in een bepaalde week aan de beurt zijn. */
export function activeSubtasks(list: Subtask[], index: number, monday: Date): Subtask[] {
  const out: Subtask[] = [];
  for (const s of list) {
    if (!freqActive(s.freq, index, monday)) continue;
    if (hasChildren(s)) {
      const children = s.children!.filter((c) => freqActive(c.freq, index, monday)).map((c) => ({ ...c }));
      if (children.length) out.push({ ...s, children });
    } else out.push({ ...s });
  }
  return out;
}

export interface Located {
  item: Subtask;
  parent: Subtask | null;
  siblings: Subtask[];
  index: number;
}

export function findSubtask(list: Subtask[], id: string): Located | null {
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (s.id === id) return { item: s, parent: null, siblings: list, index: i };
    const kids = s.children ?? [];
    for (let j = 0; j < kids.length; j++) {
      if (kids[j].id === id) return { item: kids[j], parent: s, siblings: kids, index: j };
    }
  }
  return null;
}

export function countSubtasks(list: Subtask[]): number {
  return list.reduce((n, s) => n + 1 + (s.children?.length ?? 0), 0);
}

export function freqLabel(freq: SubtaskFreq | undefined): string {
  if (!freq) return 'elke beurt';
  if (freq.type === 'maand') return '1× per maand';
  return freq.every <= 1 ? 'elke beurt' : `1× per ${freq.every} weken`;
}

/**
 * Leest een frequentie uit de JSON-import:
 * "maandelijks", "1x per maand", "elke 2 weken", "1x per 2 weken", 2, "wekelijks".
 */
export function parseFreq(raw: unknown): SubtaskFreq | undefined | 'ongeldig' {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw === 'number') return raw <= 1 ? undefined : { type: 'weken', every: Math.floor(raw), offset: 0 };
  if (typeof raw !== 'string') return 'ongeldig';
  const t = raw.toLowerCase().trim();
  if (/^(wekelijks|elke (beurt|week)|1x per week)$/.test(t)) return undefined;
  if (/maand/.test(t) && !/\d+\s*maanden/.test(t)) return { type: 'maand' };
  const m = /(\d+)\s*weken/.exec(t);
  if (m) return Number(m[1]) <= 1 ? undefined : { type: 'weken', every: Number(m[1]), offset: 0 };
  return 'ongeldig';
}

/** Zet een frequentie terug naar de tekst die de import begrijpt. */
export function freqToText(freq: SubtaskFreq | undefined): string | undefined {
  if (!freq) return undefined;
  if (freq.type === 'maand') return 'maandelijks';
  return `elke ${freq.every} weken`;
}
