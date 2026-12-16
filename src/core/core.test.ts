import { describe, expect, it } from 'vitest';
import { createDefaultData } from './defaults';
import {
  addTask,
  checkAll,
  importSubtasks,
  setManualStatus,
  setMode,
  swapAll,
  swapTask,
  toggleSubtask,
  updateSettings,
  updateTask,
  weekTotals,
} from './operations';
import { personMustBeThorough, quickAllowed, REASON_PERSON, REASON_TASK } from './quickRule';
import { computeBasePlan, isSwapped, partitionWeekly, pkg1Owner, planForIndex, planForWeek } from './schedule';
import { deriveStatus, progressOf } from './status';
import type { AppData, Entry, PersonIndex, Result, Subtask } from './types';
import { keyFromIndex, mondayOfKey, weekIndex, weekKeyOf } from './weeks';

/** "Vandaag" in de tests: ruim na de startweek (4 januari 2027), zodat er verleden weken zijn. */
const TODAY = new Date(2027, 5, 1); // 1 juni 2027 (week 22, index 21)
const K = (i: number) => keyFromIndex('2027-01-04', i);

function unwrap(r: Result): AppData {
  if (!r.ok) throw new Error(`Onverwachte fout: ${r.error}`);
  return r.data;
}

const personOf = (data: AppData, i: number, taskId: string): PersonIndex | undefined =>
  planForIndex(data, i).find((it) => it.taskId === taskId)?.person;

const minutesOf = (data: AppData, i: number, p: PersonIndex) =>
  planForIndex(data, i)
    .filter((it) => it.person === p)
    .reduce((s, it) => s + it.durationMin, 0);

function importOk(json: string): AppData {
  const r = importSubtasks(createDefaultData(), json, 'vervangen', TODAY);
  if (!r.ok) throw new Error(r.error);
  return r.data.data;
}

/** Zet een taak (zonder subtaken) op een uitvoering en een status. */
function doTask(data: AppData, i: number, taskId: string, mode: 'grondig' | 'snel', status: Entry['manualStatus'] = 'klaar') {
  let d = unwrap(setManualStatus(data, K(i), taskId, status, TODAY));
  d = unwrap(setMode(d, K(i), taskId, mode, TODAY));
  return d;
}

describe('weken (ISO)', () => {
  it('rekent met ISO-weeknummers en maandag als begin', () => {
    expect(K(0)).toBe('2027-W01');
    expect(weekKeyOf(new Date(2027, 0, 10))).toBe('2027-W01'); // zondag hoort nog bij week 1
    expect(weekKeyOf(new Date(2027, 0, 11))).toBe('2027-W02');
    expect(weekKeyOf(new Date(2026, 11, 31))).toBe('2026-W53');
    expect(mondayOfKey('2027-W01').getDate()).toBe(4);
    expect(weekIndex('2027-01-04', '2026-W53')).toBe(-1);
    expect(weekIndex('2027-01-04', '2028-W01')).toBe(52);
  });
});

