import { describe, expect, it } from 'vitest';
import { createDefaultData } from './defaults';
import defaultList from './defaultSubtasks.json';
import { addSubtask, checkAll, deleteSubtask, exportSubtasks, importSubtasks, moveSubtask, setMode, toggleSubtask, updateSubtask } from './operations';
import { planForIndex } from './schedule';
import { deriveStatus, progressOf } from './status';
import { freqActive, leaves, parseFreq } from './subtasks';
import type { AppData, Result } from './types';
import { keyFromIndex, mondayOfKey } from './weeks';

const TODAY = new Date(2027, 5, 1); // week-index 21
const CUR = 21;
const K = (i: number) => keyFromIndex('2027-01-04', i);
const ok = (r: Result): AppData => {
  if (!r.ok) throw new Error(r.error);
  return r.data;
};
function load(json: unknown, data = createDefaultData()): AppData {
  const r = importSubtasks(data, JSON.stringify(json), 'vervangen', TODAY);
  if (!r.ok) throw new Error(r.error);
  return r.data.data;
}
const item = (d: AppData, i: number, taskId: string) => planForIndex(d, i).find((x) => x.taskId === taskId)!;
const status = (d: AppData, i: number, taskId: string) => deriveStatus(d.weeks[K(i)]?.entries?.[taskId], item(d, i, taskId).subtasks);

describe('vaste lijst met subtaken', () => {
  const d = load(defaultList);

  it('staat bij de juiste hoofdtaken, met onderdelen', () => {
    expect(d.subtasks.badkamer.map((s) => s.name)).toEqual([
      'Douche',
      'Spiegel',
      'Stofzuigen en dweilen',
      'Verwarmingsrek',
      'Wasbak',
      'Plateau boven WC',
      'WC',
      'Douchegordijn en douchemat uitwassen',
    ]);
    expect(d.subtasks.badkamer[0].children!.map((s) => s.name)).toEqual(['Douche', 'Douchewanden', 'Douchebakje', 'Doucheputje', 'Douchestang']);
    expect(d.subtasks.woonkamer[1].children!.map((s) => s.name)).toEqual(['Woonkamer', 'Slaapkamer', 'Berging', 'Gang inclusief meterkasten']);
    expect(d.subtasks.keuken).toHaveLength(9);
    expect(d.subtasks.ramen.map((s) => s.name)).toEqual(['Ramen']);
  });

  it('kent de frequenties', () => {
    expect(d.subtasks.badkamer[7].freq).toEqual({ type: 'maand' });
    expect(d.subtasks.keuken[8].freq).toEqual({ type: 'maand' });
    expect(d.subtasks.woonkamer[0].freq).toEqual({ type: 'weken', every: 2, offset: 0 });
  });

  it('telt de onderdelen als afvinkbare subtaken', () => {
    // Index 22 = week van 7 juni 2027: eerste week van de maand → ook douchegordijn.
    expect(leaves(item(d, 22, 'badkamer').subtasks)).toHaveLength(5 + 2 + 5 + 1);
    // Index 23 = week van 14 juni: niet.
    expect(leaves(item(d, 23, 'badkamer').subtasks)).toHaveLength(12);
    // Verstreken weken blijven zoals ze waren (zonder deze lijst).
    expect(item(d, 3, 'badkamer').subtasks).toEqual([]);
  });

  it('exporteert en importeert zonder verlies', () => {
    const again = load(exportSubtasks(d));
    expect(exportSubtasks(again)).toEqual(exportSubtasks(d));
  });
});

describe('frequentie van subtaken', () => {
  it('maandelijks: de week met de eerste maandag van de maand', () => {
    const months = Array.from({ length: 30 }, (_, i) => i).filter((i) => freqActive({ type: 'maand' }, i, mondayOfKey(K(i))));
    // 4 jan, 1 feb, 1 mrt, 5 apr, 3 mei, 7 jun, 5 jul
    expect(months).toEqual([0, 4, 8, 13, 17, 22, 26]);
  });

  it('elke 2 weken vanaf de startweek', () => {
    const f = { type: 'weken' as const, every: 2, offset: 0 };
    expect([0, 1, 2, 3, 4].map((i) => freqActive(f, i, mondayOfKey(K(i))))).toEqual([true, false, true, false, true]);
  });

  it('leest frequenties uit tekst', () => {
    expect(parseFreq('1x per maand')).toEqual({ type: 'maand' });
    expect(parseFreq('maandelijks')).toEqual({ type: 'maand' });
    expect(parseFreq('1x per 2 weken')).toEqual({ type: 'weken', every: 2, offset: 0 });
    expect(parseFreq('wekelijks')).toBeUndefined();
    expect(parseFreq('soms')).toBe('ongeldig');
  });
});

