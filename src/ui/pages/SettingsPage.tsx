import { useState } from 'react';
import { Download, KeyRound, LogOut, RotateCcw, Upload } from 'lucide-react';
import { createDefaultData, normalizeData } from '../../core/defaults';
import { formatHours, updateSettings, updateTask } from '../../core/operations';
import { isWeekly, partitionWeekly } from '../../core/schedule';
import type { PersonIndex, QuickRule, Task } from '../../core/types';
import { longDateLabel, weekKeyOf, weekLabel, parseDate } from '../../core/weeks';
import { PageTitle } from '../components/widgets';
import { downloadJson } from '../download';
import { useStore } from '../store';
import { storage } from '../../storage';

export function SettingsPage() {
  const { data, today, run } = useStore();
  const s = data.settings;
  const weekly = data.tasks.filter(isWeekly);
  const periodic = data.tasks.filter((t) => !isWeekly(t));
  const part = partitionWeekly(data.tasks, s.anchorTaskId);
  const nameOf = (id: string) => data.tasks.find((t) => t.id === id)?.name ?? id;

  return (
    <div className="space-y-5">
      <PageTitle title="Instellingen" />
      <AccountSection />

      <section className="card p-4" aria-labelledby="h-namen">
        <h2 id="h-namen" className="mb-3 font-extrabold">
          Namen
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {([0, 1] as PersonIndex[]).map((p) => (
            <div key={p}>
              <label className="label" htmlFor={`naam-${p}`}>
                Persoon {p + 1}
              </label>
              <input
                id={`naam-${p}`}
                key={s.names[p]}
                className="field"
                defaultValue={s.names[p]}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (!v) {
                    e.target.value = s.names[p];
                    return;
                  }
                  if (v === s.names[p]) return;
                  const names: [string, string] = [...s.names];
                  names[p] = v;
                  run(updateSettings(data, { names }, today), 'Naam opgeslagen');
                }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
              />
            </div>
          ))}
        </div>
      </section>

      <section className="card p-4" aria-labelledby="h-rooster">
        <h2 id="h-rooster" className="mb-3 font-extrabold">
          Rooster
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="startweek">
              Startweek (maandag)
            </label>
            <input
              id="startweek"
              type="date"
              className="field"
              value={s.startMonday}
              onChange={(e) => e.target.value && run(updateSettings(data, { startMonday: e.target.value }, today))}
              aria-describedby="startweek-hint"
            />
            <p id="startweek-hint" className="mt-1 text-sm text-ink-soft">
              {longDateLabel(s.startMonday)} · {weekLabel(weekKeyOf(parseDate(s.startMonday)))}. Een andere dag wordt de maandag van die week.
            </p>
          </div>
          <div>
            <span className="label" id="anker-label">
              In de startweek doet
            </span>
            <div className="flex flex-wrap items-center gap-2" role="group" aria-labelledby="anker-label">
              <select
                className="field w-auto flex-1"
                aria-label="Persoon"
                value={s.anchorPerson}
                onChange={(e) => run(updateSettings(data, { anchorPerson: Number(e.target.value) as PersonIndex }, today))}
              >
                <option value={0}>{s.names[0]}</option>
                <option value={1}>{s.names[1]}</option>
              </select>
              <select
                className="field w-auto flex-1"
                aria-label="Taak"
                value={s.anchorTaskId}
                onChange={(e) => run(updateSettings(data, { anchorTaskId: e.target.value }, today))}
              >
                {weekly.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
        <div className="mt-3 rounded-2xl bg-mint-50 p-3 text-sm">
          <p className="font-bold">Huidige verdeling</p>
          <p>
            Pakket 1 ({formatHours(part.pkg1Min)}): {part.pkg1.map(nameOf).join(' + ') || '–'}
          </p>
          <p>
            Pakket 2 ({formatHours(part.pkg2Min)}): {part.pkg2.map(nameOf).join(' + ') || '–'}
          </p>
          <p className="mt-1 text-ink-soft">De pakketten wisselen elke week van persoon. Wijzigingen gelden vanaf deze week; eerdere weken blijven zoals ze waren.</p>
        </div>
      </section>

      {periodic.length > 0 && (
        <section className="card p-4" aria-labelledby="h-periodiek">
          <h2 id="h-periodiek" className="mb-3 font-extrabold">
            Ramen en andere extra beurten
          </h2>
          <div className="space-y-4">
            {periodic.map((t) => (
              <PeriodicSettings key={`${t.id}-${t.intervalWeeks}-${t.durationMin}`} task={t} />
            ))}
          </div>
        </section>
      )}

      <section className="card p-4" aria-labelledby="h-snel">
        <h2 id="h-snel" className="mb-1 font-extrabold">
          Snel-regel
        </h2>
        <p className="mb-2 text-sm text-ink-soft">'Snel' mag nooit twee keer achter elkaar.</p>
        <fieldset>
          <legend className="sr-only">Variant van de snel-regel</legend>
          {(
            [
              ['per-persoon', 'Per persoon (standaard)', "Wie in een week bij minstens één taak 'Snel' kiest, moet de week erna alles grondig doen."],
              ['per-taak', 'Per taak', "Is een taak de vorige keer 'Snel' gedaan, dan moet de volgende beurt grondig zijn, ongeacht wie hem doet."],
            ] as [QuickRule, string, string][]
          ).map(([v, label, desc]) => (
            <label key={v} className="flex cursor-pointer items-start gap-3 rounded-xl p-2 hover:bg-mint-50">
              <input
                type="radio"
                name="snelregel"
                className="mt-1 size-4 accent-mint-600"
                checked={s.quickRule === v}
                onChange={() => run(updateSettings(data, { quickRule: v }, today), 'Snel-regel aangepast')}
              />
              <span>
                <span className="block font-bold">{label}</span>
                <span className="block text-sm text-ink-soft">{desc}</span>
              </span>
            </label>
          ))}
        </fieldset>
      </section>

      <DataSection />
    </div>
  );
}

