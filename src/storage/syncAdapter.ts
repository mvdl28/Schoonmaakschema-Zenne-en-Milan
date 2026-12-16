import { createDefaultData, normalizeData } from '../core/defaults';
import type { AppData } from '../core/types';
import { NoAccessError, type AuthController, type StorageAdapter, type SyncStatus } from './adapter';
import { deepEqual, merge3 } from './merge';

/** Eén gedeeld document op de server, met een versienummer. */
export interface RemoteDoc {
  data: AppData;
  version: number;
}

/**
 * Het minimale contract met de server. Supabase implementeert dit in
 * `supabaseRemote.ts`; de tests gebruiken een nagebootste versie.
 */
export interface RemoteStore {
  /** Haalt het document op, of null als het (voor deze gebruiker) niet bestaat. */
  fetch(): Promise<RemoteDoc | null>;
  /** Maakt het document aan (versie 1), of meldt dat het al bestaat. */
  create(data: AppData): Promise<RemoteDoc | 'exists'>;
  /** Slaat op als de serverversie nog gelijk is aan `expectedVersion`; anders 'conflict'. */
  update(data: AppData, expectedVersion: number): Promise<RemoteDoc | 'conflict'>;
  /** Live-updates van de server. */
  subscribe(cb: (doc: RemoteDoc) => void): () => void;
  /** Optioneel: controleert of de ingelogde gebruiker toegang heeft. */
  checkAccess?(): Promise<boolean>;
}

/** Fout door het ontbreken van een verbinding (in tegenstelling tot een weigering). */
export class OfflineError extends Error {}

interface Cache {
  base: RemoteDoc | null;
  local: AppData | null;
  dirty: boolean;
}

export interface SyncOptions {
  cache: Storage;
  cacheKey: string;
  /** Sleutel van de oude, alleen-lokale opslag; wordt de eerste keer naar de server overgezet. */
  legacyKey?: string;
  auth?: AuthController;
  /** Hoe lang na een mislukte poging opnieuw geprobeerd wordt (ms). */
  retryMs?: number;
  /** Venster om naar online/offline-gebeurtenissen te luisteren (weggelaten in tests). */
  win?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}

const MAX_ATTEMPTS = 5;

/**
 * Opslag die een gedeeld document op een server bijhoudt:
 * - een lokale kopie zorgt dat de app ook offline werkt;
 * - opslaan gebeurt met een versiecontrole; heeft de ander intussen iets
 *   opgeslagen, dan worden beide wijzigingen samengevoegd (merge3);
 * - live-updates van de server komen via `subscribe` binnen.
 */
