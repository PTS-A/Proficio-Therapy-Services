// Business Days and SLA Engine according to FR-031, SLA-001, SLA-002, SLA-003
import {
  dateToComparableKey,
  dateToMMDDYYYY,
  parseDateLocal,
  toComparableDateKey,
} from './dateFormat';

export const US_HOLIDAYS_2026 = [
  '01-01-2026', // New Year's Day
  '01-19-2026', // MLK Day
  '02-16-2026', // Washington's Birthday / Presidents Day
  '05-25-2026', // Memorial Day
  '06-19-2026', // Juneteenth
  '07-04-2026', // Independence Day
  '09-07-2026', // Labor Day
  '10-12-2026', // Columbus Day
  '11-11-2026', // Veterans Day
  '11-26-2026', // Thanksgiving Day
  '12-25-2026', // Christmas Day
];

export function isBusinessDay(date: Date, holidays: string[] = US_HOLIDAYS_2026): boolean {
  const dayOfWeek = date.getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) return false; // Sunday or Saturday

  const dateKey = dateToComparableKey(date);
  if (holidays.some((h) => toComparableDateKey(h) === dateKey)) return false;

  return true;
}

export function addBusinessDays(startDateStr: string, days: number, holidays: string[] = US_HOLIDAYS_2026): string {
  const date = parseDateLocal(startDateStr) || new Date();
  let added = 0;

  while (added < days) {
    date.setDate(date.getDate() + 1);
    if (isBusinessDay(date, holidays)) {
      added++;
    }
  }

  return dateToMMDDYYYY(date);
}

export function calculateBusinessDays(startDateStr: string, endDateStr: string, holidays: string[] = US_HOLIDAYS_2026): number {
  const start = parseDateLocal(startDateStr);
  const end = parseDateLocal(endDateStr);

  if (!start || !end || isNaN(start.getTime()) || isNaN(end.getTime())) return 0;
  if (start > end) return 0;

  let businessDays = 0;
  const current = new Date(start);

  while (current <= end) {
    if (isBusinessDay(current, holidays)) {
      businessDays++;
    }
    current.setDate(current.getDate() + 1);
  }

  return businessDays;
}

export function calculateDaysBetween(startDateStr: string, endDateStr: string): number {
  const start = parseDateLocal(startDateStr);
  const end = parseDateLocal(endDateStr);
  if (!start || !end || isNaN(start.getTime()) || isNaN(end.getTime())) return 0;
  const diffTime = end.getTime() - start.getTime();
  return Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
}

export function getAgingBucket(days: number): '0-30' | '31-60' | '61-90' | '91-120' | '120+' {
  if (days <= 30) return '0-30';
  if (days <= 60) return '31-60';
  if (days <= 90) return '61-90';
  if (days <= 120) return '91-120';
  return '120+';
}

export function isFollowUpOverdue(nextFollowUpDate?: string): boolean {
  if (!nextFollowUpDate) return false;
  const targetKey = toComparableDateKey(nextFollowUpDate);
  if (!targetKey) return false;
  const todayKey = dateToComparableKey(new Date());
  return targetKey < todayKey;
}

export function daysOverdue(nextFollowUpDate?: string): number {
  if (!nextFollowUpDate) return 0;
  const targetKey = toComparableDateKey(nextFollowUpDate);
  if (!targetKey) return 0;
  const todayKey = dateToComparableKey(new Date());
  if (targetKey >= todayKey) return 0;
  return calculateDaysBetween(targetKey, todayKey);
}
