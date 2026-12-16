import {
  addDays,
  addWeeks,
  differenceInCalendarDays,
  format,
  getISOWeek,
  getISOWeekYear,
  parseISO,
  startOfISOWeek,
} from 'date-fns';
import { nl } from 'date-fns/locale';

/** ISO-weeksleutel, bijv. "2027-W01". */
export type WeekKey = string;

export function mondayOf(date: Date): Date {
  return startOfISOWeek(date);
}

export function weekKeyOf(date: Date): WeekKey {
  const year = getISOWeekYear(date);
  const week = getISOWeek(date);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** Maandag (lokale tijd, 00:00) van een ISO-week. */
export function mondayOfKey(key: WeekKey): Date {
  const m = /^(\d{4})-W(\d{2})$/.exec(key);
  if (!m) throw new Error(`Ongeldige weeksleutel: ${key}`);
  const year = Number(m[1]);
  const week = Number(m[2]);
  // 4 januari valt altijd in ISO-week 1.
  const week1 = startOfISOWeek(new Date(year, 0, 4));
  return addWeeks(week1, week - 1);
}

export function parseDate(iso: string): Date {
  return parseISO(iso);
}

export function toIsoDate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/** Aantal weken tussen de startweek en de gegeven week (0 = startweek, negatief = ervoor). */
export function weekIndex(startMonday: string, key: WeekKey): number {
  const start = mondayOf(parseDate(startMonday));
  const days = differenceInCalendarDays(mondayOfKey(key), start);
  return Math.round(days / 7);
}

export function keyFromIndex(startMonday: string, index: number): WeekKey {
  return weekKeyOf(addWeeks(mondayOf(parseDate(startMonday)), index));
}

export function shiftWeek(key: WeekKey, delta: number): WeekKey {
  return weekKeyOf(addWeeks(mondayOfKey(key), delta));
}

export function weekNumber(key: WeekKey): number {
  return Number(key.slice(6));
}

/** "4 – 10 januari 2027" */
export function weekRangeLabel(key: WeekKey): string {
  const mon = mondayOfKey(key);
  const sun = addDays(mon, 6);
  if (mon.getMonth() === sun.getMonth()) {
    return `${format(mon, 'd', { locale: nl })} – ${format(sun, 'd MMMM yyyy', { locale: nl })}`;
  }
  if (mon.getFullYear() === sun.getFullYear()) {
    return `${format(mon, 'd MMM', { locale: nl })} – ${format(sun, 'd MMM yyyy', { locale: nl })}`;
  }
  return `${format(mon, 'd MMM yyyy', { locale: nl })} – ${format(sun, 'd MMM yyyy', { locale: nl })}`;
}

/** "Week 1 · 2027" */
export function weekLabel(key: WeekKey): string {
  return `Week ${weekNumber(key)} · ${key.slice(0, 4)}`;
}

export function longDateLabel(iso: string): string {
  return format(parseDate(iso), 'EEEE d MMMM yyyy', { locale: nl });
}
