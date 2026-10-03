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

// Cihaz/tercih kaydı (2026-10-02): istemciler saat dilimini ve dili işletim
// sisteminden HAM okur — iOS `TimeZone.current.identifier`, RN
// `RNLocalize.getTimeZone()`. Cihaz sabit ofsete ayarlıysa bu `GMT`,
// `GMT+03:00` (Android) ya da `+03:00` döner; dil `en_US`, `zh-Hans-CN`,
// `es-419` gelebilir. Eski regex bunları VE geçerli IANA adlarını
// (`America/Port-au-Prince`, `Etc/GMT-3`, `UTC`) 400'le düşürüyordu → push
// kaydı sessizce kayboluyordu. Düzeltme sunucuda: App Store'daki 1.3 istemcisi
// değiştirilemez. Eski regex'ten geçen her girdi AYNEN geçer; uydurma
// varsayılan yok — okunamayan değer hâlâ 400.
const ESKI_TZ = /^[A-Za-z_]+\/[A-Za-z_]+(?:\/[A-Za-z_]+)?$/;
const OFSET_TZ = /^(?:GMT|UTC)?\s*([+-])(\d{1,2})(?::?(\d{2}))?$/i;
const iki = (n: number) => String(n).padStart(2, '0');

export const normalizeTimezone = (ham: string): string | null => {
  const tz = ham.trim();
  if (ESKI_TZ.test(tz)) return tz;
  const o = OFSET_TZ.exec(tz);
  if (o) {
    const saat = Number(o[2]);
    const dk = Number(o[3] ?? 0);
    if (saat > 14 || dk > 59) return null;
    if (saat === 0 && dk === 0) return 'Etc/UTC';
    // POSIX `Etc/GMT±h` işareti TERS: UTC+3 = Etc/GMT-3. Aralığı -14…+12.
    const etc = `Etc/GMT${o[1] === '+' ? '-' : '+'}${saat}`;
    if (dk === 0 && isValidTimeZone(etc)) return etc;
    const ofset = `${o[1]}${iki(saat)}:${iki(dk)}`;
    return isValidTimeZone(ofset) ? ofset : null;
  }
  return tz.length > 0 && isValidTimeZone(tz) ? tz : null;
};

const ESKI_LOCALE = /^[a-z]{2,3}(-[A-Z]{2})?$/;

export const normalizeLocale = (ham: string): string | null => {
  const l = ham.trim().replace(/_/g, '-');
  if (ESKI_LOCALE.test(l)) return l;
  try {
    const loc = new Intl.Locale(l);
    if (!/^[a-z]{2,3}$/.test(loc.language)) return null;
    return loc.region && /^[A-Z]{2}$/.test(loc.region) ? `${loc.language}-${loc.region}` : loc.language;
  } catch {
    return null;
  }
};

export const timezoneSchema = z.string().transform((ham, ctx) => {
  const tz = normalizeTimezone(ham);
  if (tz === null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Invalid timezone format (use IANA TZ, e.g. Europe/Istanbul, or a UTC offset)',
    });
    return z.NEVER;
  }
  return tz;
});

export const localeSchema = z.string().transform((ham, ctx) => {
  const l = normalizeLocale(ham);
  if (l === null) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Invalid locale format (use BCP-47, e.g. tr-TR, en-US)',
    });
    return z.NEVER;
  }
  return l;
});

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
