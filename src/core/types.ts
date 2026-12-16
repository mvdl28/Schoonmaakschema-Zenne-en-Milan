/** Index van een persoon: 0 = persoon 1, 1 = persoon 2. */
export type PersonIndex = 0 | 1;

/** Status van een hoofdtaak in een week. */
export type Status = 'niet' | 'gedeeltelijk' | 'klaar';

/** Uitvoering van een hoofdtaak. */
export type Mode = 'grondig' | 'snel';

/** Variant van de snel-regel. */
export type QuickRule = 'per-persoon' | 'per-taak';

/** Sleutels van de beschikbare iconen (zie ui/components/icons.tsx). */
export type IconKey =
  | 'stofzuiger'
  | 'spons'
  | 'douche'
  | 'raamtrekker'
  | 'spuitbus'
  | 'bed'
  | 'wasmachine'
  | 'plant'
  | 'prullenbak'
  | 'sparkles';

export interface Task {
  id: string;
  name: string;
  /** Duur in minuten (gehele getallen voorkomen afrondingsfouten). */
  durationMin: number;
  /** 1 = wekelijks; N > 1 = één keer per N weken. */
  intervalWeeks: number;
  /** Alleen bij periodieke taken: in welke week (vanaf de startweek, 0-based) de eerste beurt valt. */
  offsetWeeks: number;
  icon: IconKey;
}

/**
 * Frequentie van een subtaak, binnen de weken waarin de hoofdtaak op het rooster staat.
 * - weken: elke `every` weken, te rekenen vanaf de startweek (+ `offset`);
 * - maand: in de eerste week van elke maand (de week met de eerste maandag van de maand).
 * Ontbreekt de frequentie, dan hoort de subtaak bij elke beurt.
 */
export type SubtaskFreq = { type: 'weken'; every: number; offset: number } | { type: 'maand' };

export interface Subtask {
  id: string;
  name: string;
  /** Hoort bij een snelle beurt (geldt ook voor de onderliggende subtaken). */
  basic: boolean;
  freq?: SubtaskFreq;
  /** Onderliggende subtaken (één niveau diep). Afvinken gebeurt op dit niveau. */
  children?: Subtask[];
}

export interface Settings {
  names: [string, string];
  /** Maandag van de startweek, yyyy-MM-dd. */
  startMonday: string;
  /** Taak waarmee pakket 1 wordt gedefinieerd ("In de startweek doet … de badkamer"). */
  anchorTaskId: string;
  /** Wie in de startweek pakket 1 (met de ankertaak) doet. */
  anchorPerson: PersonIndex;
  quickRule: QuickRule;
}

/** Afvinkgegevens van één hoofdtaak in één week. */
export interface Entry {
  mode: Mode;
  /** Alleen gebruikt als de taak (in die week) geen subtaken heeft. */
  manualStatus: Status;
  /** Ids van afgevinkte subtaken. */
  checked: string[];
}

/** Eén toegewezen taak in het rooster van een week. */
export interface PlanItem {
  taskId: string;
  name: string;
  icon: IconKey;
  durationMin: number;
  person: PersonIndex;
  /** True voor periodieke taken (zoals de ramen). */
  periodic: boolean;
  /** 1 of 2 voor de wekelijkse pakketten; 0 voor periodieke taken. */
  pkg: 0 | 1 | 2;
  subtasks: Subtask[];
}

export interface WeekRecord {
  /** Handmatige ruil voor deze week: taak-id → persoon. */
  swaps?: Record<string, PersonIndex>;
  entries?: Record<string, Entry>;
  /**
   * Vastgelegd basisrooster (zonder ruil). Wordt gezet voor verstreken weken
   * zodra taken, subtaken of het rooster worden gewijzigd, zodat de
   * geschiedenis niet met terugwerkende kracht verandert.
   */
  snapshot?: PlanItem[];
}

export interface AppData {
  version: 1;
  settings: Settings;
  tasks: Task[];
  subtasks: Record<string, Subtask[]>;
  /** Sleutel: ISO-week, bijv. "2027-W01". */
  weeks: Record<string, WeekRecord>;
}

export type Result<T = AppData> = { ok: true; data: T } | { ok: false; error: string };
