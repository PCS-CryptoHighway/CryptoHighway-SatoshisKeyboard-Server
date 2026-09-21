/**
 * usMarket — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/usMarket.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

// The US stock exchange session, in New York time: weekdays 9:30 to 16:00.
// Daylight saving comes from the time zone database, so the Turkey-time window shifts by an hour on its own.
// Exchange holidays are not modeled in the prototype.

const OPEN_MIN = 9 * 60 + 30
const CLOSE_MIN = 16 * 60
const HALF_HOUR = 30 * 60_000
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const newYork = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export function newYorkClock(ms: number): { weekday: number; minutes: number } {
  const parts = newYork.formatToParts(new Date(ms))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return { weekday: DAYS.indexOf(get('weekday')), minutes: Number(get('hour')) * 60 + Number(get('minute')) }
}

export function usMarketOpen(ms: number): boolean {
  const { weekday, minutes } = newYorkClock(ms)
  return weekday >= 1 && weekday <= 5 && minutes >= OPEN_MIN && minutes < CLOSE_MIN
}

// The next opening or closing. New York is a whole number of hours from UTC and both bells ring on a
// half hour, so stepping half hours from the next :00 or :30 lands on the exact moment.
export function nextUsMarketChange(ms: number): { opens: boolean; at: number } {
  const open = usMarketOpen(ms)
  let t = Math.floor(ms / HALF_HOUR) * HALF_HOUR + HALF_HOUR
  for (let i = 0; i < 48 * 5; i++, t += HALF_HOUR) {
    if (usMarketOpen(t) !== open) return { opens: !open, at: t }
  }
  return { opens: !open, at: ms }
}
