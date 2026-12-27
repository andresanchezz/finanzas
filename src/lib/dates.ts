import type { PeriodKind } from '../types/finance';

const MONTHS_SHORT = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

const MONTHS_FULL = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEKDAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export interface DateRange {
  start: string;
  end: string;
}

export interface CalendarCell {
  iso: string;
  day: number;
  inMonth: boolean;
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function formatIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayIso(): string {
  return formatIsoDate(new Date());
}

export function parseIsoParts(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split('-').map(Number);
  return {
    year: y || new Date().getFullYear(),
    month: m || 1,
    day: d || 1,
  };
}

export function isoToLocalNoon(iso: string): Date {
  const { year, month, day } = parseIsoParts(iso);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

export function daysBetweenIso(startIso: string, endIso: string): number {
  const s = isoToLocalNoon(startIso).getTime();
  const e = isoToLocalNoon(endIso).getTime();
  return Math.round((e - s) / 86_400_000);
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const d = isoToLocalNoon(iso);
  d.setDate(d.getDate() + deltaDays);
  return formatIsoDate(d);
}

export function addMonthsClampedIso(
  iso: string,
  deltaMonths: number,
  preferredDay?: number | null,
): string {
  const { year, month, day } = parseIsoParts(iso);
  const totalMonths = year * 12 + (month - 1) + deltaMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDay = daysInMonth(targetYear, targetMonth);
  const desiredDay = preferredDay ?? day;
  const clampedDay = Math.min(Math.max(1, desiredDay), maxDay);
  return `${targetYear}-${pad2(targetMonth)}-${pad2(clampedDay)}`;
}

export function getWeekday(iso: string): number {
  return isoToLocalNoon(iso).getDay();
}

export function getWeekdayShort(dayOfWeek: number): string {
  return WEEKDAYS_SHORT[dayOfWeek] ?? '';
}

export function getMonthShort(month1Based: number): string {
  return MONTHS_SHORT[month1Based - 1] ?? '';
}

/**
 * Monday-first week range for a given anchor ISO date.
 */
export function getWeekRange(anchorIso: string): DateRange {
  const d = isoToLocalNoon(anchorIso);
  const jsDay = d.getDay(); // 0=Sun..6=Sat
  const offsetFromMonday = jsDay === 0 ? -6 : 1 - jsDay;
  const start = addDaysIso(anchorIso, offsetFromMonday);
  const end = addDaysIso(start, 6);
  return { start, end };
}

export function getMonthRange(anchorIso: string): DateRange {
  const { year, month } = parseIsoParts(anchorIso);
  const last = daysInMonth(year, month);
  return {
    start: `${year}-${pad2(month)}-01`,
    end: `${year}-${pad2(month)}-${pad2(last)}`,
  };
}

export function getYearRange(anchorIso: string): DateRange {
  const { year } = parseIsoParts(anchorIso);
  return {
    start: `${year}-01-01`,
    end: `${year}-12-31`,
  };
}

export function getPeriodRange(kind: PeriodKind, anchorIso: string): DateRange {
  if (kind === 'week') return getWeekRange(anchorIso);
  if (kind === 'month') return getMonthRange(anchorIso);
  return getYearRange(anchorIso);
}

export function shiftPeriodAnchor(
  kind: PeriodKind,
  anchorIso: string,
  delta: number,
): string {
  if (kind === 'week') return addDaysIso(anchorIso, delta * 7);
  if (kind === 'month') return addMonthsClampedIso(anchorIso, delta, 1);
  const { year } = parseIsoParts(anchorIso);
  return `${year + delta}-01-01`;
}

export function formatPeriodLabel(kind: PeriodKind, anchorIso: string): string {
  if (kind === 'week') {
    const { start, end } = getWeekRange(anchorIso);
    const s = parseIsoParts(start);
    const e = parseIsoParts(end);
    if (s.month === e.month && s.year === e.year) {
      return `${s.day} – ${e.day} ${MONTHS_SHORT[s.month - 1]} ${s.year}`;
    }
    if (s.year === e.year) {
      return `${s.day} ${MONTHS_SHORT[s.month - 1]} – ${e.day} ${MONTHS_SHORT[e.month - 1]} ${s.year}`;
    }
    return `${s.day} ${MONTHS_SHORT[s.month - 1]} ${s.year} – ${e.day} ${MONTHS_SHORT[e.month - 1]} ${e.year}`;
  }
  if (kind === 'month') {
    const { year, month } = parseIsoParts(anchorIso);
    return `${MONTHS_FULL[month - 1]} ${year}`;
  }
  const { year } = parseIsoParts(anchorIso);
  return `${year}`;
}

export function formatDisplayDate(iso: string, referenceToday = todayIso()): string {
  const { year, month, day } = parseIsoParts(iso);
  const short = `${day} ${MONTHS_SHORT[month - 1]}`;
  if (iso === referenceToday) return `Hoy · ${short}`;
  if (iso === addDaysIso(referenceToday, -1)) return `Ayer · ${short}`;
  const wd = WEEKDAYS_SHORT[getWeekday(iso)];
  const currentYear = parseIsoParts(referenceToday).year;
  return year === currentYear ? `${wd} ${short}` : `${wd} ${short} ${year}`;
}

export function formatShortDate(iso: string): string {
  const { month, day } = parseIsoParts(iso);
  return `${day} ${MONTHS_SHORT[month - 1]}`;
}

export function getMonthCalendarGrid(year: number, month1Based: number): CalendarCell[] {
  const firstIso = `${year}-${pad2(month1Based)}-01`;
  const firstDow = getWeekday(firstIso); // 0=Sun..6=Sat
  const leadingEmpty = firstDow === 0 ? 6 : firstDow - 1; // Monday first
  const totalDays = daysInMonth(year, month1Based);

  const cells: CalendarCell[] = [];
  for (let i = leadingEmpty; i > 0; i--) {
    const iso = addDaysIso(firstIso, -i);
    cells.push({
      iso,
      day: parseIsoParts(iso).day,
      inMonth: false,
    });
  }
  for (let d = 1; d <= totalDays; d++) {
    cells.push({
      iso: `${year}-${pad2(month1Based)}-${pad2(d)}`,
      day: d,
      inMonth: true,
    });
  }
  const remainder = cells.length % 7;
  if (remainder !== 0) {
    const trailing = 7 - remainder;
    const lastIso = `${year}-${pad2(month1Based)}-${pad2(totalDays)}`;
    for (let i = 1; i <= trailing; i++) {
      const iso = addDaysIso(lastIso, i);
      cells.push({
        iso,
        day: parseIsoParts(iso).day,
        inMonth: false,
      });
    }
  }
  return cells;
}
