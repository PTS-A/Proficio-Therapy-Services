/**
 * Centralized System-Wide Date Formatting & Validation Utility
 * Standard Format: MM-DD-YYYY (Month-Date-Year)
 * Ensures zero data loss: underlying comparisons/sorting convert cleanly via toComparableDateKey (YYYY-MM-DD),
 * while all UI display, inputs, exports, and normalized state use MM-DD-YYYY.
 */

export const SYSTEM_TIMEZONE = 'America/Los_Angeles';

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
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export interface ParsedDateParts {
  year: number;
  month: number;
  day: number;
}

export interface PstDateTimeParts extends ParsedDateParts {
  hour: number;
  minute: number;
  second: number;
  tzAbbr: string;
}

/**
 * Extracts exact calendar date & wall-clock time in Pacific Time (America/Los_Angeles).
 */
export function getPstDateTimeParts(date: Date = new Date()): PstDateTimeParts {
  const safeDate = isNaN(date.getTime()) ? new Date() : date;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: SYSTEM_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZoneName: 'short',
  });
  const parts = formatter.formatToParts(safeDate);
  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  return {
    year: parseInt(map.year || '2026', 10),
    month: parseInt(map.month || '1', 10),
    day: parseInt(map.day || '1', 10),
    hour: parseInt(map.hour === '24' ? '0' : (map.hour || '0'), 10),
    minute: parseInt(map.minute || '0', 10),
    second: parseInt(map.second || '0', 10),
    tzAbbr: map.timeZoneName || 'PST',
  };
}

/**
 * Returns current Pacific Time HH:mm (24h).
 */
export function getNowPstTimeHHMM(): string {
  const p = getPstDateTimeParts(new Date());
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

/**
 * Parses MM-DD-YYYY, MM/DD/YYYY, YYYY-MM-DD, ISO timestamps, Month DD YYYY, or Date objects
 * using Pacific Time (America/Los_Angeles) for Date objects and full timestamps,
 * without off-by-one shifts on calendar date strings.
 */
export function parseDateParts(value: unknown): ParsedDateParts | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    const p = getPstDateTimeParts(value);
    return {
      year: p.year,
      month: p.month,
      day: p.day,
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

  // 2. Full ISO timestamp (with time/offset) -> convert to America/Los_Angeles calendar date
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}[T\s].+$/.test(raw)) {
    const isoParsed = new Date(raw);
    if (!isNaN(isoParsed.getTime())) {
      const p = getPstDateTimeParts(isoParsed);
      return { year: p.year, month: p.month, day: p.day };
    }
  }

  // 3. YYYY-MM-DD or YYYY/MM/DD (pure calendar date)
  const ymdMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10);
    const day = parseInt(ymdMatch[3], 10);
    if (isValidCalendarDate(year, month, day)) {
      return { year, month, day };
    }
    return null;
  }

  // 4. Month DD, YYYY
  const wordMatch = raw.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/);
  if (wordMatch) {
    const m = MONTH_MAP[wordMatch[1].toLowerCase()];
    const day = parseInt(wordMatch[2], 10);
    const year = parseInt(wordMatch[3], 10);
    if (m && isValidCalendarDate(year, m, day)) {
      return { year, month: m, day };
    }
  }

  // 5. General JS Date parse fallback in PST
  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    const p = getPstDateTimeParts(parsed);
    return {
      year: p.year,
      month: p.month,
      day: p.day,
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
 * Safely constructs a local Date object (midnight) from any date string (MM-DD-YYYY or YYYY-MM-DD).
 */
export function parseDateLocal(value: unknown): Date | null {
  const parts = parseDateParts(value);
  if (!parts) return null;
  return new Date(parts.year, parts.month - 1, parts.day);
}

/**
 * Formats a date or timestamp into MM-DD-YYYY hh:mm AM/PM PST (America/Los_Angeles).
 */
export function formatDateTimeMMDDYYYY(value: unknown, fallback: string = ''): string {
  if (value === null || value === undefined || String(value).trim() === '') return fallback;
  const datePart = formatDateMMDDYYYY(value, '');
  if (!datePart) return fallback || String(value);

  // If input was purely a calendar date without time, return just MM-DD-YYYY
  const raw = String(value).trim();
  if (/^\d{2}[-/]\d{2}[-/]\d{4}$/.test(raw) || /^\d{4}[-/]\d{2}[-/]\d{2}$/.test(raw)) {
    return datePart;
  }

  const d = value instanceof Date ? value : new Date(raw);
  if (isNaN(d.getTime())) return datePart;

  const p = getPstDateTimeParts(d);
  let hours = p.hour;
  const minutes = String(p.minute).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  return `${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}-${p.year} ${String(hours).padStart(2, '0')}:${minutes} ${ampm} ${p.tzAbbr}`;
}

/**
 * Returns today's Pacific Time date formatted as MM-DD-YYYY.
 */
export function getTodayMMDDYYYY(): string {
  const p = getPstDateTimeParts(new Date());
  const mm = String(p.month).padStart(2, '0');
  const dd = String(p.day).padStart(2, '0');
  return `${mm}-${dd}-${p.year}`;
}

/**
 * Returns current Pacific Time date and time formatted as MM-DD-YYYY hh:mm AM/PM PST.
 */
export function getNowDateTimeMMDDYYYY(): string {
  return formatDateTimeMMDDYYYY(new Date());
}

/**
 * Formats a Date object as MM-DD-YYYY in Pacific Time.
 */
export function dateToMMDDYYYY(date: Date): string {
  if (isNaN(date.getTime())) return getTodayMMDDYYYY();
  const p = getPstDateTimeParts(date);
  const mm = String(p.month).padStart(2, '0');
  const dd = String(p.day).padStart(2, '0');
  return `${mm}-${dd}-${p.year}`;
}

/**
 * Formats a Date object as YYYY-MM-DD in Pacific Time (for internal ISO/DB DATE compatibility).
 */
export function dateToComparableKey(date: Date): string {
  if (isNaN(date.getTime())) return '';
  const p = getPstDateTimeParts(date);
  const mm = String(p.month).padStart(2, '0');
  const dd = String(p.day).padStart(2, '0');
  return `${p.year}-${mm}-${dd}`;
}
