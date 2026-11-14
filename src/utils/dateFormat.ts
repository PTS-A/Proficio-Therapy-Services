/**
 * Centralized System-Wide Date Formatting & Validation Utility
 * Standard Format: MM-DD-YYYY (Month-Date-Year)
 * Ensures zero data loss: underlying comparisons/sorting convert cleanly via toComparableDateKey (YYYY-MM-DD),
 * while all UI display, inputs, exports, and normalized state use MM-DD-YYYY.
 */

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2199 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day;
}

export interface ParsedDateParts {
  year: number;
  month: number;
  day: number;
}

/**
 * Parses MM-DD-YYYY, MM/DD/YYYY, YYYY-MM-DD, ISO timestamps, Month DD YYYY, or Date objects
 * without UTC off-by-one shifts on calendar date strings.
 */
export function parseDateParts(value: unknown): ParsedDateParts | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    return {
      year: value.getFullYear(),
      month: value.getMonth() + 1,
      day: value.getDate(),
    };
  }

  const raw = String(value).trim();
  if (!raw || raw === '—' || raw === '-' || raw === 'N/A' || raw === 'TBD') return null;

  // 1. MM-DD-YYYY or M-D-YYYY (or with /)
  const mdyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\b.*)?$/);
  if (mdyMatch) {
    const month = parseInt(mdyMatch[1], 10);
    const day = parseInt(mdyMatch[2], 10);
    const year = parseInt(mdyMatch[3], 10);
    if (isValidCalendarDate(year, month, day)) {
      return { year, month, day };
    }
    // Fallback if legacy DD-MM-YYYY was stored (day > 12 wouldn't pass mdy, check swapped)
    if (month > 12 && day <= 12 && isValidCalendarDate(year, day, month)) {
      return { year, month: day, day: month };
    }
    return null;
  }

  // 2. YYYY-MM-DD or YYYY/MM/DD (including ISO timestamps starting with YYYY-MM-DD)
  const ymdMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s].*)?$/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10);
    const day = parseInt(ymdMatch[3], 10);
    if (isValidCalendarDate(year, month, day)) {
      return { year, month, day };
    }
    return null;
  }

  // 3. Month DD, YYYY
  const wordMatch = raw.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/);
  if (wordMatch) {
    const m = MONTH_MAP[wordMatch[1].toLowerCase()];
    const day = parseInt(wordMatch[2], 10);
    const year = parseInt(wordMatch[3], 10);
    if (m && isValidCalendarDate(year, m, day)) {
      return { year, month: m, day };
    }
  }

  // 4. General JS Date parse fallback
  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth() + 1,
      day: parsed.getDate(),
    };
  }

  return null;
}

/**
 * Strictly validates that an input string is formatted as MM-DD-YYYY and is a real calendar date.
 */
export function isValidMMDDYYYY(value: string): boolean {
  if (!value) return false;
  const match = value.trim().match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) return false;
  const month = parseInt(match[1], 10);
  const day = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  return isValidCalendarDate(year, month, day);
}

/**
 * Formats any valid date input to MM-DD-YYYY.
 */
export function formatDateMMDDYYYY(value: unknown, fallback: string = ''): string {
  const parts = parseDateParts(value);
  if (!parts) {
    if (value === null || value === undefined || String(value).trim() === '') return fallback;
    return fallback || String(value);
  }
  const mm = String(parts.month).padStart(2, '0');
  const dd = String(parts.day).padStart(2, '0');
  const yyyy = String(parts.year);
  return `${mm}-${dd}-${yyyy}`;
}

/**
 * Converts any valid date input into YYYY-MM-DD strictly for chronological comparison, sorting,
 * SLA math, or PostgreSQL DATE column persistence.
 */
export function toComparableDateKey(value: unknown): string {
  const parts = parseDateParts(value);
  if (!parts) return '';
  const mm = String(parts.month).padStart(2, '0');
  const dd = String(parts.day).padStart(2, '0');
  const yyyy = String(parts.year);
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Safely constructs a local Date object (midnight local time) from any date string (MM-DD-YYYY or YYYY-MM-DD).
 */
export function parseDateLocal(value: unknown): Date | null {
  const parts = parseDateParts(value);
  if (!parts) return null;
  return new Date(parts.year, parts.month - 1, parts.day);
}

/**
 * Formats a date or timestamp into MM-DD-YYYY hh:mm AM/PM.
 */
export function formatDateTimeMMDDYYYY(value: unknown, fallback: string = ''): string {
  if (value === null || value === undefined || String(value).trim() === '') return fallback;
  const datePart = formatDateMMDDYYYY(value, '');
  if (!datePart) return fallback || String(value);

  const d = value instanceof Date ? value : new Date(String(value));
  if (isNaN(d.getTime())) return datePart;

  // If input was purely a calendar date without time, return just MM-DD-YYYY
  const raw = String(value).trim();
  if (/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(raw) || /^\d{4}[-/]\d{2}[-/]\d{2}$/.test(raw)) {
    return datePart;
  }

  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  return `${datePart} ${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
}

/**
 * Returns today's local date formatted as MM-DD-YYYY.
 */
export function getTodayMMDDYYYY(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const yyyy = String(now.getFullYear());
  return `${mm}-${dd}-${yyyy}`;
}

/**
 * Returns current local date and time formatted as MM-DD-YYYY hh:mm AM/PM.
 */
export function getNowDateTimeMMDDYYYY(): string {
  return formatDateTimeMMDDYYYY(new Date());
}

/**
 * Formats a Date object as MM-DD-YYYY.
 */
export function dateToMMDDYYYY(date: Date): string {
  if (isNaN(date.getTime())) return getTodayMMDDYYYY();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  return `${mm}-${dd}-${yyyy}`;
}

/**
 * Formats a Date object as YYYY-MM-DD (for internal ISO/DB DATE compatibility).
 */
export function dateToComparableKey(date: Date): string {
  if (isNaN(date.getTime())) return '';
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const yyyy = String(date.getFullYear());
  return `${yyyy}-${mm}-${dd}`;
}
