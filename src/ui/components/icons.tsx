import { useId, type SVGProps } from 'react';
import { Bed, Flower2, ShowerHead, Sparkles, SprayCan, Trash2, WashingMachine, type LucideIcon } from 'lucide-react';
import type { IconKey } from '../../core/types';

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 24, children, ...rest }: P) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {children}
    </svg>
  );
}

/** Steelstofzuiger. */
export function VacuumIcon(props: P) {
  return (
    <Svg {...props}>
      <path d="M13 3h4" />
      <path d="M15 3v10" />
      <path d="M15 13l-2 3" />
      <path d="M5 16h9a3 3 0 0 1 3 3v1H5a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1z" />
      <circle cx="7" cy="20" r="1" />
      <path d="M19 9c1 .7 1.6 1.8 1.6 3" />
    </Svg>
  );
}

/** Spons met belletjes. */
export function SpongeIcon(props: P) {
  return (
    <Svg {...props}>
      <rect x="3" y="10" width="18" height="10" rx="3" />
      <path d="M3 14h18" />
      <circle cx="8" cy="17" r=".6" fill="currentColor" />
      <circle cx="12.5" cy="17.5" r=".6" fill="currentColor" />
      <circle cx="16.5" cy="16.8" r=".6" fill="currentColor" />
      <circle cx="9" cy="5.5" r="2" />
      <circle cx="15" cy="4" r="1.2" />
    </Svg>
  );
}

/** Raamtrekker. */
export function SqueegeeIcon(props: P) {
  return (
    <Svg {...props}>
      <path d="M3 7h18" />
      <path d="M4 7V5h16v2" />
      <path d="M12 7v13" />
      <path d="M6 11v1.5" />
      <path d="M18 11v2.5" />
      <path d="M8.5 12v1" />
    </Svg>
  );
}

/** Emmer; `fill` (0–1) toont hoe vol hij is. */
export function BucketIcon({ level: fillLevel = 0.5, ...props }: Omit<P, "fill"> & { level?: number }) {
  const top = 9;
  const bottom = 20;
  const level = bottom - (bottom - top) * Math.min(1, Math.max(0, fillLevel));
  const clipId = useId();
  return (
    <Svg {...props}>
      <defs>
        <clipPath id={clipId}>
          <path d="M5 9h14l-1.5 11h-11z" />
        </clipPath>
      </defs>
      <rect x="4" y={level} width="16" height={bottom - level} fill="currentColor" stroke="none" clipPath={`url(#${clipId})`} opacity={0.55} />
      <path d="M5 9h14l-1.5 11h-11z" />
      <path d="M7 9a5 5 0 0 1 10 0" />
    </Svg>
  );
}

/** Glinsterend vinkje voor "Helemaal klaar". */
export function ShinyCheckIcon(props: P) {
  return (
    <Svg {...props}>
      <path d="M4 13l4.5 4.5L18 8" />
      <path d="M19 2v4" />
      <path d="M17 4h4" />
      <path d="M21 10.5v2" />
      <path d="M20 11.5h2" />
    </Svg>
  );
}

/** Lege cirkel voor "Nog niet gedaan". */
export function EmptyIcon(props: P) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8" strokeDasharray="3 3" />
    </Svg>
  );
}

const fromLucide = (I: LucideIcon) => (props: P) => <I size={props.size ?? 24} aria-hidden="true" className={props.className} />;

export const TASK_ICONS: Record<IconKey, { label: string; Icon: (p: P) => React.ReactElement }> = {
  stofzuiger: { label: 'Stofzuiger', Icon: VacuumIcon },
  spons: { label: 'Spons', Icon: SpongeIcon },
  douche: { label: 'Douche', Icon: fromLucide(ShowerHead) },
  raamtrekker: { label: 'Raamtrekker', Icon: SqueegeeIcon },
  spuitbus: { label: 'Spuitfles', Icon: fromLucide(SprayCan) },
  bed: { label: 'Bed', Icon: fromLucide(Bed) },
  wasmachine: { label: 'Wasmachine', Icon: fromLucide(WashingMachine) },
  plant: { label: 'Plant', Icon: fromLucide(Flower2) },
  prullenbak: { label: 'Prullenbak', Icon: fromLucide(Trash2) },
  sparkles: { label: 'Glans', Icon: fromLucide(Sparkles) },
};

export function TaskIcon({ icon, size = 22, className }: { icon: IconKey; size?: number; className?: string }) {
  const Entry = TASK_ICONS[icon] ?? TASK_ICONS.sparkles;
  return <Entry.Icon size={size} className={className} />;
}
