import { useEffect, useState } from 'react';
import { CalendarDays, Cloud, CloudOff, History, House, ListChecks, RefreshCw, Settings, TriangleAlert } from 'lucide-react';
import { currentWeekKey } from '../core/operations';
import type { WeekKey } from '../core/weeks';
import { BubbleBackground, Celebration, Toasts } from './components/widgets';
import { HistoryPage } from './pages/HistoryPage';
import { ManageTasksPage } from './pages/ManageTasksPage';
import { PlanningPage } from './pages/PlanningPage';
import { SettingsPage } from './pages/SettingsPage';
import { WeekPage } from './pages/WeekPage';
import { useStore } from './store';

export type Page = 'week' | 'planning' | 'geschiedenis' | 'taken' | 'instellingen';

const NAV: { page: Page; label: string; Icon: typeof House }[] = [
  { page: 'week', label: 'Deze week', Icon: House },
  { page: 'planning', label: 'Planning', Icon: CalendarDays },
  { page: 'geschiedenis', label: 'Geschiedenis', Icon: History },
  { page: 'taken', label: 'Taken', Icon: ListChecks },
  { page: 'instellingen', label: 'Instellingen', Icon: Settings },
];

function pageFromHash(): Page {
  const h = window.location.hash.replace(/^#\/?/, '');
  return (NAV.find((n) => n.page === h)?.page ?? 'week') as Page;
}

export function App() {
  const { today, toasts, closeToast, celebrating, stopCelebrating } = useStore();
  const [page, setPage] = useState<Page>(pageFromHash);
  const [week, setWeek] = useState<WeekKey>(() => currentWeekKey(new Date()));

  useEffect(() => {
    const onHash = () => setPage(pageFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.title = `${NAV.find((n) => n.page === page)?.label} · Schoonmaakschema`;
  }, [page]);

  const go = (p: Page, w?: WeekKey) => {
    if (w) setWeek(w);
    window.location.hash = p === 'week' ? '/' : `/${p}`;
    setPage(p);
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      <BubbleBackground />
      <a href="#inhoud" className="sr-only-focusable fixed left-3 top-3 z-50 rounded-full bg-white px-4 py-2 font-bold shadow">
        Naar de inhoud
      </a>

      <nav
        aria-label="Hoofdmenu"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-mint-100 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:static md:border-0 md:bg-transparent md:pb-0"
      >
        <div className="mx-auto flex max-w-5xl items-stretch justify-around md:justify-start md:gap-1 md:px-4 md:pt-4">
          <span className="mr-4 hidden items-center gap-2 text-lg font-extrabold md:flex">
            <span aria-hidden="true" className="inline-block size-7 rounded-full bg-gradient-to-br from-sop-200 to-mint-300 ring-2 ring-white" />
            Schoonmaakschema
          </span>
          {NAV.map(({ page: p, label, Icon }) => {
            const active = p === page;
            return (
              <a
                key={p}
                href={p === 'week' ? '#/' : `#/${p}`}
                onClick={(e) => {
                  e.preventDefault();
                  go(p, p === 'week' ? currentWeekKey(today) : undefined);
                }}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[11px] font-bold transition-colors md:min-h-11 md:flex-none md:flex-row md:gap-2 md:px-4 md:text-sm ${
                  active ? 'text-mint-800 md:bg-white md:shadow-sm' : 'text-ink-soft hover:text-ink'
                }`}
              >
                <span className={`flex h-7 w-12 items-center justify-center rounded-full md:h-auto md:w-auto ${active ? 'bg-mint-200 md:bg-transparent' : ''}`}>
                  <Icon size={20} aria-hidden="true" />
                </span>
                {label}
              </a>
            );
          })}
        </div>
      </nav>

      <main id="inhoud" className="mx-auto max-w-5xl px-4 pb-32 pt-5 md:pb-12">
        <SyncBadge />
        {page === 'week' && <WeekPage week={week} setWeek={setWeek} />}
        {page === 'planning' && <PlanningPage onOpenWeek={(w) => go('week', w)} />}
        {page === 'geschiedenis' && <HistoryPage onOpenWeek={(w) => go('week', w)} />}
        {page === 'taken' && <ManageTasksPage />}
        {page === 'instellingen' && <SettingsPage />}
      </main>

      <Toasts toasts={toasts} onClose={closeToast} />
      {celebrating && <Celebration name={celebrating} onDone={stopCelebrating} />}
    </>
  );
}

function SyncBadge() {
  const { shared, syncStatus } = useStore();
  if (!shared) return null;
  const view = {
    synced: { Icon: Cloud, text: 'Gedeeld · bijgewerkt', cls: 'bg-white/80 text-mint-800 ring-mint-200' },
    saving: { Icon: RefreshCw, text: 'Opslaan…', cls: 'bg-sop-100 text-sop-700 ring-sop-200' },
    offline: { Icon: CloudOff, text: 'Offline · wordt later opgeslagen', cls: 'bg-citroen-100 text-citroen-800 ring-citroen-300' },
    error: { Icon: TriangleAlert, text: 'Opslaan mislukt', cls: 'bg-red-50 text-red-800 ring-red-200' },
  }[syncStatus.state];
  return (
    <div className="mb-3 flex justify-end" role="status" aria-live="polite">
      <span className={`chip ring-1 ${view.cls}`} title={syncStatus.state === 'error' ? syncStatus.message : undefined}>
        <view.Icon size={14} aria-hidden="true" /> {view.text}
        {syncStatus.state === 'error' && <span className="sr-only">: {syncStatus.message}</span>}
      </span>
    </div>
  );
}
