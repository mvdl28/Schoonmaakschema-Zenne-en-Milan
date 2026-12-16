import { useEffect, useId, useMemo } from 'react';
import { Sparkles, Timer, X } from 'lucide-react';
import { MODE_LABEL, STATUS_LABEL } from '../../core/status';
import type { Mode, Status } from '../../core/types';
import { BucketIcon, EmptyIcon, ShinyCheckIcon } from './icons';

/* ------------------------------------------------------------------ */
/* Badges: altijd icoon + tekst, zodat ze ook zonder kleur te lezen zijn */
/* ------------------------------------------------------------------ */

const STATUS_STYLE: Record<Status, string> = {
  niet: 'bg-slate-100 text-slate-700 ring-slate-200',
  gedeeltelijk: 'bg-sop-100 text-sop-700 ring-sop-200',
  klaar: 'bg-mint-100 text-mint-800 ring-mint-300',
};

export function StatusIcon({ status, size = 16 }: { status: Status; size?: number }) {
  if (status === 'niet') return <EmptyIcon size={size} />;
  if (status === 'gedeeltelijk') return <BucketIcon size={size} level={0.5} />;
  return <ShinyCheckIcon size={size} />;
}

export function StatusBadge({ status, compact = false }: { status: Status; compact?: boolean }) {
  return (
    <span className={`chip ring-1 ${STATUS_STYLE[status]}`}>
      <StatusIcon status={status} />
      {compact ? <span className="sr-only">{STATUS_LABEL[status]}</span> : STATUS_LABEL[status]}
    </span>
  );
}

export function ModeIcon({ mode, size = 16 }: { mode: Mode; size?: number }) {
  return mode === 'snel' ? <Timer size={size} aria-hidden="true" /> : <Sparkles size={size} aria-hidden="true" />;
}

