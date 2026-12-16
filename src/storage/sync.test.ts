import { describe, expect, it } from 'vitest';
import { createDefaultData } from '../core/defaults';
import { setManualStatus, updateSettings } from '../core/operations';
import type { AppData, Result } from '../core/types';
import { keyFromIndex } from '../core/weeks';
import { NoAccessError } from './adapter';
import { merge3 } from './merge';
import { createSyncAdapter, OfflineError, type RemoteDoc, type RemoteStore } from './syncAdapter';

const TODAY = new Date(2027, 1, 1);
const K = (i: number) => keyFromIndex('2027-01-04', i);
const ok = (r: Result): AppData => {
  if (!r.ok) throw new Error(r.error);
  return r.data;
};

class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  clear() {
    this.m.clear();
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

/** Nagebootste server met versiecontrole en live-updates. */
class FakeServer {
  doc: RemoteDoc | null = null;
  online = true;
  allowed = true;
  subs = new Set<(d: RemoteDoc) => void>();

  client(): RemoteStore {
    const guard = () => {
      if (!this.online) throw new OfflineError('offline');
    };
    const copy = (d: RemoteDoc): RemoteDoc => structuredClone(d);
    return {
      checkAccess: async () => {
        guard();
        return this.allowed;
      },
      fetch: async () => {
        guard();
        return this.doc ? copy(this.doc) : null;
      },
      create: async (data) => {
        guard();
        if (this.doc) return 'exists';
        this.doc = { data: structuredClone(data), version: 1 };
        this.broadcast();
        return copy(this.doc);
      },
      update: async (data, v) => {
        guard();
        if (!this.doc || this.doc.version !== v) return 'conflict';
        this.doc = { data: structuredClone(data), version: v + 1 };
        this.broadcast();
        return copy(this.doc);
      },
      subscribe: (cb) => {
        this.subs.add(cb);
        return () => this.subs.delete(cb);
      },
    };
  }

  broadcast() {
    for (const cb of this.subs) queueMicrotask(() => cb(structuredClone(this.doc!)));
  }
}

function phone(server: FakeServer, cache = new MemoryStorage()) {
  const adapter = createSyncAdapter(server.client(), { cache, cacheKey: 'sync', legacyKey: 'legacy', retryMs: 10 });
  let latest: AppData | null = null;
  adapter.subscribe!((d) => (latest = d));
  return { adapter, cache, latest: () => latest };
}

const settle = () => new Promise((r) => setTimeout(r, 30));

describe('merge3', () => {
  it('behoudt wijzigingen van beide kanten aan verschillende onderdelen', () => {
    const base = { a: 1, weeks: { w1: { x: 1 } } };
    const mine = { a: 2, weeks: { w1: { x: 1 } } };
    const theirs = { a: 1, weeks: { w1: { x: 1 }, w2: { y: 5 } } };
    expect(merge3(base, mine, theirs)).toEqual({ a: 2, weeks: { w1: { x: 1 }, w2: { y: 5 } } });
  });

  it('laat bij een echt conflict de eigen wijziging winnen', () => {
    expect(merge3({ a: 1 }, { a: 2 }, { a: 3 })).toEqual({ a: 2 });
  });

  it('verwerkt verwijderingen', () => {
    expect(merge3({ a: 1, b: 2 }, { a: 1 }, { a: 1, b: 2, c: 3 })).toEqual({ a: 1, c: 3 });
  });
});

describe('gedeelde opslag', () => {
  it('ziet op de tweede telefoon wat op de eerste is opgeslagen', async () => {
    const server = new FakeServer();
    const a = phone(server);
    const b = phone(server);
    expect(await a.adapter.load()).toBeNull();
    expect(await b.adapter.load()).toBeNull();

    const d = ok(updateSettings(createDefaultData(), { names: ['Milan', 'Zenne'] }, TODAY));
    await a.adapter.save(d);
    await settle();
    expect(server.doc?.version).toBe(1);
    expect(b.latest()?.settings.names).toEqual(['Milan', 'Zenne']);
  });

  it('voegt gelijktijdige wijzigingen van beide telefoons samen', async () => {
    const server = new FakeServer();
    server.doc = { data: createDefaultData(), version: 1 };
    const a = phone(server);
    const b = phone(server);
    const da = (await a.adapter.load())!;
    const db = (await b.adapter.load())!;

    // Beide vinken tegelijk iets anders af, op basis van versie 1.
    await a.adapter.save(ok(setManualStatus(da, K(2), 'badkamer', 'klaar', TODAY)));
    await b.adapter.save(ok(setManualStatus(db, K(2), 'keuken', 'gedeeltelijk', TODAY)));
    await settle();

    const week = server.doc!.data.weeks[K(2)].entries!;
    expect(week.badkamer.manualStatus).toBe('klaar');
    expect(week.keuken.manualStatus).toBe('gedeeltelijk');
    expect(server.doc!.version).toBe(3);
    // En beide telefoons tonen het samengevoegde resultaat.
    expect(a.latest()?.weeks[K(2)].entries?.keuken.manualStatus).toBe('gedeeltelijk');
    expect(b.latest()?.weeks[K(2)].entries?.badkamer.manualStatus).toBe('klaar');
  });

  it('werkt offline verder en synchroniseert later', async () => {
    const server = new FakeServer();
    server.doc = { data: createDefaultData(), version: 1 };
    const a = phone(server);
    const d = (await a.adapter.load())!;
    server.online = false;
    const statuses: string[] = [];
    a.adapter.onStatus!((s) => statuses.push(s.state));
    await a.adapter.save(ok(setManualStatus(d, K(1), 'keuken', 'klaar', TODAY)));
    expect(statuses).toContain('offline');
    expect(server.doc.data.weeks[K(1)]).toBeUndefined();

    // App opnieuw geopend zonder verbinding: lokale kopie wordt gebruikt.
    const again = createSyncAdapter(server.client(), { cache: a.cache, cacheKey: 'sync', retryMs: 10 });
    expect((await again.load())?.weeks[K(1)].entries?.keuken.manualStatus).toBe('klaar');

    server.online = true;
    await a.adapter.flush();
    expect(server.doc.data.weeks[K(1)].entries?.keuken.manualStatus).toBe('klaar');
    expect(statuses.at(-1)).toBe('synced');
  });

  it('zet de oude alleen-lokale gegevens de eerste keer op de server', async () => {
    const server = new FakeServer();
    const cache = new MemoryStorage();
    const old = ok(updateSettings(createDefaultData(), { names: ['A', 'B'] }, TODAY));
    cache.setItem('legacy', JSON.stringify(old));
    const a = phone(server, cache);
    const d = await a.adapter.load();
    expect(d?.settings.names).toEqual(['A', 'B']);
    expect(server.doc?.data.settings.names).toEqual(['A', 'B']);
  });

  it('weigert een account zonder toegang', async () => {
    const server = new FakeServer();
    server.allowed = false;
    await expect(phone(server).adapter.load()).rejects.toBeInstanceOf(NoAccessError);
  });
});
