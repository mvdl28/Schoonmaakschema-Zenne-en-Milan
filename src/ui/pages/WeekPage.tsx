import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, CalendarClock, ChevronDown, ChevronLeft, ChevronRight, Info, Lock, RotateCcw, Sparkles, Timer } from 'lucide-react';
import {
  canCheckOff,
  checkAll,
  currentWeekKey,
  formatHours,
  setManualStatus,
  setMode,
  swapAll,
  swapTask,
  toggleSubtask,
  resetSwaps,
  weekPhase,
  weekTotals,
} from '../../core/operations';
import { personMustBeThorough, quickAllowed, taskMustBeThorough } from '../../core/quickRule';
import { isSwapped, other, planForWeek } from '../../core/schedule';
import { DEFAULT_ENTRY, itemStatus, progressOf, requiredSubtasks, STATUS_LABEL } from '../../core/status';
import type { Mode, PersonIndex, PlanItem, Status } from '../../core/types';
import { keyFromIndex, longDateLabel, shiftWeek, weekLabel, weekRangeLabel, type WeekKey } from '../../core/weeks';
import { leaves, freqLabel } from '../../core/subtasks';
import type { SubtaskFreq } from '../../core/types';
import { TaskIcon } from '../components/icons';
import { BucketProgress, ModeBadge, StatusBadge, StatusIcon } from '../components/widgets';
import { useStore } from '../store';

const PHASE_TEXT = {
  verleden: 'Eerdere week',
  huidig: 'Deze week',
  toekomst: 'Komende week · alleen-lezen (ruilen kan wel)',
  'voor-start': 'Vóór de startweek',
} as const;

export function WeekPage({ week, setWeek }: { week: WeekKey; setWeek: (w: WeekKey) => void }) {
  const { data, today, runInWeek } = useStore();
  const phase = weekPhase(data, week, today);
  const plan = planForWeek(data, week);
  const totals = weekTotals(data, week);
  const now = currentWeekKey(today);
  const anySwap = plan.some((it) => isSwapped(data, week, it.taskId));
  const startKey = keyFromIndex(data.settings.startMonday, 0);

  return (
    <div>
      {/* Weeknavigatie */}
      <div className="card mb-5 flex items-center gap-2 p-2">
        <button type="button" className="icon-btn" onClick={() => setWeek(shiftWeek(week, -1))} aria-label="Vorige week">
          <ChevronLeft aria-hidden="true" />
        </button>
        <div className="flex-1 text-center">
          <h1 className="text-xl font-extrabold leading-tight" aria-live="polite">
            {weekLabel(week)}
          </h1>
          <p className="text-sm text-ink-soft">{weekRangeLabel(week)}</p>
          <p className={`mt-1 inline-flex items-center gap-1 text-xs font-bold ${phase === 'huidig' ? 'text-mint-700' : 'text-ink-soft'}`}>
            {phase === 'toekomst' && <Lock size={12} aria-hidden="true" />}
            {PHASE_TEXT[phase]}
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={() => setWeek(shiftWeek(week, 1))} aria-label="Volgende week">
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
      {week !== now && (
        <div className="-mt-3 mb-4 text-center">
          <button type="button" className="btn-ghost" onClick={() => setWeek(now)}>
            <RotateCcw size={16} aria-hidden="true" /> Terug naar deze week
          </button>
        </div>
      )}

      {phase === 'voor-start' ? (
        <div className="card p-6 text-center">
          <Sparkles className="mx-auto mb-2 text-citroen-400" size={32} aria-hidden="true" />
          <p className="text-lg font-bold">Het schema begint op {longDateLabel(data.settings.startMonday)}.</p>
          <p className="mb-4 text-ink-soft">Dat is {weekLabel(startKey).toLowerCase()}. Je kunt de startweek aanpassen bij Instellingen.</p>
          <button type="button" className="btn-primary" onClick={() => setWeek(startKey)}>
            Bekijk de startweek
          </button>
        </div>
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            {([0, 1] as PersonIndex[]).map((p) => (
              <PersonCard
                key={p}
                person={p}
                week={week}
                items={plan.filter((it) => it.person === p)}
                assigned={totals[p].assignedMin}
                done={totals[p].doneMin}
                editable={canCheckOff(data, week, today)}
                onRun={(r) => runInWeek(week, r)}
              />
            ))}
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" className="btn-soft" onClick={() => runInWeek(week, swapAll(data, week))}>
              <ArrowLeftRight size={16} aria-hidden="true" /> Ruil alle taken deze week
            </button>
            {anySwap && (
              <button type="button" className="btn-ghost" onClick={() => runInWeek(week, resetSwaps(data, week))}>
                <RotateCcw size={16} aria-hidden="true" /> Ruil ongedaan maken
              </button>
            )}
          </div>
          <p className="mt-2 text-center text-xs text-ink-soft">Een ruil geldt alleen voor deze week. Daarna loopt het basisrooster gewoon door.</p>
        </>
      )}
    </div>
  );
}

