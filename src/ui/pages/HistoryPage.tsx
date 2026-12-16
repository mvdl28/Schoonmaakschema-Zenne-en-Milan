import { ChevronRight } from 'lucide-react';
import { currentWeekKey, formatHours, weekTotals, type PersonTotals } from '../../core/operations';
import { planForWeek } from '../../core/schedule';
import { DEFAULT_ENTRY, itemStatus } from '../../core/status';
import type { PersonIndex } from '../../core/types';
import { keyFromIndex, weekIndex, weekLabel, weekRangeLabel, type WeekKey } from '../../core/weeks';
import { TaskIcon } from '../components/icons';
import { ModeBadge, PageTitle, StatusBadge } from '../components/widgets';
import { useStore } from '../store';

const pct = (t: Pick<PersonTotals, 'executed' | 'thorough'>) => (t.executed === 0 ? '–' : `${Math.round((t.thorough / t.executed) * 100)}%`);

export function HistoryPage({ onOpenWeek }: { onOpenWeek: (w: WeekKey) => void }) {
  const { data, today } = useStore();
  const cur = weekIndex(data.settings.startMonday, currentWeekKey(today));
  const weeks: WeekKey[] = [];
  for (let i = cur - 1; i >= 0; i--) weeks.push(keyFromIndex(data.settings.startMonday, i));

  const sum = [0, 1].map(() => ({ assignedMin: 0, doneMin: 0, executed: 0, thorough: 0 }));
  const perWeek = weeks.map((w) => {
    const t = weekTotals(data, w);
    for (const p of [0, 1] as PersonIndex[]) {
      sum[p].assignedMin += t[p].assignedMin;
      sum[p].doneMin += t[p].doneMin;
      sum[p].executed += t[p].executed;
      sum[p].thorough += t[p].thorough;
    }
    return t;
  });

  return (
    <div>
      <PageTitle title="Geschiedenis" subtitle="De afgelopen weken, met status en uitvoering per taak." />
      {weeks.length === 0 ? (
        <div className="card p-6 text-ink-soft">Nog geen afgelopen weken. Na de eerste week verschijnt hier het overzicht.</div>
      ) : (
        <>
          <section className="card mb-5 p-4" aria-labelledby="totaal">
            <h2 id="totaal" className="mb-3 font-extrabold">
              Totaal over {weeks.length} {weeks.length === 1 ? 'week' : 'weken'}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {([0, 1] as PersonIndex[]).map((p) => (
                <div key={p} className="rounded-2xl bg-gradient-to-br from-sop-50 to-mint-50 p-3 ring-1 ring-mint-100">
                  <p className="font-bold">{data.settings.names[p]}</p>
                  <dl className="mt-1 grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <dt className="text-xs font-bold text-ink-soft">Toegewezen</dt>
                      <dd className="font-extrabold tabular-nums">{formatHours(sum[p].assignedMin)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold text-ink-soft">Afgerond</dt>
                      <dd className="font-extrabold tabular-nums">{formatHours(sum[p].doneMin)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs font-bold text-ink-soft">Grondig</dt>
                      <dd className="font-extrabold tabular-nums">{pct(sum[p])}</dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-ink-soft">"Grondig" is het aandeel van de uitgevoerde taken (status niet "Nog niet gedaan") dat grondig is gedaan.</p>
          </section>

          <ol className="space-y-3">
            {weeks.map((w, wi) => {
              const plan = planForWeek(data, w);
              const t = perWeek[wi];
              return (
                <li key={w}>
                  <article className="card p-4">
                    <header className="mb-2 flex flex-wrap items-center gap-2">
                      <h2 className="font-extrabold">{weekLabel(w)}</h2>
                      <span className="text-sm text-ink-soft">{weekRangeLabel(w)}</span>
                      <button type="button" className="btn-ghost ml-auto px-3" onClick={() => onOpenWeek(w)} aria-label={`${weekLabel(w)} openen om aan te passen`}>
                        Aanpassen <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    </header>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {([0, 1] as PersonIndex[]).map((p) => (
                        <div key={p}>
                          <p className="mb-1 flex flex-wrap items-baseline gap-x-2 text-sm font-bold">
                            {data.settings.names[p]}
                            <span className="font-semibold text-ink-soft">
                              {formatHours(t[p].doneMin)} van {formatHours(t[p].assignedMin)} · grondig {pct(t[p])}
                            </span>
                          </p>
                          <ul className="space-y-1.5">
                            {plan
                              .filter((it) => it.person === p)
                              .map((it) => {
                                const e = data.weeks[w]?.entries?.[it.taskId] ?? DEFAULT_ENTRY;
                                const st = itemStatus(it, e);
                                return (
                                  <li key={it.taskId} className="flex flex-wrap items-center gap-1.5 text-sm">
                                    <TaskIcon icon={it.icon} size={16} className="text-mint-700" />
                                    <span className="mr-1">{it.name}</span>
                                    <StatusBadge status={st} />
                                    {st !== 'niet' && <ModeBadge mode={e.mode} />}
                                  </li>
                                );
                              })}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </article>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}
