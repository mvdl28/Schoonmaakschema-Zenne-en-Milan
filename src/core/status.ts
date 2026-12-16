import type { Entry, Mode, PlanItem, Status, Subtask } from './types';

export const DEFAULT_ENTRY: Entry = { mode: 'grondig', manualStatus: 'niet', checked: [] };

/**
 * Subtaken die nodig zijn voor "Helemaal klaar":
 * - Grondig: alle subtaken.
 * - Snel: de basis-subtaken; is er geen enkele basis-subtaak, dan alle subtaken.
 */
export function requiredSubtasks(subtasks: Subtask[], mode: Mode): Subtask[] {
  if (mode === 'snel') {
    const basic = subtasks.filter((s) => s.basic);
    return basic.length > 0 ? basic : subtasks;
  }
  return subtasks;
}

/** Leidt de status af. Zonder subtaken geldt de handmatig gekozen status. */
export function deriveStatus(entry: Entry | undefined, subtasks: Subtask[]): Status {
  const e = entry ?? DEFAULT_ENTRY;
  if (subtasks.length === 0) return e.manualStatus;
  const checked = new Set(e.checked);
  const checkedCount = subtasks.filter((s) => checked.has(s.id)).length;
  if (checkedCount === 0) return 'niet';
  const required = requiredSubtasks(subtasks, e.mode);
  return required.every((s) => checked.has(s.id)) ? 'klaar' : 'gedeeltelijk';
}

export interface Progress {
  done: number;
  total: number;
}

/** Voortgang ten opzichte van de subtaken die voor "Helemaal klaar" nodig zijn. */
export function progressOf(entry: Entry | undefined, subtasks: Subtask[]): Progress {
  const e = entry ?? DEFAULT_ENTRY;
  const required = requiredSubtasks(subtasks, e.mode);
  const checked = new Set(e.checked);
  return { done: required.filter((s) => checked.has(s.id)).length, total: required.length };
}

export function itemStatus(item: PlanItem, entry: Entry | undefined): Status {
  return deriveStatus(entry, item.subtasks);
}

export const STATUS_LABEL: Record<Status, string> = {
  niet: 'Nog niet gedaan',
  gedeeltelijk: 'Gedeeltelijk klaar',
  klaar: 'Helemaal klaar',
};

export const MODE_LABEL: Record<Mode, string> = {
  grondig: 'Grondig',
  snel: 'Snel',
};