describe('pakketverdeling en wekelijkse wissel', () => {
  it('verdeelt de huidige taken in Badkamer (2 u) vs Keuken + Woonkamer (2,5 u)', () => {
    const p = partitionWeekly(createDefaultData().tasks, 'badkamer');
    expect(p.pkg1).toEqual(['badkamer']);
    expect(p.pkg2.sort()).toEqual(['keuken', 'woonkamer']);
    expect(p.pkg1Min).toBe(120);
    expect(p.pkg2Min).toBe(150);
    expect(p.lighter).toBe(1);
  });

  it('geeft in de startweek persoon 1 pakket 1 en wisselt de week erna', () => {
    const d = createDefaultData();
    expect(personOf(d, 0, 'badkamer')).toBe(0);
    expect(personOf(d, 0, 'keuken')).toBe(1);
    expect(personOf(d, 0, 'woonkamer')).toBe(1);
    expect(personOf(d, 1, 'badkamer')).toBe(1);
    expect(personOf(d, 1, 'keuken')).toBe(0);
    expect(personOf(d, 1, 'woonkamer')).toBe(0);
    expect(personOf(d, 2, 'badkamer')).toBe(0);
  });

  it('volgt de instelling wie in de startweek de badkamer doet', () => {
    const d = unwrap(updateSettings(createDefaultData(), { anchorPerson: 1 }, new Date(2027, 0, 5)));
    expect(personOf(d, 0, 'badkamer')).toBe(1);
    expect(personOf(d, 1, 'badkamer')).toBe(0);
  });

  it('geeft ieder over twee weken evenveel wekelijkse uren (4,5 u)', () => {
    const d = createDefaultData();
    for (const start of [1, 2, 3, 14]) {
      // Begin bij een week zonder ramen.
      for (const p of [0, 1] as PersonIndex[]) {
        expect(minutesOf(d, start, p) + minutesOf(d, start + 1, p)).toBe(270);
      }
    }
  });

  it('is algemeen: andere duren geven een nieuwe optimale verdeling', () => {
    const d = unwrap(updateTask(createDefaultData(), 'keuken', { durationMin: 180 }, TODAY));
    const p = partitionWeekly(d.tasks, 'badkamer');
    expect(p.pkg1.sort()).toEqual(['badkamer', 'woonkamer']);
    expect(p.pkg1Min).toBe(p.pkg2Min);
  });

  it('is algemeen: een extra taak wordt meegenomen in de verdeling', () => {
    const d = unwrap(
      addTask(createDefaultData(), { name: 'Slaapkamer', durationMin: 30, intervalWeeks: 1, offsetWeeks: 0, icon: 'bed' }, TODAY),
    );
    const p = partitionWeekly(d.tasks, 'badkamer');
    // 2 u + 0,5 u = 2,5 u tegenover 2,5 u.
    expect(p.pkg1Min).toBe(150);
    expect(p.pkg2Min).toBe(150);
  });

  it('is deterministisch', () => {
    const a = createDefaultData();
    const b = createDefaultData();
    for (let i = 0; i < 60; i++) expect(computeBasePlan(a, i)).toEqual(computeBasePlan(b, i));
  });

  it('heeft geen rooster vóór de startweek', () => {
    expect(planForWeek(createDefaultData(), '2026-W52')).toEqual([]);
  });
});

describe('ramentoewijzing', () => {
  it('plant de ramen in de startweek en daarna elke 13 weken', () => {
    const d = createDefaultData();
    const weeks = Array.from({ length: 60 }, (_, i) => i).filter((i) =>
      planForIndex(d, i).some((it) => it.taskId === 'ramen'),
    );
    expect(weeks).toEqual([0, 13, 26, 39, 52]);
  });

  it('wisselt om en om, de eerste keer naar wie het lichtste pakket heeft', () => {
    const d = createDefaultData();
    expect(personOf(d, 0, 'ramen')).toBe(0); // persoon 1 heeft in de startweek de badkamer (lichtste)
    expect(personOf(d, 13, 'ramen')).toBe(1);
    expect(personOf(d, 26, 'ramen')).toBe(0);
    expect(personOf(d, 39, 'ramen')).toBe(1);
  });

  it('valt bij een interval van 13 weken steeds samen met het lichtste pakket', () => {
    const d = createDefaultData();
    for (let k = 0; k < 40; k++) {
      const i = 13 * k;
      const lightOwner = pkg1Owner(d, i); // pakket 1 (badkamer, 2 u) is het lichtste
      expect(personOf(d, i, 'ramen')).toBe(lightOwner);
      // en de persoon met de ramen heeft die week dus 2 u + ramen, de ander 2,5 u
      expect(minutesOf(d, i, lightOwner)).toBe(120 + 120);
    }
  });

  it('wisselt ook om en om bij een even interval (dan valt het niet steeds samen)', () => {
    const d = unwrap(updateTask(createDefaultData(), 'ramen', { intervalWeeks: 12 }, new Date(2027, 0, 5)));
    expect([0, 12, 24, 36].map((i) => personOf(d, i, 'ramen'))).toEqual([0, 1, 0, 1]);
    // Week 12 is even, dus persoon 1 heeft het lichte pakket, maar persoon 2 de ramen.
    expect(pkg1Owner(d, 12)).toBe(0);
  });
});

