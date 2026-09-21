/**
 * competition — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/competition.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

// Competition windows. A day's boards run from the last cutoff to the next 00:00 UTC.

export const DAY_MS = 86_400_000

export function utcMidnight(ms: number): number {
  const d = new Date(ms)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

export function nextCutoffAt(windowStart: number): number {
  return utcMidnight(windowStart) + DAY_MS
}

// Weekly boards close on Monday 00:00 UTC, monthly boards on the 1st.
export function closesWeek(cutoffAt: number): boolean {
  return cutoffAt === utcMidnight(cutoffAt) && new Date(cutoffAt).getUTCDay() === 1
}

export function closesMonth(cutoffAt: number): boolean {
  return cutoffAt === utcMidnight(cutoffAt) && new Date(cutoffAt).getUTCDate() === 1
}

export function weekKey(ms: number): string {
  const day = utcMidnight(ms)
  const weekday = (new Date(day).getUTCDay() + 6) % 7
  return new Date(day - weekday * DAY_MS).toISOString().slice(0, 10)
}

export function monthKey(ms: number): string {
  return new Date(ms).toISOString().slice(0, 7)
}