export function ModeBadge({ mode, compact = false }: { mode: Mode; compact?: boolean }) {
  const cls = mode === 'snel' ? 'bg-citroen-100 text-citroen-800 ring-citroen-300' : 'bg-white text-mint-700 ring-mint-200';
  return (
    <span className={`chip ring-1 ${cls}`}>
      <ModeIcon mode={mode} />
      {compact ? <span className="sr-only">{MODE_LABEL[mode]}</span> : MODE_LABEL[mode]}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Voortgang: een emmer die vol sop loopt                              */
/* ------------------------------------------------------------------ */

export function BucketProgress({ done, total, label }: { done: number; total: number; label: string }) {
  const id = useId();
  const frac = total === 0 ? 0 : done / total;
  // Binnenkant van de emmer loopt van y=18 (rand) tot y=58 (bodem).
  const top = 18;
  const bottom = 58;
  const level = bottom - (bottom - top) * frac;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={`${done} van ${total} subtaken afgevinkt`}
      aria-label={label}
      className="flex items-center gap-2"
    >
      <svg width="40" height="40" viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <clipPath id={`${id}-clip`}>
            <path d="M12 18h40l-5 40H17z" />
          </clipPath>
          <linearGradient id={`${id}-sop`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#bfe5f9" />
            <stop offset="1" stopColor="#5ebbec" />
          </linearGradient>
        </defs>
        <g clipPath={`url(#${id}-clip)`}>
          <rect className="bucket-fill" x="8" y={level} width="48" height={bottom - level + 2} fill={`url(#${id}-sop)`} />
          {frac > 0 && (
            <g className="suds-wave" fill="#fff" opacity="0.95">
              <circle cx="18" cy={level} r="4" />
              <circle cx="26" cy={level - 1} r="5" />
              <circle cx="35" cy={level} r="4" />
              <circle cx="43" cy={level - 1} r="5" />
              <circle cx="50" cy={level} r="3.5" />
            </g>
          )}
        </g>
        <path d="M12 18h40l-5 40H17z" fill="none" stroke="#1d3340" strokeWidth="3" strokeLinejoin="round" />
        <path d="M18 18a14 14 0 0 1 28 0" fill="none" stroke="#1d3340" strokeWidth="3" strokeLinecap="round" />
        {frac === 1 && (
          <g fill="#ffd52e" stroke="#6b5200" strokeWidth="1">
            <path className="sparkle" d="M54 6l1.5 4 4 1.5-4 1.5L54 17l-1.5-4-4-1.5 4-1.5z" />
          </g>
        )}
      </svg>
      <span className="text-sm font-extrabold tabular-nums text-ink">
        {done}/{total}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Zeepbellen op de achtergrond                                        */
/* ------------------------------------------------------------------ */

export function BubbleBackground() {
  const bubbles = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        // Vaste pseudo-willekeur, zodat de bellen bij elke render gelijk blijven.
        const r = (n: number) => ((Math.sin(i * 97.13 + n * 13.7) + 1) / 2);
        return {
          left: `${Math.round(r(1) * 100)}%`,
          size: 14 + Math.round(r(2) * 56),
          dur: 26 + Math.round(r(3) * 30),
          delay: -Math.round(r(4) * 50),
          sway: `${Math.round((r(5) - 0.5) * 80)}px`,
          top: `${Math.round(r(6) * 90)}%`,
        };
      }),
    [],
  );
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {bubbles.map((b, i) => (
        <span
          key={i}
          className="bubble"
          style={
            {
              left: b.left,
              width: b.size,
              height: b.size,
              '--dur': `${b.dur}s`,
              '--delay': `${b.delay}s`,
              '--sway': b.sway,
              '--static-top': b.top,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Viering: knappende bellen en glinsteringen                          */
/* ------------------------------------------------------------------ */

export function Celebration({ name, onDone }: { name: string; onDone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, 3200);
    return () => window.clearTimeout(t);
  }, [onDone]);
  const bubbles = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2;
        const dist = 110 + (i % 3) * 45;
        return {
          x: `${Math.round(Math.cos(angle) * dist)}px`,
          y: `${Math.round(Math.sin(angle) * dist)}px`,
          size: 16 + (i % 4) * 8,
          delay: `${(i % 5) * 0.06}s`,
        };
      }),
    [],
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center" role="status" aria-live="polite">
      <div aria-hidden="true" className="absolute inset-0">
        {bubbles.map((b, i) => (
          <span
            key={i}
            className="pop-bubble"
            style={{ width: b.size, height: b.size, '--x': b.x, '--y': b.y, '--delay': b.delay } as React.CSSProperties}
          />
        ))}
      </div>
      <div className="celebrate-card card pointer-events-auto relative mx-6 flex items-center gap-3 px-6 py-5">
        <Sparkles className="sparkle text-citroen-400" size={32} aria-hidden="true" />
        <div>
          <p className="text-lg font-extrabold">Alles blinkt, {name}!</p>
          <p className="text-sm text-ink-soft">Al je taken van deze week zijn helemaal klaar.</p>
        </div>
        <button type="button" className="icon-btn" onClick={onDone} aria-label="Sluiten">
          <X size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Meldingen                                                           */
/* ------------------------------------------------------------------ */

export interface ToastMsg {
  id: number;
  text: string;
  kind: 'error' | 'info';
}

export function Toasts({ toasts, onClose }: { toasts: ToastMsg[]; onClose: (id: number) => void }) {
  return (
    <div className="fixed inset-x-0 bottom-24 z-40 flex flex-col items-center gap-2 px-4 md:bottom-6" aria-live="assertive">
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={`toast-in flex w-full max-w-md items-start gap-3 rounded-2xl px-4 py-3 text-sm font-semibold shadow-lg ring-1 ${
            t.kind === 'error' ? 'bg-white text-red-800 ring-red-200' : 'bg-white text-ink ring-mint-200'
          }`}
        >
          <span className="flex-1">{t.text}</span>
          <button type="button" className="-m-2 icon-btn size-9" onClick={() => onClose(t.id)} aria-label="Melding sluiten">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Kleine hulpcomponenten                                              */
/* ------------------------------------------------------------------ */

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="mb-4">
      <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
      {subtitle && <p className="text-ink-soft">{subtitle}</p>}
    </header>
  );
}