describe('handmatig ruilen', () => {
  it('geldt alleen voor die week; daarna loopt het basisrooster door', () => {
    const d0 = createDefaultData();
    const d = unwrap(swapTask(d0, K(4), 'badkamer'));
    expect(personOf(d, 4, 'badkamer')).toBe(1);
    expect(isSwapped(d, K(4), 'badkamer')).toBe(true);
    expect(personOf(d, 3, 'badkamer')).toBe(personOf(d0, 3, 'badkamer'));
    expect(personOf(d, 5, 'badkamer')).toBe(personOf(d0, 5, 'badkamer'));
    expect(d.weeks[K(4)].swaps).toEqual({ badkamer: 1 });
  });

  it('terugruilen verwijdert de afwijking', () => {
    const d = unwrap(swapTask(unwrap(swapTask(createDefaultData(), K(4), 'badkamer')), K(4), 'badkamer'));
    expect(d.weeks[K(4)].swaps).toBeUndefined();
    expect(isSwapped(d, K(4), 'badkamer')).toBe(false);
  });

  it('kan alle taken van een week in één keer ruilen, ook in de toekomst', () => {
    const future = 40;
    const d = unwrap(swapAll(createDefaultData(), K(future)));
    expect(personOf(d, future, 'badkamer')).toBe(1);
    expect(personOf(d, future, 'keuken')).toBe(0);
  });
});

