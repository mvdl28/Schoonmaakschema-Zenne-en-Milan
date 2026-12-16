import type { AppData } from './types';

export const DEFAULT_START_MONDAY = '2027-01-04';

export function createDefaultData(): AppData {
  return {
    version: 1,
    settings: {
      names: ['Persoon 1', 'Persoon 2'],
      startMonday: DEFAULT_START_MONDAY,
      anchorTaskId: 'badkamer',
      anchorPerson: 0,
      quickRule: 'per-persoon',
    },
    tasks: [
      { id: 'woonkamer', name: 'Woonkamer stofzuigen/dweilen', durationMin: 60, intervalWeeks: 1, offsetWeeks: 0, icon: 'stofzuiger' },
      { id: 'keuken', name: 'Keuken schoonmaken', durationMin: 90, intervalWeeks: 1, offsetWeeks: 0, icon: 'spons' },
      { id: 'badkamer', name: 'Badkamer schoonmaken', durationMin: 120, intervalWeeks: 1, offsetWeeks: 0, icon: 'douche' },
      { id: 'ramen', name: 'Ramen schoonmaken', durationMin: 120, intervalWeeks: 13, offsetWeeks: 0, icon: 'raamtrekker' },
    ],
    subtasks: { woonkamer: [], keuken: [], badkamer: [], ramen: [] },
    weeks: {},
  };
}

/** Vult ontbrekende velden aan (bijv. na import van een oudere export). */
export function normalizeData(raw: unknown): AppData {
  const def = createDefaultData();
  if (!raw || typeof raw !== 'object') throw new Error('Geen geldig gegevensbestand.');
  const r = raw as Partial<AppData>;
  if (r.version !== 1) throw new Error('Onbekende versie van het gegevensbestand.');
  if (!Array.isArray(r.tasks)) throw new Error('Het bestand bevat geen takenlijst.');
  const settings = { ...def.settings, ...(r.settings ?? {}) };
  const names = Array.isArray(settings.names) && settings.names.length === 2 ? settings.names : def.settings.names;
  const subtasks: AppData['subtasks'] = {};
  for (const t of r.tasks) subtasks[t.id] = r.subtasks?.[t.id] ?? [];
  return {
    version: 1,
    settings: { ...settings, names: [String(names[0]), String(names[1])] },
    tasks: r.tasks,
    subtasks,
    weeks: r.weeks && typeof r.weeks === 'object' ? r.weeks : {},
  };
}
