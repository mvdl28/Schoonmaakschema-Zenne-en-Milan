import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createDefaultData } from '../core/defaults';
import { weekTotals } from '../core/operations';
import type { AppData, Result } from '../core/types';
import type { WeekKey } from '../core/weeks';
import { storage } from '../storage';
import { NoAccessError, type SyncStatus } from '../storage/adapter';
import type { ToastMsg } from './components/widgets';
import { AccessProblem, LoginScreen } from './pages/LoginScreen';

interface Store {
  data: AppData;
  today: Date;
  /** Past een resultaat toe; toont een melding bij een fout. Geeft true terug bij succes. */
  run: (r: Result, okMessage?: string) => boolean;
  /** Als `run`, maar viert het als iemand daardoor al zijn of haar weektaken af heeft. */
  runInWeek: (key: WeekKey, r: Result) => boolean;
  replaceData: (d: AppData) => void;
  notify: (text: string, kind?: ToastMsg['kind']) => void;
  toasts: ToastMsg[];
  closeToast: (id: number) => void;
  celebrating: string | null;
  stopCelebrating: () => void;
  /** True als de gegevens gedeeld worden (online opslag). */
  shared: boolean;
  /** Ingelogd e-mailadres (alleen bij gedeelde opslag). */
  email: string | null;
  signOut: () => Promise<void>;
  syncStatus: SyncStatus;
}

const Ctx = createContext<Store | null>(null);

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore buiten StoreProvider');
  return s;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const [phase, setPhase] = useState<'checking' | 'login' | 'loading' | 'ready' | 'noaccess' | 'error'>('checking');
  const [problem, setProblem] = useState('');
  const [email, setEmail] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({ state: 'synced' });
  const [today, setToday] = useState(() => new Date());
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [celebrating, setCelebrating] = useState<string | null>(null);
  const toastId = useRef(0);
  const dataRef = useRef<AppData | null>(null);
  dataRef.current = data;

  // Eerst controleren of inloggen nodig is.
  useEffect(() => {
    if (!storage.auth) {
      setPhase('loading');
      return;
    }
    storage.auth.currentEmail().then((e) => {
      setEmail(e);
      setPhase(e ? 'loading' : 'login');
    });
  }, []);

  // Laden en luisteren naar wijzigingen van buitenaf.
  useEffect(() => {
    if (phase !== 'loading') return;
    let alive = true;
    storage
      .load()
      .then((d) => {
        if (!alive) return;
        setData(d ?? createDefaultData());
        setPhase('ready');
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setProblem(e instanceof Error ? e.message : String(e));
        setPhase(e instanceof NoAccessError ? 'noaccess' : 'error');
      });
    const unsubStatus = storage.onStatus?.(setSyncStatus);
    return () => {
      alive = false;
      unsubStatus?.();
    };
  }, [phase]);

  const ready = phase === 'ready';
  useEffect(() => {
    if (!ready) return;
    const unsub = storage.subscribe?.((d) => setData(d));
    const unsubStatus = storage.onStatus?.(setSyncStatus);
    return () => {
      unsub?.();
      unsubStatus?.();
    };
  }, [ready]);

  const signOut = useCallback(async () => {
    await storage.auth?.signOut();
    await storage.clear();
    setData(null);
    setEmail(null);
    setPhase('login');
  }, []);

  // "Vandaag" bijhouden, zodat de app na middernacht van zondag naar de nieuwe week springt.
  useEffect(() => {
    const t = window.setInterval(() => setToday(new Date()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const persist = useCallback((d: AppData) => {
    setData(d);
    storage.save(d).catch(() => notifyRef.current?.('Opslaan is mislukt. Exporteer je gegevens voor de zekerheid.', 'error'));
  }, []);

  const notify = useCallback((text: string, kind: ToastMsg['kind'] = 'info') => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-2), { id, text, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3500);
  }, []);
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const run = useCallback(
    (r: Result, okMessage?: string) => {
      if (!r.ok) {
        notify(r.error, 'error');
        return false;
      }
      persist(r.data);
      if (okMessage) notify(okMessage);
      return true;
    },
    [notify, persist],
  );

  const runInWeek = useCallback(
    (key: WeekKey, r: Result) => {
      const before = dataRef.current;
      if (!run(r) || !before || !r.ok) return false;
      const a = weekTotals(before, key);
      const b = weekTotals(r.data, key);
      const who = ([0, 1] as const).find((p) => !a[p].allDone && b[p].allDone);
      if (who !== undefined) setCelebrating(r.data.settings.names[who]);
      return true;
    },
    [run],
  );

  const stopCelebrating = useCallback(() => setCelebrating(null), []);
  const closeToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  if (phase === 'login') {
    return (
      <LoginScreen
        onSignedIn={(e) => {
          setEmail(e);
          setPhase('loading');
        }}
      />
    );
  }
  if (phase === 'noaccess' || phase === 'error') {
    return <AccessProblem message={problem} email={email} onRetry={() => setPhase('loading')} onSignOut={signOut} />;
  }
  if (!data || phase !== 'ready') {
    return (
      <div className="flex min-h-dvh items-center justify-center text-ink-soft" role="status">
        Laden…
      </div>
    );
  }

  return (
    <Ctx.Provider
      value={{
        data,
        today,
        run,
        runInWeek,
        replaceData: persist,
        notify,
        toasts,
        closeToast,
        celebrating,
        stopCelebrating,
        shared: storage.shared,
        email,
        signOut,
        syncStatus,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