describe('statusafleiding', () => {
  const subs: Subtask[] = [
    { id: 'a', name: 'Wastafel', basic: true },
    { id: 'b', name: 'Toilet', basic: true },
    { id: 'c', name: 'Voegen', basic: false },
  ];
  const e = (mode: 'grondig' | 'snel', checked: string[]): Entry => ({ mode, manualStatus: 'niet', checked });

  it('geen subtaken afgevinkt → Nog niet gedaan', () => {
    expect(deriveStatus(e('grondig', []), subs)).toBe('niet');
    expect(deriveStatus(e('snel', []), subs)).toBe('niet');
  });

  it('Grondig: alle subtaken → Helemaal klaar, anders Gedeeltelijk', () => {
    expect(deriveStatus(e('grondig', ['a', 'b']), subs)).toBe('gedeeltelijk');
    expect(deriveStatus(e('grondig', ['a', 'b', 'c']), subs)).toBe('klaar');
  });

  it('Snel met basis-subtaken: alleen de basis telt', () => {
    expect(deriveStatus(e('snel', ['a', 'b']), subs)).toBe('klaar');
    expect(deriveStatus(e('snel', ['a']), subs)).toBe('gedeeltelijk');
    expect(deriveStatus(e('snel', ['c']), subs)).toBe('gedeeltelijk');
  });

  it('Snel zonder basis-subtaken: alle subtaken tellen', () => {
    const noBasic = subs.map((s) => ({ ...s, basic: false }));
    expect(deriveStatus(e('snel', ['a', 'b']), noBasic)).toBe('gedeeltelijk');
    expect(deriveStatus(e('snel', ['a', 'b', 'c']), noBasic)).toBe('klaar');
  });

  it('wisselen van uitvoering herberekent de status direct', () => {
    expect(deriveStatus(e('snel', ['a', 'b']), subs)).toBe('klaar');
    expect(deriveStatus(e('grondig', ['a', 'b']), subs)).toBe('gedeeltelijk');
  });

  it('zonder subtaken geldt de handmatige status', () => {
    expect(deriveStatus({ mode: 'grondig', manualStatus: 'gedeeltelijk', checked: [] }, [])).toBe('gedeeltelijk');
  });

  it('voortgang telt de subtaken die nodig zijn', () => {
    expect(progressOf(e('grondig', ['a', 'c']), subs)).toEqual({ done: 2, total: 3 });
    expect(progressOf(e('snel', ['a', 'c']), subs)).toEqual({ done: 1, total: 2 });
  });

  it('afvinken in de app verandert de status direct; handmatig instellen kan dan niet meer', () => {
    let d = importOk(JSON.stringify({ badkamer: [{ naam: 'A', basis: true }, { naam: 'B', basis: false }] }));
    // NB: TODAY ligt na de import, dus week 21 is "huidig"; gebruik de huidige week.
    const cur = 21;
    const [a, b] = d.subtasks.badkamer;
    const status = () => {
      const it = planForIndex(d, cur).find((x) => x.taskId === 'badkamer')!;
      return deriveStatus(d.weeks[K(cur)]?.entries?.badkamer, it.subtasks);
    };
    expect(status()).toBe('niet');
    d = unwrap(toggleSubtask(d, K(cur), 'badkamer', a.id, TODAY));
    expect(status()).toBe('gedeeltelijk');
    d = unwrap(setMode(d, K(cur), 'badkamer', 'snel', TODAY));
    expect(status()).toBe('klaar');
    d = unwrap(setMode(d, K(cur), 'badkamer', 'grondig', TODAY));
    d = unwrap(toggleSubtask(d, K(cur), 'badkamer', b.id, TODAY));
    expect(status()).toBe('klaar');
    d = unwrap(checkAll(d, K(cur), 'badkamer', false, TODAY));
    expect(status()).toBe('niet');
    d = unwrap(checkAll(d, K(cur), 'badkamer', true, TODAY));
    expect(status()).toBe('klaar');
    expect(setManualStatus(d, K(cur), 'badkamer', 'niet', TODAY).ok).toBe(false);
  });
});

describe('afvinken per week', () => {
  it('toekomstige weken zijn alleen-lezen', () => {
    const r = setMode(createDefaultData(), K(30), 'badkamer', 'snel', TODAY);
    expect(r.ok).toBe(false);
    expect(setManualStatus(createDefaultData(), K(21), 'badkamer', 'klaar', TODAY).ok).toBe(true);
    expect(setManualStatus(createDefaultData(), K(3), 'badkamer', 'klaar', TODAY).ok).toBe(true);
  });

  it('toont per persoon toegewezen en afgeronde uren', () => {
    let d = createDefaultData();
    d = doTask(d, 1, 'keuken', 'grondig', 'klaar'); // persoon 1 in week 1
    d = doTask(d, 1, 'woonkamer', 'grondig', 'gedeeltelijk');
    const [p1, p2] = weekTotals(d, K(1));
    expect(p1.assignedMin).toBe(150);
    expect(p1.doneMin).toBe(90);
    expect(p2.assignedMin).toBe(120);
    expect(p2.doneMin).toBe(0);
  });

  it('onafgemaakte taken blijven met hun status in die week staan en gaan niet mee', () => {
    const d = doTask(createDefaultData(), 1, 'keuken', 'grondig', 'gedeeltelijk');
    expect(d.weeks[K(1)].entries?.keuken.manualStatus).toBe('gedeeltelijk');
    expect(d.weeks[K(2)]?.entries?.keuken).toBeUndefined();
  });

  it('legt verstreken weken vast als taken veranderen', () => {
    const d0 = createDefaultData();
    const before = planForIndex(d0, 3);
    const d = unwrap(updateTask(d0, 'keuken', { durationMin: 180 }, TODAY));
    expect(planForIndex(d, 3)).toEqual(before); // verleden: ongewijzigd
    expect(planForIndex(d, 25).find((x) => x.taskId === 'keuken')?.durationMin).toBe(180); // toekomst: nieuw
  });
});

