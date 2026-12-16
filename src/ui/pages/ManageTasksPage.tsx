import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarClock, ClipboardCopy, Download, GripVertical, ListPlus, Pencil, Plus, Sparkles, Timer, Trash2, Upload, X } from 'lucide-react';
import {
  addSubtask,
  addTask,
  deleteSubtask,
  deleteTask,
  exportSubtasks,
  formatHours,
  importSubtasks,
  moveSubtask,
  moveTask,
  updateSubtask,
  updateTask,
} from '../../core/operations';
import { freqLabel as subFreqLabel } from '../../core/subtasks';
import type { IconKey, Subtask, SubtaskFreq, Task } from '../../core/types';
import defaultSubtasks from '../../core/defaultSubtasks.json';
import { TASK_ICONS, TaskIcon } from '../components/icons';
import { PageTitle } from '../components/widgets';
import { useStore } from '../store';
import { downloadJson } from '../download';

const freqLabel = (t: Task) => (t.intervalWeeks <= 1 ? 'wekelijks' : `1× per ${t.intervalWeeks} weken`);

export function ManageTasksPage() {
  const { data } = useStore();
  return (
    <div>
      <PageTitle title="Taken beheren" subtitle="Hoofdtaken en hun subtaken. Wijzigingen gelden vanaf deze week; eerdere weken blijven zoals ze waren." />
      <div className="space-y-4">
        {data.tasks.map((t, i) => (
          <TaskCard key={t.id} task={t} index={i} count={data.tasks.length} />
        ))}
      </div>
      <NewTaskForm />
      <ImportExport />
    </div>
  );
}

/* ------------------------------------------------------------------ */

