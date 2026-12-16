import { ArrowLeftRight, ChevronRight } from 'lucide-react';
import { currentWeekKey, formatHours, weekTotals } from '../../core/operations';
import { isSwapped, planForWeek } from '../../core/schedule';
import type { PersonIndex } from '../../core/types';
import { keyFromIndex, shiftWeek, weekIndex, weekLabel, weekRangeLabel, type WeekKey } from '../../core/weeks';
import { TaskIcon } from '../components/icons';
import { PageTitle } from '../components/widgets';
import { useStore } from '../store';

export function PlanningPage({ onOpenWeek }: { onOpenWeek: (w: WeekKey) => void }) {
  const { data, today } = useStore();
  const now = currentWeekKey(today);
  const first = weekIndex(data.settings.startMonday, now) < 0 ? keyFromIndex(data.settings.startMonday, 0) : now;
  const weeks = Array.from({ length: 12 }, (_, i) => shiftWeek(first, i));
  const periodicIds = new Set(data.tasks.filter((t) => t.intervalWeeks > 1).map((t) => t.id));

  return (
    <div>
      <PageTitle title="Planning" subtitle="De komende 12 weken. Weken met een extra beurt (zoals de ramen) zijn geel gemarkeerd; subtaken die niet elke week terugkomen staan in blauw achter de taak." />
      <ol className="space-y-3">
        {weeks.map((w) => {
          const plan = planForWeek(data, w);
          const totals = weekTotals(data, w);
          const extra = plan.filter((it) => periodicIds.has(it.taskId));
          return (
            <li key={w}>
              <article className={`card p-4 ${extra.length ? 'bg-citroen-50 ring-2 ring-citroen-300' : ''}`}>
                <header className="mb-3 flex flex-wrap items-center gap-2">
                  <h2 className="font-extrabold">{weekLabel(w)}</h2>
                  <span className="text-sm text-ink-soft">{weekRangeLabel(w)}</span>
                  {w === now && <span className="chip bg-mint-200 text-mint-800">Nu</span>}
                  {extra.map((it) => (
                    <span key={it.taskId} className="chip bg-citroen-200 text-citroen-800 ring-1 ring-citroen-300">
                      <TaskIcon icon={it.icon} size={14} /> {it.taskId === 'ramen' ? 'Ramenweek' : it.name}
                    </span>
                  ))}
                  <button type="button" className="btn-ghost ml-auto px-3" onClick={() => onOpenWeek(w)} aria-label={`Open ${weekLabel(w)}`}>
                    Openen <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </header>
                <div className="grid gap-3 sm:grid-cols-2">
                  {([0, 1] as PersonIndex[]).map((p) => (
                    <div key={p} className="rounded-2xl bg-white/80 p-3 ring-1 ring-mint-100">
                      <p className="mb-1 flex items-baseline justify-between font-bold">
                        <span>{data.settings.names[p]}</span>
                        <span className="text-sm tabular-nums text-ink-soft">{formatHours(totals[p].assignedMin)}</span>
                      </p>
                      <ul className="space-y-1 text-sm">
                        {plan
                          .filter((it) => it.person === p)
                          .map((it) => (
                            <li key={it.taskId} className="flex items-center gap-2">
                              <TaskIcon icon={it.icon} size={16} className="text-mint-700" />
                              <span className={periodicIds.has(it.taskId) ? 'font-bold' : ''}>
                                {it.name}
                                {it.subtasks.filter((x) => x.freq).length > 0 && (
                                  <span className="ml-1 text-xs font-bold text-sop-700">
                                    + {it.subtasks.filter((x) => x.freq).map((x) => x.name).join(', ')}
                                  </span>
                                )}
                              </span>
                              {isSwapped(data, w, it.taskId) && (
                                <span className="chip bg-sop-100 text-sop-700">
                                  <ArrowLeftRight size={12} aria-hidden="true" /> geruild
                                </span>
                              )}
                            </li>
                          ))}
                        {plan.every((it) => it.person !== p) && <li className="text-ink-soft">Geen taken</li>}
                      </ul>
                    </div>
                  ))}
                </div>
              </article>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