describe('snel-regel per persoon', () => {
  it('wie in week n iets Snel deed, kan in week n+1 geen Snel kiezen', () => {
    // Week 2: persoon 1 (index 0) heeft de badkamer.
    const d = doTask(createDefaultData(), 2, 'badkamer', 'snel', 'klaar');
    // Week 3: persoon 1 heeft keuken + woonkamer.
    expect(personMustBeThorough(d, K(3), 0)).toBe(true);
    expect(quickAllowed(d, K(3), 'keuken')).toEqual({ allowed: false, reason: REASON_PERSON });
    expect(quickAllowed(d, K(3), 'woonkamer').allowed).toBe(false);
    expect(setMode(d, K(3), 'keuken', 'snel', TODAY).ok).toBe(false);
    // Persoon 2 mag wel.
    expect(quickAllowed(d, K(3), 'badkamer').allowed).toBe(true);
    // Week 4 mag weer.
    expect(quickAllowed(d, K(4), 'badkamer').allowed).toBe(true);
  });

  it('Snel telt niet mee zolang de status "Nog niet gedaan" is', () => {
    const d = unwrap(setMode(createDefaultData(), K(2), 'badkamer', 'snel', TODAY));
    expect(quickAllowed(d, K(3), 'keuken').allowed).toBe(true);
  });

  it('blokkeert achteraf Snel als de week erna al Snel is, zonder andere weken aan te passen', () => {
    let d = doTask(createDefaultData(), 3, 'keuken', 'snel', 'klaar'); // persoon 1, week 3
    d = unwrap(setManualStatus(d, K(2), 'badkamer', 'klaar', TODAY)); // persoon 1, week 2, grondig
    const r = setMode(d, K(2), 'badkamer', 'snel', TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/week 4/); // ISO-week 4 = index 3
    expect(d.weeks[K(2)].entries?.badkamer.mode).toBe('grondig');
    expect(d.weeks[K(3)].entries?.keuken.mode).toBe('snel');
  });

  it('blokkeert ook een statuswijziging waardoor een eerdere Snel alsnog meetelt', () => {
    let d = unwrap(setMode(createDefaultData(), K(2), 'badkamer', 'snel', TODAY)); // nog niet gedaan
    d = doTask(d, 3, 'keuken', 'snel', 'klaar');
    expect(setManualStatus(d, K(2), 'badkamer', 'klaar', TODAY).ok).toBe(false);
  });

  it('blokkeert een ruil die twee keer Snel achter elkaar zou opleveren', () => {
    let d = doTask(createDefaultData(), 2, 'badkamer', 'snel', 'klaar'); // persoon 1
    d = doTask(d, 3, 'badkamer', 'snel', 'klaar'); // persoon 2 doet in week 3 de badkamer
    expect(swapTask(d, K(3), 'badkamer').ok).toBe(false);
  });
});