function TaskCard({ task, index, count }: { task: Task; index: number; count: number }) {
  const { data, today, run } = useStore();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const subs = data.subtasks[task.id] ?? [];

  return (
    <section className="card p-4" aria-labelledby={`task-${task.id}`}>
      <header className="flex flex-wrap items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-sop-100 to-mint-100 text-mint-800">
          <TaskIcon icon={task.icon} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`task-${task.id}`} className="font-extrabold">
            {task.name}
          </h2>
          <p className="text-sm text-ink-soft">
            {formatHours(task.durationMin)} · {freqLabel(task)} · sleutel voor import: <code className="rounded bg-mint-50 px-1">{task.id}</code>
          </p>
        </div>
        <div className="flex items-center">
          <button type="button" className="icon-btn" disabled={index === 0} onClick={() => run(moveTask(data, task.id, -1))} aria-label={`${task.name} omhoog`}>
            <ArrowUp size={18} aria-hidden="true" />
          </button>
          <button type="button" className="icon-btn" disabled={index === count - 1} onClick={() => run(moveTask(data, task.id, 1))} aria-label={`${task.name} omlaag`}>
            <ArrowDown size={18} aria-hidden="true" />
          </button>
          <button type="button" className="icon-btn" aria-expanded={editing} onClick={() => setEditing((e) => !e)} aria-label={`${task.name} bewerken`}>
            <Pencil size={18} aria-hidden="true" />
          </button>
        </div>
      </header>

      {editing && (
        <div className="mt-3 rounded-2xl bg-mint-50/70 p-3 ring-1 ring-mint-100">
          <TaskForm
            initial={task}
            submitLabel="Opslaan"
            onSubmit={(v) => run(updateTask(data, task.id, v, today), 'Taak opgeslagen') && setEditing(false)}
            onCancel={() => setEditing(false)}
          />
          <div className="mt-3 border-t border-mint-100 pt-3">
            {!confirmDelete ? (
              <button type="button" className="btn-danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 size={16} aria-hidden="true" /> Hoofdtaak verwijderen
              </button>
            ) : (
              <div role="alertdialog" aria-label="Verwijderen bevestigen" className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold">"{task.name}" en de subtaken verwijderen?</span>
                <button type="button" className="btn-danger" onClick={() => run(deleteTask(data, task.id, today), 'Taak verwijderd')}>
                  Ja, verwijderen
                </button>
                <button type="button" className="btn-ghost" onClick={() => setConfirmDelete(false)}>
                  Annuleren
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <SubtaskList taskId={task.id} taskName={task.name} />
      {subs.length === 0 && <p className="sr-only">Nog geen subtaken.</p>}
    </section>
  );
}

/* ------------------------------------------------------------------ */

type TaskValues = Omit<Task, 'id'>;

function TaskForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: TaskValues;
  submitLabel: string;
  onSubmit: (v: TaskValues) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [hours, setHours] = useState(String(initial.durationMin / 60).replace('.', ','));
  const [periodic, setPeriodic] = useState(initial.intervalWeeks > 1);
  const [interval, setIntervalWeeks] = useState(String(initial.intervalWeeks > 1 ? initial.intervalWeeks : 13));
  const [offset, setOffset] = useState(String(initial.offsetWeeks));
  const [icon, setIcon] = useState<IconKey>(initial.icon);
  const uid = useRef(Math.random().toString(36).slice(2, 7)).current;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          name,
          durationMin: Math.round(parseFloat(hours.replace(',', '.')) * 60),
          intervalWeeks: periodic ? parseInt(interval, 10) : 1,
          offsetWeeks: periodic ? parseInt(offset, 10) || 0 : 0,
          icon,
        });
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <div className="sm:col-span-2">
        <label className="label" htmlFor={`name-${uid}`}>
          Naam
        </label>
        <input id={`name-${uid}`} className="field" value={name} onChange={(e) => setName(e.target.value)} required />
      </div>
      <div>
        <label className="label" htmlFor={`dur-${uid}`}>
          Duur (uren)
        </label>
        <input id={`dur-${uid}`} className="field" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="bijv. 1,5" required />
      </div>
      <div>
        <label className="label" htmlFor={`freq-${uid}`}>
          Frequentie
        </label>
        <select id={`freq-${uid}`} className="field" value={periodic ? 'p' : 'w'} onChange={(e) => setPeriodic(e.target.value === 'p')}>
          <option value="w">Wekelijks (verdeeld over de pakketten)</option>
          <option value="p">Eens per … weken (om en om)</option>
        </select>
      </div>
      {periodic && (
        <>
          <div>
            <label className="label" htmlFor={`int-${uid}`}>
              Elke hoeveel weken
            </label>
            <input id={`int-${uid}`} className="field" type="number" min={2} step={1} value={interval} onChange={(e) => setIntervalWeeks(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor={`off-${uid}`}>
              Eerste beurt (weken na de startweek)
            </label>
            <input id={`off-${uid}`} className="field" type="number" min={0} step={1} value={offset} onChange={(e) => setOffset(e.target.value)} />
          </div>
        </>
      )}
      <fieldset className="sm:col-span-2">
        <legend className="label">Icoon</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(TASK_ICONS) as IconKey[]).map((k) => (
            <label
              key={k}
              title={TASK_ICONS[k].label}
              className={`flex size-11 cursor-pointer items-center justify-center rounded-xl ring-2 has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-sop-600 ${
                icon === k ? 'bg-mint-200 text-mint-800 ring-mint-400' : 'bg-white text-ink-soft ring-mint-100'
              }`}
            >
              <input type="radio" className="sr-only" name={`icon-${uid}`} value={k} checked={icon === k} onChange={() => setIcon(k)} />
              <TaskIcon icon={k} />
              <span className="sr-only">{TASK_ICONS[k].label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" className="btn-primary">
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Annuleren
          </button>
        )}
      </div>
    </form>
  );
}

function NewTaskForm() {
  const { data, today, run } = useStore();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(0);
  return (
    <section className="mt-4">
      {!open ? (
        <button type="button" className="btn-soft" onClick={() => setOpen(true)}>
          <Plus size={16} aria-hidden="true" /> Nieuwe hoofdtaak
        </button>
      ) : (
        <div className="card p-4">
          <h2 className="mb-3 font-extrabold">Nieuwe hoofdtaak</h2>
          <TaskForm
            key={key}
            initial={{ name: '', durationMin: 60, intervalWeeks: 1, offsetWeeks: 0, icon: 'sparkles' }}
            submitLabel="Toevoegen"
            onSubmit={(v) => {
              if (run(addTask(data, v, today), 'Hoofdtaak toegevoegd')) {
                setOpen(false);
                setKey((k) => k + 1);
              }
            }}
            onCancel={() => setOpen(false)}
          />
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */

function SubtaskList({ taskId, taskName }: { taskId: string; taskName: string }) {
  const { data, today, run } = useStore();
  const subs = data.subtasks[taskId] ?? [];
  const [newName, setNewName] = useState('');
  const [newBasic, setNewBasic] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const drag = useDrag(taskId);

  return (
    <div className="mt-4">
      <h3 className="mb-2 text-sm font-extrabold text-ink-soft">Subtaken</h3>
      {subs.length === 0 ? (
        <p className="rounded-xl bg-mint-50 px-3 py-2 text-sm text-ink-soft">Nog geen subtaken — voeg ze hieronder toe of importeer een lijst als JSON.</p>
      ) : (
        <ol className="space-y-1.5">
          {subs.map((s, i) => (
            <li key={s.id}>
              <SubtaskRow taskId={taskId} sub={s} index={i} count={subs.length} parentId={null} drag={drag} />
              {(s.children?.length ?? 0) > 0 && (
                <ol className="ml-6 mt-1 space-y-1 border-l-2 border-mint-100 pl-2" aria-label={`Onderdelen van ${s.name}`}>
                  {s.children!.map((c, j) => (
                    <li key={c.id}>
                      <SubtaskRow taskId={taskId} sub={c} index={j} count={s.children!.length} parentId={s.id} drag={drag} />
                    </li>
                  ))}
                </ol>
              )}
            </li>
          ))}
        </ol>
      )}
      <form
        className="mt-2 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (run(addSubtask(data, taskId, newName, newBasic, today))) {
            setNewName('');
            inputRef.current?.focus();
          }
        }}
      >
        <input
          ref={inputRef}
          className="field min-w-0 flex-1"
          placeholder="Nieuwe subtaak…"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          aria-label={`Nieuwe subtaak voor ${taskName}`}
        />
        <label className="flex min-h-11 cursor-pointer items-center gap-1.5 text-sm font-bold text-ink-soft">
          <input type="checkbox" className="size-4 accent-mint-600" checked={newBasic} onChange={(e) => setNewBasic(e.target.checked)} />
          basis
        </label>
        <button type="submit" className="btn-primary" disabled={!newName.trim()}>
          <Plus size={16} aria-hidden="true" /> Toevoegen
        </button>
      </form>
    </div>
  );
}

/** Slepen binnen dezelfde lijst (hoofdniveau of de onderdelen van één subtaak). */
function useDrag(taskId: string) {
  const { data, today, run } = useStore();
  const [from, setFrom] = useState<{ id: string; parent: string | null } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  return {
    from,
    over,
    props(id: string, parent: string | null, index: number) {
      const same = from && from.parent === parent;
      return {
        draggable: true,
        onDragStart: (e: React.DragEvent) => {
          e.stopPropagation();
          setFrom({ id, parent });
          e.dataTransfer.effectAllowed = 'move';
        },
        onDragOver: (e: React.DragEvent) => {
          if (!same) return;
          e.preventDefault();
          e.stopPropagation();
          setOver(id);
        },
        onDragLeave: () => setOver(null),
        onDrop: (e: React.DragEvent) => {
          e.preventDefault();
          e.stopPropagation();
          if (same && from.id !== id) run(moveSubtask(data, taskId, from.id, index, today));
          setFrom(null);
          setOver(null);
        },
        onDragEnd: () => {
          setFrom(null);
          setOver(null);
        },
      };
    },
  };
}

const FREQ_OPTIONS: { value: string; label: string; freq?: SubtaskFreq }[] = [
  { value: '', label: 'Elke beurt' },
  { value: 'w2', label: '1× per 2 weken', freq: { type: 'weken', every: 2, offset: 0 } },
  { value: 'w3', label: '1× per 3 weken', freq: { type: 'weken', every: 3, offset: 0 } },
  { value: 'w4', label: '1× per 4 weken', freq: { type: 'weken', every: 4, offset: 0 } },
  { value: 'maand', label: '1× per maand', freq: { type: 'maand' } },
];
const freqValue = (f?: SubtaskFreq) => (!f ? '' : f.type === 'maand' ? 'maand' : `w${f.every}`);

function SubtaskRow({
  taskId,
  sub,
  index,
  count,
  parentId,
  drag,
}: {
  taskId: string;
  sub: Subtask;
  index: number;
  count: number;
  parentId: string | null;
  drag: ReturnType<typeof useDrag>;
}) {
  const { data, today, run } = useStore();
  const [adding, setAdding] = useState(false);
  const [childName, setChildName] = useState('');
  const isGroup = (sub.children?.length ?? 0) > 0;
  const freqOptions = FREQ_OPTIONS.some((o) => o.value === freqValue(sub.freq))
    ? FREQ_OPTIONS
    : [...FREQ_OPTIONS, { value: freqValue(sub.freq), label: subFreqLabel(sub.freq), freq: sub.freq }];

  return (
    <div
      {...drag.props(sub.id, parentId, index)}
      className={`rounded-xl bg-white p-1 ring-1 ${drag.over === sub.id ? 'ring-2 ring-sop-400' : 'ring-mint-100'} ${drag.from?.id === sub.id ? 'opacity-50' : ''}`}
    >
      <div className="flex items-center gap-1">
        <span className="flex h-11 w-6 shrink-0 cursor-grab items-center justify-center text-ink-soft/60" aria-hidden="true" title="Sleep om te verplaatsen">
          <GripVertical size={16} />
        </span>
        <input
          key={sub.name}
          className={`min-h-11 min-w-0 flex-1 rounded-lg bg-transparent px-2 focus:bg-mint-50 focus:outline-none ${isGroup ? 'font-extrabold' : ''}`}
          defaultValue={sub.name}
          aria-label={`Naam van subtaak ${sub.name}`}
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (v && v !== sub.name) run(updateSubtask(data, taskId, sub.id, { name: v }, today));
            else e.target.value = sub.name;
          }}
          onKeyDown={(e) => {
            const t = e.target as HTMLInputElement;
            if (e.key === 'Enter') t.blur();
            if (e.key === 'Escape') {
              t.value = sub.name;
              t.blur();
            }
          }}
        />
        <button type="button" className="icon-btn size-9" disabled={index === 0} onClick={() => run(moveSubtask(data, taskId, sub.id, index - 1, today))} aria-label={`${sub.name} omhoog`}>
          <ArrowUp size={16} aria-hidden="true" />
        </button>
        <button type="button" className="icon-btn size-9" disabled={index === count - 1} onClick={() => run(moveSubtask(data, taskId, sub.id, index + 1, today))} aria-label={`${sub.name} omlaag`}>
          <ArrowDown size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="icon-btn size-9 hover:bg-red-100 hover:text-red-800"
          onClick={() => run(deleteSubtask(data, taskId, sub.id, today))}
          aria-label={`${sub.name} verwijderen${isGroup ? ' (met onderdelen)' : ''}`}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-1 pl-7 pr-1">
        <label className="flex min-h-9 cursor-pointer items-center gap-1.5 text-xs font-bold text-ink-soft" title="Hoort bij een snelle beurt">
          <input
            type="checkbox"
            className="size-4 accent-mint-600"
            checked={sub.basic}
            onChange={(e) => run(updateSubtask(data, taskId, sub.id, { basic: e.target.checked }, today))}
          />
          <Timer size={14} aria-hidden="true" /> basis{isGroup ? ' (hele groep)' : ''}
        </label>
        <label className="flex items-center gap-1.5 text-xs font-bold text-ink-soft">
          <CalendarClock size={14} aria-hidden="true" />
          <span className="sr-only">Frequentie van {sub.name}</span>
          <select
            className="min-h-9 rounded-lg border-2 border-mint-100 bg-white px-2 text-xs font-bold text-ink focus:border-sop-400 focus:outline-none"
            value={freqValue(sub.freq)}
            onChange={(e) => {
              const opt = freqOptions.find((o) => o.value === e.target.value);
              run(updateSubtask(data, taskId, sub.id, { freq: opt?.freq }, today));
            }}
          >
            {freqOptions.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {parentId === null && (
          <button type="button" className="btn-ghost min-h-9 px-2 text-xs" aria-expanded={adding} onClick={() => setAdding((a) => !a)}>
            <ListPlus size={14} aria-hidden="true" /> Onderdeel
          </button>
        )}
      </div>
      {adding && (
        <form
          className="flex flex-wrap items-center gap-2 px-1 pb-1 pl-7"
          onSubmit={(e) => {
            e.preventDefault();
            if (run(addSubtask(data, taskId, childName, false, today, sub.id))) setChildName('');
          }}
        >
          <input
            autoFocus
            className="field min-h-9 min-w-0 flex-1 py-1 text-sm"
            placeholder={`Onderdeel van ${sub.name}…`}
            value={childName}
            onChange={(e) => setChildName(e.target.value)}
            aria-label={`Nieuw onderdeel van ${sub.name}`}
          />
          <button type="submit" className="btn-primary min-h-9" disabled={!childName.trim()}>
            <Plus size={14} aria-hidden="true" /> Toevoegen
          </button>
        </form>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

const EXAMPLE = `{
  "badkamer": [
    { "naam": "Douche", "subtaken": [
      { "naam": "Douchewanden" },
      { "naam": "Doucheputje", "basis": true }
    ] },
    { "naam": "WC", "basis": true },
    { "naam": "Douchemat uitwassen", "frequentie": "maandelijks" }
  ]
}`;

function ImportExport() {
  const { data, today, run, notify } = useStore();
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'vervangen' | 'toevoegen'>('vervangen');
  const [error, setError] = useState<string | null>(null);

  const doImport = (json: string) => {
    const r = importSubtasks(data, json, mode, today);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setError(null);
    run({ ok: true, data: r.data.data });
    notify(`Geïmporteerd: ${r.data.summary.perTask.map((t) => `${t.taskName} (${t.count})`).join(', ')}`);
    setText('');
  };

  const exportJson = JSON.stringify(exportSubtasks(data), null, 2);

  return (
    <section className="card mt-6 p-4" aria-labelledby="impexp">
      <h2 id="impexp" className="font-extrabold">
        Subtaken importeren en exporteren (JSON)
      </h2>
      <p className="mb-3 text-sm text-ink-soft">
        Plak een hele lijst in één keer. Gebruik als sleutel de importsleutel van de hoofdtaak (zie hierboven, bijv. <code>badkamer</code>) of de naam.
        Onderdelen zet je onder <code>"subtaken"</code>; een eigen ritme geef je met <code>"frequentie"</code>: <code>"maandelijks"</code> of <code>"elke 2 weken"</code>.
      </p>
      <label className="label" htmlFor="import-json">
        JSON
      </label>
      <textarea
        id="import-json"
        className="field min-h-40 font-mono text-sm"
        placeholder={EXAMPLE}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-describedby={error ? 'import-error' : undefined}
        spellCheck={false}
      />
      {error && (
        <p id="import-error" role="alert" className="mt-1 text-sm font-bold text-red-800">
          {error}
        </p>
      )}
      <fieldset className="mt-2 flex flex-wrap gap-4 text-sm">
        <legend className="sr-only">Importwijze</legend>
        <label className="flex min-h-11 items-center gap-2">
          <input type="radio" name="impmode" className="accent-mint-600" checked={mode === 'vervangen'} onChange={() => setMode('vervangen')} />
          Vervang de lijst van de genoemde hoofdtaken
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="radio" name="impmode" className="accent-mint-600" checked={mode === 'toevoegen'} onChange={() => setMode('toevoegen')} />
          Voeg toe aan de bestaande lijst
        </label>
      </fieldset>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={!text.trim()} onClick={() => doImport(text)}>
          <Upload size={16} aria-hidden="true" /> Importeren
        </button>
        <label className="btn-soft cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-sop-600">
          <Upload size={16} aria-hidden="true" /> Bestand kiezen…
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) doImport(await f.text());
              e.target.value = '';
            }}
          />
        </label>
        <button
          type="button"
          className="btn-soft"
          onClick={() => doImport(JSON.stringify(defaultSubtasks))}
          title="Vervangt de subtaken van badkamer, keuken, woonkamer en ramen door de vaste lijst"
        >
          <Sparkles size={16} aria-hidden="true" /> Onze vaste lijst laden
        </button>
        <button type="button" className="btn-soft" onClick={() => downloadJson('subtaken.json', exportJson)}>
          <Download size={16} aria-hidden="true" /> Exporteren
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={() =>
            navigator.clipboard
              ?.writeText(exportJson)
              .then(() => notify('Subtaken gekopieerd naar het klembord'))
              .catch(() => notify('Kopiëren lukte niet', 'error'))
          }
        >
          <ClipboardCopy size={16} aria-hidden="true" /> Kopiëren
        </button>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-bold text-ink-soft">Voorbeeld van het formaat</summary>
        <pre className="mt-2 overflow-x-auto rounded-xl bg-mint-50 p-3 text-xs">{EXAMPLE}</pre>
      </details>
    </section>
  );
}