function PeriodicSettings({ task }: { task: Task }) {
  const { data, today, run } = useStore();
  const [interval, setIntervalWeeks] = useState(String(task.intervalWeeks));
  const [hours, setHours] = useState(String(task.durationMin / 60).replace('.', ','));
  const save = () =>
    run(
      updateTask(
        data,
        task.id,
        { intervalWeeks: parseInt(interval, 10), durationMin: Math.round(parseFloat(hours.replace(',', '.')) * 60) },
        today,
      ),
      `${task.name} opgeslagen`,
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
    >
      <p className="font-bold sm:col-span-3">{task.name}</p>
      <div>
        <label className="label" htmlFor={`int-${task.id}`}>
          Interval (weken)
        </label>
        <input id={`int-${task.id}`} type="number" min={2} className="field" value={interval} onChange={(e) => setIntervalWeeks(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor={`dur-${task.id}`}>
          Duur (uren)
        </label>
        <input id={`dur-${task.id}`} inputMode="decimal" className="field" value={hours} onChange={(e) => setHours(e.target.value)} />
      </div>
      <button type="submit" className="btn-primary">
        Opslaan
      </button>
      {parseInt(interval, 10) % 2 === 0 && (
        <p className="text-sm text-citroen-800 sm:col-span-3">
          Let op: bij een even interval valt deze beurt niet steeds samen met het lichtste pakket. De beurt gaat wel om en om.
        </p>
      )}
    </form>
  );
}

function DataSection() {
  const { data, run, replaceData, notify, shared } = useStore();
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingImport, setPendingImport] = useState<ReturnType<typeof normalizeData> | null>(null);

  return (
    <section className="card p-4" aria-labelledby="h-data">
      <h2 id="h-data" className="mb-1 font-extrabold">
        Gegevens
      </h2>
      <p className="mb-3 text-sm text-ink-soft">
        {shared
          ? 'De gegevens worden online gedeeld: wat jullie afvinken, is meteen op beide telefoons zichtbaar. Een export is handig als reservekopie.'
          : 'Alles wordt in deze browser op dit apparaat bewaard. Wil je de gegevens op een ander apparaat gebruiken? Exporteer ze hier en importeer ze daar.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-soft"
          onClick={() => downloadJson(`schoonmaakschema-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2))}
        >
          <Download size={16} aria-hidden="true" /> Alles exporteren
        </button>
        <label className="btn-soft cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-sop-600">
          <Upload size={16} aria-hidden="true" /> Alles importeren…
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              try {
                setPendingImport(normalizeData(JSON.parse(await f.text())));
              } catch (err) {
                notify(`Importeren mislukt: ${(err as Error).message}`, 'error');
              }
            }}
          />
        </label>
      </div>

      {pendingImport && (
        <div role="alertdialog" aria-label="Import bevestigen" className="mt-3 rounded-2xl bg-citroen-50 p-3 ring-1 ring-citroen-300">
          <p className="font-bold">Alle huidige gegevens vervangen door het bestand{shared ? ' (voor jullie allebei)' : ''}?</p>
          <p className="text-sm text-ink-soft">
            Het bestand bevat {pendingImport.tasks.length} hoofdtaken en {Object.keys(pendingImport.weeks).length} weken met gegevens.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                replaceData(pendingImport);
                setPendingImport(null);
                notify('Gegevens geïmporteerd');
              }}
            >
              Ja, vervangen
            </button>
            <button type="button" className="btn-ghost" onClick={() => setPendingImport(null)}>
              Annuleren
            </button>
          </div>
        </div>
      )}

      <div className="mt-4 border-t border-mint-100 pt-4">
        {!confirmReset ? (
          <button type="button" className="btn-danger" onClick={() => setConfirmReset(true)}>
            <RotateCcw size={16} aria-hidden="true" /> Alles resetten
          </button>
        ) : (
          <div role="alertdialog" aria-label="Reset bevestigen" className="rounded-2xl bg-red-50 p-3 ring-1 ring-red-200">
            <p className="font-bold text-red-800">Weet je het zeker?</p>
            <p className="text-sm text-ink-soft">
              Alle namen, taken, subtaken en afgevinkte weken worden gewist{shared ? ', ook op de telefoon van de ander' : ''}. Exporteer eerst als je iets wilt bewaren.
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                className="btn-danger"
                onClick={async () => {
                  // Bij gedeelde opslag overschrijft de standaardversie gewoon de serverversie.
                  if (!shared) await storage.clear();
                  run({ ok: true, data: createDefaultData() }, 'Alles is gereset');
                  setConfirmReset(false);
                }}
              >
                Ja, alles wissen
              </button>
              <button type="button" className="btn-ghost" onClick={() => setConfirmReset(false)}>
                Annuleren
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function AccountSection() {
  const { shared, email, signOut, notify } = useStore();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!shared || !storage.auth) return null;
  return (
    <section className="card p-4" aria-labelledby="h-account">
      <h2 id="h-account" className="mb-1 font-extrabold">
        Account
      </h2>
      <p className="mb-3 text-sm text-ink-soft">Ingelogd als {email ?? 'onbekend'}.</p>
      <form
        className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={async (e) => {
          e.preventDefault();
          if (pw !== pw2) {
            setError('De wachtwoorden zijn niet gelijk.');
            return;
          }
          setBusy(true);
          setError(null);
          try {
            await storage.auth!.changePassword(pw);
            setPw('');
            setPw2('');
            notify('Wachtwoord gewijzigd');
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div>
          <label className="label" htmlFor="pw-new">
            Nieuw wachtwoord
          </label>
          <input id="pw-new" type="password" autoComplete="new-password" minLength={6} required className="field" value={pw} onChange={(e) => setPw(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="pw-new2">
            Herhaal wachtwoord
          </label>
          <input id="pw-new2" type="password" autoComplete="new-password" minLength={6} required className="field" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        </div>
        <button type="submit" className="btn-soft" disabled={busy}>
          <KeyRound size={16} aria-hidden="true" /> Wijzigen
        </button>
        {error && (
          <p role="alert" className="text-sm font-bold text-red-800 sm:col-span-3">
            {error}
          </p>
        )}
      </form>
      <button type="button" className="btn-ghost mt-3" onClick={() => void signOut()}>
        <LogOut size={16} aria-hidden="true" /> Uitloggen
      </button>
    </section>
  );
}