describe('snel-regel per taak', () => {
  const perTaak = () => unwrap(updateSettings(createDefaultData(), { quickRule: 'per-taak' }, TODAY));

  it('na een Snelle beurt moet de volgende beurt van die taak Grondig, ongeacht wie', () => {
    const d = doTask(perTaak(), 2, 'keuken', 'snel', 'klaar'); // persoon 2
    expect(quickAllowed(d, K(3), 'keuken')).toEqual({ allowed: false, reason: REASON_TASK }); // persoon 1
    expect(quickAllowed(d, K(3), 'woonkamer').allowed).toBe(true); // andere taak: mag
    expect(quickAllowed(d, K(3), 'badkamer').allowed).toBe(true); // persoon 2, andere taak: mag
  });

  it('kijkt naar de vorige uitvoering, ook als er een week is overgeslagen', () => {
    const d = doTask(perTaak(), 2, 'keuken', 'snel', 'klaar');
    // Week 3 niet gedaan → week 4 is de volgende uitvoering.
    expect(quickAllowed(d, K(4), 'keuken').allowed).toBe(false);
    const d2 = doTask(d, 3, 'keuken', 'grondig', 'klaar');
    expect(quickAllowed(d2, K(4), 'keuken').allowed).toBe(true);
  });

  it('werkt voor periodieke taken (ramen)', () => {
    const d = doTask(perTaak(), 0, 'ramen', 'snel', 'klaar');
    expect(quickAllowed(d, K(13), 'ramen').allowed).toBe(false);
  });

  it('blokkeert achteraf Snel als de volgende uitvoering al Snel is', () => {
    let d = doTask(perTaak(), 4, 'keuken', 'snel', 'klaar');
    d = unwrap(setManualStatus(d, K(2), 'keuken', 'klaar', TODAY));
    const r = setMode(d, K(2), 'keuken', 'snel', TODAY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/volgende beurt/);
    expect(d.weeks[K(4)].entries?.keuken.mode).toBe('snel');
  });

  it('blokkeert het ongedaan maken van een grondige beurt tussen twee snelle beurten', () => {
    let d = doTask(perTaak(), 2, 'keuken', 'snel', 'klaar');
    d = doTask(d, 3, 'keuken', 'grondig', 'klaar');
    d = doTask(d, 4, 'keuken', 'snel', 'klaar');
    expect(setManualStatus(d, K(3), 'keuken', 'niet', TODAY).ok).toBe(false);
  });

  it('per taak geldt niet per persoon', () => {
    const d = doTask(perTaak(), 2, 'badkamer', 'snel', 'klaar'); // persoon 1
    expect(quickAllowed(d, K(3), 'keuken').allowed).toBe(true); // persoon 1, andere taak
  });
});

describe('import van subtaken', () => {
  it('zet de subtaken bij de juiste hoofdtaken', () => {
    const json = JSON.stringify({
      badkamer: [{ naam: 'Wastafel', basis: true }, { naam: 'Voegen', basis: false }],
      Keuken: [{ naam: 'Aanrecht', basis: true }],
    });
    const r = importSubtasks(createDefaultData(), json, 'vervangen', TODAY);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const d = r.data.data;
    expect(d.subtasks.badkamer.map((s) => [s.name, s.basic])).toEqual([
      ['Wastafel', true],
      ['Voegen', false],
    ]);
    expect(d.subtasks.keuken.map((s) => s.name)).toEqual(['Aanrecht']);
    expect(d.subtasks.woonkamer).toEqual([]);
    // De huidige week toont ze direct.
    expect(planForIndex(d, 21).find((x) => x.taskId === 'badkamer')?.subtasks).toHaveLength(2);
  });

  it('meldt onbekende hoofdtaken en ongeldige JSON', () => {
    expect(importSubtasks(createDefaultData(), '{"zolder": []}', 'vervangen', TODAY).ok).toBe(false);
    expect(importSubtasks(createDefaultData(), '{niet geldig', 'vervangen', TODAY).ok).toBe(false);
    expect(importSubtasks(createDefaultData(), '{"badkamer": [{"basis": true}]}', 'vervangen', TODAY).ok).toBe(false);
  });

  it('kan toevoegen in plaats van vervangen', () => {
    const one = JSON.stringify({ badkamer: [{ naam: 'A', basis: false }] });
    const r1 = importSubtasks(createDefaultData(), one, 'vervangen', TODAY);
    if (!r1.ok) throw new Error(r1.error);
    const r2 = importSubtasks(r1.data.data, one, 'toevoegen', TODAY);
    if (!r2.ok) throw new Error(r2.error);
    expect(r2.data.data.subtasks.badkamer).toHaveLength(2);
  });
});
