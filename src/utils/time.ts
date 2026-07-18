import { LeaderboardPeriodType } from '@prisma/client';
import z from 'zod';

export function nowPlusMinutes(m: number) {
  const d = new Date();
  d.setMinutes(d.getMinutes() + m);
  return d;
}

export function getStartsOfAllTime() {
  return new Date('1970-01-01T00:00:00Z');
}

export const DAY_MS = 24 * 60 * 60 * 1000;
export const toUtcMidnight = (d: unknown): Date => {
  const date = typeof d === 'string' || d instanceof Date ? new Date(d) : new Date(NaN);
  if (isNaN(date.getTime())) return date;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0),
  );
};

export const todayUtc00 = (): Date => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
};

export const tomorrowUtc00 = (): Date => new Date(todayUtc00().getTime() + DAY_MS);

export const timezoneSchema = z
  .string()
  .regex(
    /^[A-Za-z_]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?$/,
    'Invalid timezone format (use IANA TZ, e.g. Europe/Istanbul)',
  );

export const localeSchema = z
  .string()
  .regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, 'Invalid locale format (use BCP-47, e.g. tr-TR, en-US)');

export const isValidTimeZone = (tz: string | undefined): boolean => {
  if (!tz) return true;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch (e) {
    return false;
  }
};

export function resolveCurrentPeriod(periodTypeParam?: string): {
  periodType: LeaderboardPeriodType;
  periodStart: Date;
} {
  const today = todayUtc00();
  const periodType = normalizePeriodType(periodTypeParam);

  switch (periodType) {
    case 'DAILY':
      return {
        periodType: 'DAILY',
        periodStart: today,
      };

    case 'WEEKLY':
      return {
        periodType: 'WEEKLY',
        periodStart: getUtcWeekStart(today),
      };

    case 'MONTHLY':
      return {
        periodType: 'MONTHLY',
        periodStart: getUtcMonthStart(today),
      };

    case 'ALL_TIME':
    default:
      return {
        periodType: 'ALL_TIME',
        periodStart: getStartsOfAllTime(),
      };
  }
}

function normalizePeriodType(periodTypeParam?: string): LeaderboardPeriodType {
  const upper = (periodTypeParam || '').toUpperCase();
  if (upper === 'DAILY') return 'DAILY';
  if (upper === 'WEEKLY') return 'WEEKLY';
  if (upper === 'MONTHLY') return 'MONTHLY';
  return 'ALL_TIME';
}

function getUtcWeekStart(d: Date): Date {
  const day = d.getUTCDay();
  const diffToMonday = (day + 6) % 7;
  const monday = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - diffToMonday, 0, 0, 0, 0),
  );
  return monday;
}

function getUtcMonthStart(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1, 0, 0, 0, 0));
}

export function getPeriodStartsForDate(date: Date): {
  periodType: LeaderboardPeriodType;
  periodStart: Date;
}[] {
  // 1) Günün UTC 00:00'ına çek
  const dayUtc = toUtcMidnight(date);

  // 2) Haftanın Pazartesi UTC 00:00'ı
  const weekStart = getUtcWeekStart(dayUtc);

  // 3) Ayın 1'i UTC 00:00
  const monthStart = getUtcMonthStart(dayUtc);

  // 4) All-time sabit
  const allTimeStart = getStartsOfAllTime();

  return [
    { periodType: 'DAILY', periodStart: dayUtc },
    { periodType: 'WEEKLY', periodStart: weekStart },
    { periodType: 'MONTHLY', periodStart: monthStart },
    { periodType: 'ALL_TIME', periodStart: allTimeStart },
  ];
}

export function resolvePeriodDates(
  periodTypeParam: string,
  date: Date,
): {
  periodType: LeaderboardPeriodType;
  periodStart: Date;
} {
  const utcDate = toUtcMidnight(date);
  const periodType = normalizePeriodType(periodTypeParam);

  switch (periodType) {
    case 'DAILY':
      return {
        periodType: 'DAILY',
        periodStart: utcDate,
      };

    case 'WEEKLY':
      return {
        periodType: 'WEEKLY',
        periodStart: getUtcWeekStart(utcDate),
      };

    case 'MONTHLY':
      return {
        periodType: 'MONTHLY',
        periodStart: getUtcMonthStart(utcDate),
      };

    case 'ALL_TIME':
    default:
      return {
        periodType: 'ALL_TIME',
        periodStart: getStartsOfAllTime(),
      };
  }
}