function PersonCard(props: {
  person: PersonIndex;
  week: WeekKey;
  items: PlanItem[];
  assigned: number;
  done: number;
  editable: boolean;
  onRun: (r: import('../../core/types').Result) => boolean;
}) {
  const { data } = useStore();
  const { person, week, items, assigned, done } = props;
  const name = data.settings.names[person];
  const mustThorough = data.settings.quickRule === 'per-persoon' && personMustBeThorough(data, week, person);
  const allDone = items.length > 0 && assigned === done;

  return (
    <section className="card overflow-hidden" aria-labelledby={`person-${person}`}>
      <header className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-5 pb-3 pt-4 ${allDone ? 'bg-mint-100' : 'bg-gradient-to-r from-sop-50 to-mint-50'}`}>
        <h2 id={`person-${person}`} className="text-lg font-extrabold">
          {name}
        </h2>
        {mustThorough && (
          <span className="chip bg-citroen-100 text-citroen-800 ring-1 ring-citroen-300">
            <Sparkles size={14} aria-hidden="true" /> Deze week grondig
          </span>
        )}
        {allDone && (
          <span className="chip bg-white text-mint-800 ring-1 ring-mint-300">
            <StatusIcon status="klaar" /> Alles klaar
          </span>
        )}
        <dl className="ml-auto flex gap-4 text-sm">
          <div>
            <dt className="text-xs font-bold text-ink-soft">Toegewezen</dt>
            <dd className="font-extrabold tabular-nums">{formatHours(assigned)}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-ink-soft">Afgerond</dt>
            <dd className="font-extrabold tabular-nums">{formatHours(done)}</dd>
          </div>
        </dl>
      </header>
      {items.length === 0 ? (
        <p className="px-5 py-6 text-ink-soft">Geen taken deze week. Lekker even niks!</p>
      ) : (
        <ul className="divide-y divide-mint-100">
          {items.map((it) => (
            <TaskRow key={it.taskId} item={it} week={week} editable={props.editable} onRun={props.onRun} />
          ))}
        </ul>
      )}
    </section>
  );
}

function TaskRow({
  item,
  week,
  editable,
  onRun,
}: {
  item: PlanItem;
  week: WeekKey;
  editable: boolean;
  onRun: (r: import('../../core/types').Result) => boolean;
}) {
  const { data, today } = useStore();
  const [open, setOpen] = useState(false);
  const entry = data.weeks[week]?.entries?.[item.taskId] ?? DEFAULT_ENTRY;
  const status = itemStatus(item, entry);
  const hasSubs = item.subtasks.length > 0;
  const progress = progressOf(entry, item.subtasks);
  const quick = quickAllowed(data, week, item.taskId);
  const taskThorough = data.settings.quickRule === 'per-taak' && taskMustBeThorough(data, week, item.taskId);
  const swapped = isSwapped(data, week, item.taskId);
  const otherName = data.settings.names[other(item.person)];
  const required = new Set(requiredSubtasks(item.subtasks, entry.mode).map((s) => s.id));
  const anyBasic = leaves(item.subtasks).some((s) => s.basic);
  const allRequiredChecked = hasSubs && progress.done === progress.total;
  const panelId = `subs-${week}-${item.taskId}`;
  const groupName = `${week}-${item.taskId}`;

  return (
    <li className="px-5 py-4">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sop-100 to-mint-100 text-mint-800">
          <TaskIcon icon={item.icon} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-extrabold leading-snug">{item.name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="chip bg-white text-ink-soft ring-1 ring-mint-100">{formatHours(item.durationMin)}</span>
            <StatusBadge status={status} />
            {entry.mode === 'snel' && <ModeBadge mode="snel" />}
            {item.periodic && <span className="chip bg-citroen-100 text-citroen-800 ring-1 ring-citroen-300">Extra beurt</span>}
            {swapped && (
              <span className="chip bg-sop-100 text-sop-700 ring-1 ring-sop-200">
                <ArrowLeftRight size={12} aria-hidden="true" /> Geruild
              </span>
            )}
            {taskThorough && (
              <span className="chip bg-citroen-100 text-citroen-800 ring-1 ring-citroen-300">
                <Sparkles size={12} aria-hidden="true" /> Deze keer grondig
              </span>
            )}
          </div>
        </div>
        {hasSubs && <BucketProgress done={progress.done} total={progress.total} label={`Voortgang ${item.name}`} />}
      </div>

      {/* Uitvoering */}
      <fieldset className="mt-3" disabled={!editable}>
        <legend className="mb-1 text-xs font-bold text-ink-soft">Uitvoering</legend>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-mint-50 p-1 ring-1 ring-mint-100">
            {(['grondig', 'snel'] as Mode[]).map((m) => {
              const disabled = m === 'snel' && !quick.allowed && entry.mode !== 'snel';
              const checked = entry.mode === m;
              return (
                <label
                  key={m}
                  className={`relative inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-bold has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-sop-600 ${
                    checked ? (m === 'snel' ? 'bg-citroen-200 text-ink shadow-sm' : 'bg-white text-mint-800 shadow-sm') : 'text-ink-soft'
                  } ${disabled || !editable ? 'cursor-not-allowed opacity-50' : ''}`}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`mode-${groupName}`}
                    value={m}
                    checked={checked}
                    disabled={disabled}
                    aria-describedby={disabled ? `why-${groupName}` : undefined}
                    onChange={() => onRun(setMode(data, week, item.taskId, m, today))}
                  />
                  {m === 'snel' ? <Timer size={16} aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />}
                  {m === 'snel' ? 'Snel' : 'Grondig'}
                </label>
              );
            })}
          </div>
          {!quick.allowed && quick.reason && (
            <span id={`why-${groupName}`} className="inline-flex items-center gap-1 text-xs font-semibold text-citroen-800">
              <Info size={14} aria-hidden="true" /> {quick.reason}
            </span>
          )}
        </div>
      </fieldset>

      {/* Status (handmatig) als er geen subtaken zijn */}
      {!hasSubs && (
        <fieldset className="mt-3" disabled={!editable}>
          <legend className="mb-1 text-xs font-bold text-ink-soft">Status</legend>
          <div className="flex flex-wrap gap-1.5">
            {(['niet', 'gedeeltelijk', 'klaar'] as Status[]).map((s) => {
              const checked = status === s;
              return (
                <label
                  key={s}
                  className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-bold ring-1 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-sop-600 ${
                    checked
                      ? s === 'klaar'
                        ? 'bg-mint-200 text-mint-800 ring-mint-400'
                        : s === 'gedeeltelijk'
                          ? 'bg-sop-100 text-sop-700 ring-sop-300'
                          : 'bg-slate-100 text-slate-800 ring-slate-300'
                      : 'bg-white text-ink-soft ring-mint-100'
                  } ${!editable ? 'cursor-not-allowed opacity-60' : ''}`}
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`status-${groupName}`}
                    value={s}
                    checked={checked}
                    onChange={() => onRun(setManualStatus(data, week, item.taskId, s, today))}
                  />
                  <StatusIcon status={s} />
                  {STATUS_LABEL[s]}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Subtaken + ruilen */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost -ml-2 px-3" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
          <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          Subtaken {hasSubs ? `(${progress.done}/${progress.total})` : ''}
        </button>
        <button type="button" className="btn-ghost px-3" onClick={() => onRun(swapTask(data, week, item.taskId))}>
          <ArrowLeftRight size={16} aria-hidden="true" />
          {swapped ? 'Terugruilen' : `Ruil naar ${otherName}`}
        </button>
      </div>

      {open && (
        <div id={panelId} className="mt-2 rounded-2xl bg-mint-50/70 p-3 ring-1 ring-mint-100">
          {!hasSubs ? (
            <p className="text-sm text-ink-soft">Nog geen subtaken — voeg ze toe via Taken beheren.</p>
          ) : (
            <>
              {entry.mode === 'snel' && anyBasic && (
                <p className="mb-2 text-xs font-semibold text-ink-soft">
                  <Timer size={12} className="inline" aria-hidden="true" /> Snelle beurt: alleen de basis-subtaken zijn nodig.
                </p>
              )}
              <ul className="space-y-1">
                {item.subtasks.map((s) =>
                  (s.children?.length ?? 0) > 0 ? (
                    <li key={s.id}>
                      <SubtaskCheck
                        label={s.name}
                        group
                        checked={s.children!.every((c) => entry.checked.includes(c.id))}
                        partial={s.children!.some((c) => entry.checked.includes(c.id))}
                        basic={s.basic}
                        freq={s.freq}
                        needed={s.children!.some((c) => required.has(c.id))}
                        disabled={!editable}
                        onToggle={() => onRun(toggleSubtask(data, week, item.taskId, s.id, today))}
                      />
                      <ul className="ml-5 space-y-0.5 border-l-2 border-mint-200 pl-2">
                        {s.children!.map((c) => (
                          <li key={c.id}>
                            <SubtaskCheck
                              label={c.name}
                              checked={entry.checked.includes(c.id)}
                              basic={c.basic && !s.basic}
                              freq={c.freq}
                              needed={required.has(c.id)}
                              disabled={!editable}
                              onToggle={() => onRun(toggleSubtask(data, week, item.taskId, c.id, today))}
                            />
                          </li>
                        ))}
                      </ul>
                    </li>
                  ) : (
                    <li key={s.id}>
                      <SubtaskCheck
                        label={s.name}
                        checked={entry.checked.includes(s.id)}
                        basic={s.basic}
                        freq={s.freq}
                        needed={required.has(s.id)}
                        disabled={!editable}
                        onToggle={() => onRun(toggleSubtask(data, week, item.taskId, s.id, today))}
                      />
                    </li>
                  ),
                )}
              </ul>
              {editable && (
                <button
                  type="button"
                  className="btn-primary mt-2"
                  onClick={() => onRun(checkAll(data, week, item.taskId, !allRequiredChecked, today))}
                >
                  {allRequiredChecked ? 'Alles uitvinken' : entry.mode === 'snel' && anyBasic ? 'Basis afvinken' : 'Alles afvinken'}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </li>
  );
}

function SubtaskCheck({
  label,
  checked,
  partial = false,
  group = false,
  basic,
  freq,
  needed,
  disabled,
  onToggle,
}: {
  label: string;
  checked: boolean;
  partial?: boolean;
  group?: boolean;
  basic: boolean;
  freq?: SubtaskFreq;
  needed: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = partial && !checked;
  }, [partial, checked]);
  return (
    <label
      className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-white ${disabled ? 'cursor-not-allowed' : ''} ${!needed ? 'opacity-70' : ''}`}
    >
      <input ref={ref} type="checkbox" className="size-5 shrink-0 accent-mint-600" checked={checked} disabled={disabled} onChange={onToggle} />
      <span className={`flex-1 ${group ? 'font-extrabold' : ''} ${checked ? 'text-ink-soft line-through decoration-mint-400 decoration-2' : ''}`}>{label}</span>
      {freq && (
        <span className="chip bg-sop-100 text-sop-700">
          <CalendarClock size={12} aria-hidden="true" /> {freqLabel(freq)}
        </span>
      )}
      {basic && (
        <span className="chip bg-citroen-100 text-citroen-800">
          <Timer size={12} aria-hidden="true" /> basis
        </span>
      )}
      {group && partial && !checked && <span className="sr-only">(gedeeltelijk afgevinkt)</span>}
      {!needed && <span className="sr-only">(niet nodig bij een snelle beurt)</span>}
    </label>
  );
}
