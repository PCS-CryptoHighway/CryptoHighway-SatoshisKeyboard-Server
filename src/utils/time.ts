import z from 'zod';

export function nowPlusMinutes(m: number) {
  const d = new Date();
  d.setMinutes(d.getMinutes() + m);
  return d;
}

export function getStartsOfDay(date: Date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getStartsOfWeek(date: Date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getStartsOfMonth(date: Date) {
  const d = new Date(date);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function getStartsOfAllTime() {
  return new Date('1970-01-01T00:00:00Z');
}

const DAY_MS = 24 * 60 * 60 * 1000;
// Verilen tarihi (string|Date) UTC 00:00'a çeker
export const toUtcMidnight = (d: unknown): Date => {
  const date = typeof d === 'string' || d instanceof Date ? new Date(d) : new Date(NaN);
  if (isNaN(date.getTime())) return date;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0),
  );
};

// Bugünün UTC 00:00'ı
export const todayUtc00 = (): Date => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
};

// Yarın UTC 00:00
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
  if (!tz) return true; // Alan opsiyonel olduğu için 'undefined' geçerlidir.
  try {
    // Intl API'ını kullanarak TZ'nin geçerli olup olmadığını kontrol et
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch (e) {
    return false;
  }
};
