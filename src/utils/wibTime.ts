import type { Quarter } from '../types';

export const WIB_TIMEZONE = 'Asia/Jakarta';

export interface WibDateParts {
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  hour: string;
  minute: string;
  second: string;
}

/**
 * Extracts exact calendar & clock components in Asia/Jakarta (WIB) regardless of the user's browser timezone.
 */
export function getWibDateParts(date: Date = new Date()): WibDateParts {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: WIB_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);

    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value || '00';

    const rawHour = get('hour');
    const hour = rawHour === '24' ? '00' : rawHour.padStart(2, '0');

    return {
      year: Number(get('year')) || date.getFullYear(),
      month: Number(get('month')) || date.getMonth() + 1,
      day: Number(get('day')) || date.getDate(),
      hour,
      minute: get('minute').padStart(2, '0'),
      second: get('second').padStart(2, '0'),
    };
  } catch {
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      hour: String(date.getHours()).padStart(2, '0'),
      minute: String(date.getMinutes()).padStart(2, '0'),
      second: String(date.getSeconds()).padStart(2, '0'),
    };
  }
}

export function getCurrentYearWib(date: Date = new Date()): number {
  return getWibDateParts(date).year;
}

export function getNextYearWib(date: Date = new Date()): number {
  return getCurrentYearWib(date) + 1;
}

export function getCurrentMonthWib(date: Date = new Date()): number {
  return getWibDateParts(date).month;
}

/** Returns YYYY-MM-DD in Asia/Jakarta (WIB). */
export function getTodayWibIsoDate(date: Date = new Date()): string {
  const { year, month, day } = getWibDateParts(date);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Returns HH:mm:ss WIB in Asia/Jakarta. */
export function getCurrentWibTime(date: Date = new Date()): string {
  const { hour, minute, second } = getWibDateParts(date);
  return `${hour}:${minute}:${second} WIB`;
}

/**
 * Determines active Quarter (Q1-Q4) based on the Indonesian academic calendar (Jul-Jun):
 * Jul-Sep -> Q1 | Okt-Des -> Q2 | Jan-Mar -> Q3 | Apr-Jun -> Q4
 */
export function getActiveQuarterWib(date: Date = new Date()): Quarter {
  const month = getCurrentMonthWib(date);
  if (month >= 7 && month <= 9) return 'Q1';
  if (month >= 10 && month <= 12) return 'Q2';
  if (month >= 1 && month <= 3) return 'Q3';
  return 'Q4';
}

/**
 * Determines active Academic Year (e.g. '2026-2027') based on current WIB month (Jul-Jun cycle).
 */
export function getActiveAcademicYearWib(date: Date = new Date()): string {
  const { year, month } = getWibDateParts(date);
  const startYear = month >= 7 ? year : year - 1;
  return `${startYear}-${startYear + 1}`;
}

/** Returns the previous academic year string (e.g. '2025-2026' when active is '2026-2027'). */
export function getPreviousAcademicYear(academicYear: string): string {
  const match = academicYear.match(/^(\d{4})-(\d{4})$/);
  if (!match) return academicYear;
  const start = Number(match[1]) - 1;
  return `${start}-${start + 1}`;
}

/** Returns a rolling list of Academic Years centered around the active WIB academic year. */
export function getDynamicAcademicYears(date: Date = new Date()): string[] {
  const { year, month } = getWibDateParts(date);
  const startYear = month >= 7 ? year : year - 1;
  return [
    `${startYear - 1}-${startYear}`,
    `${startYear}-${startYear + 1}`,
    `${startYear + 1}-${startYear + 2}`,
  ];
}

/** Returns a rolling list of Payment Years centered around the current WIB year. */
export function getDynamicPaymentYears(date: Date = new Date()): number[] {
  const y = getCurrentYearWib(date);
  return [y - 1, y, y + 1];
}

/** Formats live Indonesian date & WIB clock for the header. */
export function formatLiveWibDisplay(date: Date = new Date()): {
  fullDate: string;
  shortDate: string;
  time: string;
} {
  try {
    const fullDate = new Intl.DateTimeFormat('id-ID', {
      timeZone: WIB_TIMEZONE,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);

    const shortDate = new Intl.DateTimeFormat('id-ID', {
      timeZone: WIB_TIMEZONE,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date);

    return {
      fullDate,
      shortDate,
      time: getCurrentWibTime(date),
    };
  } catch {
    return {
      fullDate: getTodayWibIsoDate(date),
      shortDate: getTodayWibIsoDate(date),
      time: getCurrentWibTime(date),
    };
  }
}

/** Formats an ISO timestamp or date string into readable Indonesian date + WIB time. */
export function formatWibDateTime(isoOrDate: string): string {
  if (!isoOrDate) return '-';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  try {
    const datePart = new Intl.DateTimeFormat('id-ID', {
      timeZone: WIB_TIMEZONE,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
    const { hour, minute } = getWibDateParts(d);
    return `${datePart}, ${hour}:${minute} WIB`;
  } catch {
    return isoOrDate;
  }
}

export const CURRENT_YEAR = getCurrentYearWib();
export const NEXT_YEAR = CURRENT_YEAR + 1;
export const CURRENT_MONTH = getCurrentMonthWib();