describe('geneste subtaken afvinken', () => {
  const list = {
    badkamer: [
      { naam: 'Douche', subtaken: [{ naam: 'Wanden' }, { naam: 'Putje', basis: true }] },
      { naam: 'WC', basis: true },
      { naam: 'Spiegel' },
    ],
  };

  it('een groep afvinken vinkt alle onderdelen af (en weer uit)', () => {
    let d = load(list);
    const douche = d.subtasks.badkamer[0];
    d = ok(toggleSubtask(d, K(CUR), 'badkamer', douche.id, TODAY));
    expect(progressOf(d.weeks[K(CUR)].entries!.badkamer, item(d, CUR, 'badkamer').subtasks)).toEqual({ done: 2, total: 4 });
    expect(status(d, CUR, 'badkamer')).toBe('gedeeltelijk');
    d = ok(toggleSubtask(d, K(CUR), 'badkamer', douche.id, TODAY));
    expect(status(d, CUR, 'badkamer')).toBe('niet');
  });

  it('Helemaal klaar pas als alle onderdelen af zijn', () => {
    let d = load(list);
    d = ok(checkAll(d, K(CUR), 'badkamer', true, TODAY));
    expect(status(d, CUR, 'badkamer')).toBe('klaar');
    const wanden = d.subtasks.badkamer[0].children![0];
    d = ok(toggleSubtask(d, K(CUR), 'badkamer', wanden.id, TODAY));
    expect(status(d, CUR, 'badkamer')).toBe('gedeeltelijk');
  });

  it('Snel: basis op onderdeel- of groepsniveau', () => {
    let d = load(list);
    d = ok(setMode(d, K(CUR), 'badkamer', 'snel', TODAY));
    const putje = d.subtasks.badkamer[0].children![1];
    const wc = d.subtasks.badkamer[1];
    d = ok(toggleSubtask(d, K(CUR), 'badkamer', putje.id, TODAY));
    d = ok(toggleSubtask(d, K(CUR), 'badkamer', wc.id, TODAY));
    expect(status(d, CUR, 'badkamer')).toBe('klaar');

    // Groep als basis markeren → alle onderdelen tellen voor Snel.
    d = ok(updateSubtask(d, 'badkamer', d.subtasks.badkamer[0].id, { basic: true }, TODAY));
    expect(status(d, CUR, 'badkamer')).toBe('gedeeltelijk');
  });
});

describe('subtaken beheren (boom)', () => {
  it('onderdelen toevoegen, verplaatsen en verwijderen', () => {
    let d = load({ badkamer: [{ naam: 'Douche' }, { naam: 'WC' }] });
    const douche = d.subtasks.badkamer[0];
    d = ok(addSubtask(d, 'badkamer', 'Wanden', false, TODAY, douche.id));
    d = ok(addSubtask(d, 'badkamer', 'Putje', false, TODAY, douche.id));
    expect(d.subtasks.badkamer[0].children!.map((c) => c.name)).toEqual(['Wanden', 'Putje']);
    const putje = d.subtasks.badkamer[0].children![1];
    // Geen derde niveau.
    expect(addSubtask(d, 'badkamer', 'X', false, TODAY, putje.id).ok).toBe(false);
    d = ok(moveSubtask(d, 'badkamer', putje.id, 0, TODAY));
    expect(d.subtasks.badkamer[0].children!.map((c) => c.name)).toEqual(['Putje', 'Wanden']);
    d = ok(moveSubtask(d, 'badkamer', d.subtasks.badkamer[1].id, 0, TODAY));
    expect(d.subtasks.badkamer.map((c) => c.name)).toEqual(['WC', 'Douche']);
    d = ok(deleteSubtask(d, 'badkamer', putje.id, TODAY));
    d = ok(deleteSubtask(d, 'badkamer', d.subtasks.badkamer[1].children![0].id, TODAY));
    expect(d.subtasks.badkamer[1].children).toBeUndefined();
  });

  it('frequentie instellen en weghalen', () => {
    let d = load({ keuken: [{ naam: 'Koelkast' }] });
    const id = d.subtasks.keuken[0].id;
    d = ok(updateSubtask(d, 'keuken', id, { freq: { type: 'maand' } }, TODAY));
    expect(d.subtasks.keuken[0].freq).toEqual({ type: 'maand' });
    d = ok(updateSubtask(d, 'keuken', id, { freq: undefined }, TODAY));
    expect(d.subtasks.keuken[0].freq).toBeUndefined();
  });

  it('weigert ongeldige import', () => {
    const r = importSubtasks(createDefaultData(), JSON.stringify({ badkamer: [{ naam: 'A', frequentie: 'soms' }] }), 'vervangen', TODAY);
    expect(r.ok).toBe(false);
    const r2 = importSubtasks(
      createDefaultData(),
      JSON.stringify({ badkamer: [{ naam: 'A', subtaken: [{ naam: 'B', subtaken: [{ naam: 'C' }] }] }] }),
      'vervangen',
      TODAY,
    );
    expect(r2.ok).toBe(false);
  });
});