export function createSyncAdapter(remote: RemoteStore, opts: SyncOptions): StorageAdapter & { flush(): Promise<void> } {
  let state: Cache = readCache();
  const listeners = new Set<(d: AppData) => void>();
  const statusListeners = new Set<(s: SyncStatus) => void>();
  let status: SyncStatus = { state: 'synced' };
  let queue: Promise<unknown> = Promise.resolve();
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * De lokale gegevens van vóór de oudste nog niet "verwerkte" update van de
   * ander. De app kan intussen nog een wijziging opslaan die op deze oudere
   * versie is gebaseerd; die wordt dan samengevoegd in plaats van dat ze de
   * update van de ander overschrijft.
   */
  let stale: AppData | null = null;

  function readCache(): Cache {
    try {
      const raw = opts.cache.getItem(opts.cacheKey);
      if (raw) {
        const c = JSON.parse(raw) as Cache;
        return {
          base: c.base ? { version: c.base.version, data: normalizeData(c.base.data) } : null,
          local: c.local ? normalizeData(c.local) : null,
          dirty: !!c.dirty,
        };
      }
    } catch {
      /* beschadigde cache: opnieuw beginnen */
    }
    return { base: null, local: null, dirty: false };
  }

  function writeCache() {
    opts.cache.setItem(opts.cacheKey, JSON.stringify(state));
  }

  function setStatus(s: SyncStatus) {
    status = s;
    statusListeners.forEach((cb) => cb(s));
  }

  function emit(d: AppData) {
    listeners.forEach((cb) => cb(d));
  }

  /** Voert taken één voor één uit, zodat opslaan en binnenkomende updates elkaar niet kruisen. */
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const p = queue.then(task, task);
    queue = p.catch(() => undefined);
    return p;
  }

  function scheduleRetry() {
    if (retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void adapter.flush();
    }, opts.retryMs ?? 30_000);
  }

  function handleError(e: unknown) {
    if (e instanceof OfflineError) {
      setStatus({ state: 'offline' });
      scheduleRetry();
    } else {
      setStatus({ state: 'error', message: e instanceof Error ? e.message : String(e) });
      if (!(e instanceof NoAccessError)) scheduleRetry();
    }
  }

  /** Stuurt lokale wijzigingen naar de server; voegt samen bij een conflict. */
  async function doFlush(): Promise<void> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      if (!state.dirty || !state.local) {
        setStatus({ state: 'synced' });
        return;
      }
      setStatus({ state: 'saving' });
      const sent = state.local;
      if (!state.base) {
        const res = await remote.create(sent);
        if (res === 'exists') {
          const theirs = await remote.fetch();
          if (!theirs) throw new NoAccessError();
          // Beide begonnen vanaf de standaardgegevens.
          applyMerge(createDefaultData(), theirs);
          continue;
        }
        afterSave(sent, res);
      } else {
        const res = await remote.update(sent, state.base.version);
        if (res === 'conflict') {
          const theirs = await remote.fetch();
          if (!theirs) throw new NoAccessError();
          applyMerge(state.base.data, theirs);
          continue;
        }
        afterSave(sent, res);
      }
    }
    if (state.dirty) throw new Error('Opslaan lukte niet na meerdere pogingen; het wordt later opnieuw geprobeerd.');
    setStatus({ state: 'synced' });
  }

  function afterSave(sent: AppData, res: RemoteDoc) {
    state.base = { data: sent, version: res.version };
    // Is er tijdens het opslaan opnieuw iets gewijzigd, dan blijft er werk over.
    state.dirty = state.local !== sent;
    writeCache();
  }

  /** Voegt de serverversie samen met de lokale wijzigingen. */
  function applyMerge(base: AppData, theirs: RemoteDoc) {
    if (!stale && state.local) stale = state.local;
    const merged = normalizeData(merge3(base, state.local, theirs.data));
    state.base = theirs;
    state.local = merged;
    state.dirty = !deepEqual(merged, theirs.data);
    writeCache();
    emit(merged);
  }

  function legacyData(): AppData | null {
    if (!opts.legacyKey) return null;
    try {
      const raw = opts.cache.getItem(opts.legacyKey);
      return raw ? normalizeData(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  const onOnline = () => void adapter.flush();

  const adapter = {
    shared: true,
    auth: opts.auth,

    async load() {
      state = readCache();
      opts.win?.addEventListener('online', onOnline);
      try {
        if (remote.checkAccess && !(await remote.checkAccess())) throw new NoAccessError();
        const theirs = await remote.fetch();
        if (!theirs) {
          // Nog niets op de server: zet de lokale (of oude, alleen-lokale) gegevens erop.
          const initial = state.local ?? legacyData();
          state = { base: null, local: initial, dirty: !!initial };
          writeCache();
          if (initial) await adapter.flush();
          return state.local;
        }
        if (state.dirty && state.local) {
          applyMerge(state.base?.data ?? createDefaultData(), theirs);
          void adapter.flush();
        } else {
          state = { base: theirs, local: theirs.data, dirty: false };
          writeCache();
          setStatus({ state: 'synced' });
        }
        return state.local;
      } catch (e) {
        if (e instanceof NoAccessError) throw e;
        handleError(e);
        return state.local;
      }
    },

    async save(data: AppData) {
      if (stale && state.local && stale !== state.local) {
        // `data` kan gebaseerd zijn op `stale`; voeg samen met de nieuwere versie.
        const merged = normalizeData(merge3(stale, data, state.local));
        if (!deepEqual(merged, data)) emit(merged);
        data = merged;
      }
      stale = null;
      state.local = data;
      state.dirty = true;
      writeCache();
      await adapter.flush();
    },

    flush() {
      return enqueue(doFlush).catch(handleError);
    },

    async clear() {
      stale = null;
      state = { base: null, local: null, dirty: false };
      opts.cache.removeItem(opts.cacheKey);
    },

    subscribe(onChange: (d: AppData) => void) {
      listeners.add(onChange);
      const unsub = remote.subscribe((doc) =>
        void enqueue(async () => {
          if (state.base && doc.version <= state.base.version) return; // eigen of oude wijziging
          if (state.dirty && state.local) {
            applyMerge(state.base?.data ?? createDefaultData(), doc);
            void adapter.flush();
          } else {
            if (!stale && state.local) stale = state.local;
            state = { base: doc, local: doc.data, dirty: false };
            writeCache();
            emit(doc.data);
          }
        }),
      );
      return () => {
        listeners.delete(onChange);
        unsub();
        opts.win?.removeEventListener('online', onOnline);
      };
    },

    onStatus(cb: (s: SyncStatus) => void) {
      statusListeners.add(cb);
      cb(status);
      return () => statusListeners.delete(cb);
    },
  };
  return adapter;
}
