/**
 * manip-defter — GERÇEK limit emir defteri (M3-C, 2026-09-28).
 *
 * Prototipin 12 kademeli sentetik defterinin (`bookAt`/`walkBook`, kaynak izi
 * `EKT800A0`) yerine: defter yalnız gerçek oyuncuların bekleyen limit
 * emirlerinden kurulur. Derinlik yoksa defter BOŞTUR ve boş görünür — kademe
 * uydurulmaz (plan §0.3 "boş piyasada dürüst boş hâl"; `M3-MIMARI-NOTU.md`
 * §5.4). Eşleşme fiyat-zaman önceliğiyle, MAKER fiyatından; taker'ın limitini
 * aşan hiçbir dolum yok. Ücret yok (ⓘ manip.book: makas ve kendi etkin
 * maliyettir); eğri işlemlerinin %1'i `bonding-curve.rules`ta kalır.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, saat dışarıdan.
 */

import { P1X_PER_DOLAR } from '../sk-cekirdek/para.rules'

export type EmirYonu = 'BUY' | 'SELL'

/** Bekleyen (OPEN) bir gerçek emir; `filled` şimdiye dek dolan adet. */
export type AcikEmir = {
  id: string
  userId: string
  side: EmirYonu
  price: number
  size: number
  filled: number
  /** ms; aynı fiyatta önce gelen önce dolar. */
  createdAt: number
}

export type DefterKademesi = { price: number; size: number; orders: number }
export type Defter = { bids: DefterKademesi[]; asks: DefterKademesi[] }

/** Görünen kademe sayısı (ⓘ manip.book: 8 gösterilir). */
export const DEFTER_KADEME = 8

export function kalanAdet(e: Pick<AcikEmir, 'size' | 'filled'>): number {
  return Math.max(0, e.size - e.filled)
}

/**
 * Bekleyen emirleri fiyat kademelerine toplar: bids yüksekten alçağa, asks
 * alçaktan yükseğe. Emir yoksa iki taraf da `[]` — boş defter dürüst boş.
 */
export function defterOlustur(emirler: readonly AcikEmir[], kademe = DEFTER_KADEME): Defter {
  const topla = (side: EmirYonu, sirala: (a: number, b: number) => number): DefterKademesi[] => {
    const m = new Map<number, DefterKademesi>()
    for (const e of emirler) {
      if (e.side !== side) continue
      const k = kalanAdet(e)
      if (k <= 0) continue
      const lv = m.get(e.price) ?? { price: e.price, size: 0, orders: 0 }
      lv.size += k
      lv.orders += 1
      m.set(e.price, lv)
    }
    return [...m.values()].sort((a, b) => sirala(a.price, b.price)).slice(0, kademe)
  }
  return { bids: topla('BUY', (a, b) => b - a), asks: topla('SELL', (a, b) => a - b) }
}

export function enIyiFiyatlar(d: Defter): { bid: number | null; ask: number | null; spread: number | null } {
  const bid = d.bids[0]?.price ?? null
  const ask = d.asks[0]?.price ?? null
  return { bid, ask, spread: bid != null && ask != null ? ask - bid : null }
}

export type Eslesme = { makerId: string; makerUserId: string; price: number; qty: number }

/**
 * Taker emri karşı tarafla eşleşir: BUY taker `price <= limit` olan asks'ı
 * ucuzdan pahalıya, SELL taker `price >= limit` olan bids'ı pahalıdan ucuza
 * yer; aynı fiyatta önce gelen önce. Dolum MAKER fiyatından. Kendi emriyle
 * eşleşmez (self-trade fiyat boyamaz). Kalan adet deftere yatar.
 */
export function eslestir(
  taker: { userId: string; side: EmirYonu; price: number; size: number },
  bekleyen: readonly AcikEmir[],
): { fills: Eslesme[]; kalan: number } {
  const karsi = taker.side === 'BUY' ? 'SELL' : 'BUY'
  const uygun = bekleyen
    .filter((e) => e.side === karsi && e.userId !== taker.userId && kalanAdet(e) > 0)
    .filter((e) => (taker.side === 'BUY' ? e.price <= taker.price : e.price >= taker.price))
    .sort((a, b) => (taker.side === 'BUY' ? a.price - b.price : b.price - a.price) || a.createdAt - b.createdAt)
  const fills: Eslesme[] = []
  let kalan = taker.size
  for (const e of uygun) {
    if (kalan <= 1e-12) break
    const qty = Math.min(kalan, kalanAdet(e))
    fills.push({ makerId: e.id, makerUserId: e.userId, price: e.price, qty })
    kalan -= qty
  }
  return { fills, kalan: Math.max(0, kalan) }
}

/** BUY emrinin rezerve ettiği sanal $ (P1X): `price × size`, yukarı yuvarlanır — asla eksik teminat. */
export function rezervP1x(price: number, size: number): number {
  // Float noise (0.333 × 100 × 100 = 3330.0000000000005) is not a missing P1X: settle to 6 decimals, then round up.
  return Math.ceil(Math.round(price * size * P1X_PER_DOLAR * 1e6) / 1e6)
}

/** Bir dolumun sanal $ karşılığı (P1X), en yakına yuvarlanır. */
export function dolumP1x(price: number, qty: number): number {
  return Math.round(price * qty * P1X_PER_DOLAR)
}

export type Etki = { sizeUsd: number; at: number }

/** Balina = pencere içindeki EN BÜYÜK gerçek işlemler (eşik uydurulmaz; sıralanır). Yoksa `[]`. */
export function balinalar<T extends Etki>(etkiler: readonly T[], now: number, windowMs: number, top = 5): T[] {
  return etkiler
    .filter((e) => e.at <= now && e.at > now - windowMs)
    .sort((a, b) => b.sizeUsd - a.sizeUsd || b.at - a.at)
    .slice(0, top)
}
