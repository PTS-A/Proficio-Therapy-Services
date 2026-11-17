/**
 * Centralized Server-Side Pacific Time (America/Los_Angeles) Date & Timestamp Utilities
 * Guarantees that all crons, queues, deadlines, expiration math, logs, and exports
 * operate strictly on PST/PDT regardless of host/container timezone.
 */

export const SYSTEM_TIMEZONE = 'America/Los_Angeles';

export interface PstDateTimeParts {
  year: number;
  month: number; // 1-12
  day: number;   // 1-31
  hour: number;  // 0-23
  minute: number;
  second: number;
  tzAbbr: string; // PST or PDT
}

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

export function getPstNowParts(date: Date = new Date()): PstDateTimeParts {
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

export function parseCalendarDate(value: unknown): { year: number; month: number; day: number } | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return null;
    const p = getPstNowParts(value);
    return { year: p.year, month: p.month, day: p.day };
  }

  const raw = String(value).trim();
  if (!raw || raw === '—' || raw === '-' || raw === 'N/A' || raw === 'TBD') return null;

  // 1. MM-DD-YYYY or M/D/YYYY
  const mdyMatch = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:\b.*)?$/);
  if (mdyMatch) {
    const month = parseInt(mdyMatch[1], 10);
    const day = parseInt(mdyMatch[2], 10);
    const year = parseInt(mdyMatch[3], 10);
    if (isValidCalendarDate(year, month, day)) {
      return { year, month, day };
    }
    if (month > 12 && day <= 12 && isValidCalendarDate(year, day, month)) {
      return { year, month: day, day: month };
    }
    return null;
  }

  // 2. YYYY-MM-DD (pure date without time or with T)
  const pureYmd = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (pureYmd) {
    const year = parseInt(pureYmd[1], 10);
    const month = parseInt(pureYmd[2], 10);
    const day = parseInt(pureYmd[3], 10);
    if (isValidCalendarDate(year, month, day)) {
      return { year, month, day };
    }
    return null;
  }

  // 3. Full ISO timestamp -> convert to PST calendar day
  if (/^\d{4}-\d{2}-\d{2}[T\s]/.test(raw)) {
    const d = new Date(raw);
    if (!isNaN(d.getTime())) {
      const p = getPstNowParts(d);
      return { year: p.year, month: p.month, day: p.day };
    }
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

  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    const p = getPstNowParts(parsed);
    return { year: p.year, month: p.month, day: p.day };
  }

  return null;
}

export function getPstTodayKey(date: Date = new Date()): string {
  const p = getPstNowParts(date);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

export function getPstTodayMMDDYYYY(date: Date = new Date()): string {
  const p = getPstNowParts(date);
  return `${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}-${p.year}`;
}

export function addDaysPstMMDDYYYY(dateStr: string, days: number): string {
  const cal = parseCalendarDate(dateStr) || getPstNowParts();
  const utc = Date.UTC(cal.year, cal.month - 1, cal.day + days);
  const d = new Date(utc);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${mm}-${dd}-${yyyy}`;
}

export function toPstComparableDateKey(value: unknown): string {
  const cal = parseCalendarDate(value);
  if (!cal) return '';
  return `${cal.year}-${String(cal.month).padStart(2, '0')}-${String(cal.day).padStart(2, '0')}`;
}

export function formatPstMMDDYYYY(value: unknown, fallback = ''): string {
  const cal = parseCalendarDate(value);
  if (!cal) return fallback;
  return `${String(cal.month).padStart(2, '0')}-${String(cal.day).padStart(2, '0')}-${cal.year}`;
}

/**
 * Returns whole calendar day difference: targetDate - today(PST)
 */
export function diffCalendarDaysFromPstToday(targetValue: unknown): number | null {
  const target = parseCalendarDate(targetValue);
  if (!target) return null;
  const nowPst = getPstNowParts();
  const todayUtc = Date.UTC(nowPst.year, nowPst.month - 1, nowPst.day);
  const targetUtc = Date.UTC(target.year, target.month - 1, target.day);
  return Math.round((targetUtc - todayUtc) / 86400000);
}

/**
 * Formats a Date as MM-DD-YYYY hh:mm AM/PM PST (or PDT)
 */
export function formatPstTimestamp(date: Date = new Date()): string {
  const p = getPstNowParts(date);
  const mm = String(p.month).padStart(2, '0');
  const dd = String(p.day).padStart(2, '0');
  const ampm = p.hour >= 12 ? 'PM' : 'AM';
  let h12 = p.hour % 12;
  if (h12 === 0) h12 = 12;
  const min = String(p.minute).padStart(2, '0');
  return `${mm}-${dd}-${p.year} ${String(h12).padStart(2, '0')}:${min} ${ampm} ${p.tzAbbr}`;
}

export function formatPstMonthYear(date: Date = new Date()): string {
  return date.toLocaleString('en-US', {
    timeZone: SYSTEM_TIMEZONE,
    month: 'long',
    year: 'numeric',
  });
}

export function getPstNowTimeHHMM(date: Date = new Date()): string {
  const p = getPstNowParts(date);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

export function normalizeHHMM(timeStr?: string): string {
  if (!timeStr) return '09:00';
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return '09:00';
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  const mer = match[3]?.toUpperCase();
  if (mer === 'PM' && h < 12) h += 12;
  if (mer === 'AM' && h === 12) h = 0;
  h = Math.max(0, Math.min(23, h));
  const min = Math.max(0, Math.min(59, m));
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/**
 * Converts a calendar date (MM-DD-YYYY or YYYY-MM-DD) and wall-clock time (HH:mm)
 * interpreted in America/Los_Angeles (PST/PDT) into an ISO-8601 UTC string.
 * Runs two fixed-point iterations to resolve PST (-08:00) vs PDT (-07:00) DST boundaries.
 */
export function pstDateTimeToUtcIso(dateStr: string, timeHHMM?: string): string | null {
  const cal = parseCalendarDate(dateStr);
  if (!cal) return null;
  const norm = normalizeHHMM(timeHHMM);
  const [hourStr, minStr] = norm.split(':');
  const hour = parseInt(hourStr || '9', 10);
  const minute = parseInt(minStr || '0', 10);

  const targetWallUtcMs = Date.UTC(cal.year, cal.month - 1, cal.day, hour, minute, 0);
  let guessMs = targetWallUtcMs + 8 * 3600 * 1000;

  for (let i = 0; i < 2; i++) {
    const p = getPstNowParts(new Date(guessMs));
    const actualWallUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, 0);
    const diffMs = targetWallUtcMs - actualWallUtcMs;
    if (diffMs === 0) break;
    guessMs += diffMs;
  }

  return new Date(guessMs).toISOString();
}

export function isPstDateTimeDueNowOrPast(
  dateStr: string,
  timeHHMM?: string,
  graceSeconds = 60
): boolean {
  const utcIso = pstDateTimeToUtcIso(dateStr, timeHHMM);
  if (!utcIso) return true;
  const targetMs = Date.parse(utcIso);
  if (!Number.isFinite(targetMs)) return true;
  return targetMs <= Date.now() + graceSeconds * 1000;
}

