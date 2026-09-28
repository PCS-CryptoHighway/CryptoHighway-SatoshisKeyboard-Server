/**
 * SK ŞEFFAFLIK — saf kurallar (M3 · S4-D, 2026-09-28; M3-MIMARI-NOTU §5.7 · §9 D9)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Şeffaflık = OYUN İÇİ DEFTERİN günlük toplamı. Her sayı `EconomyMutation`
 * satırlarından gelir ve izini (tür + satır sayısı) taşır: "makbuz ve sayı
 * kanıttır" (§9 D9 — SM POWER UP #882 L78 · AI Proof Stack L21–25 · SM
 * Pricing L75 "hesabı göster"). Buyback / USDC rezerv / mint adresleri
 * **Faz 3**'tür: burada hesaplanmaz, ekranda çizilmez; ⓘ "Design, not in
 * the game yet:" der.
 *
 * Kapsam: `idempotencyKey` öneki `sk-` (her SK modülü `sk-<modül>-<eylem>:<id>`
 * yazar; CH'nin eski mutasyonları bu öneki taşımaz). Gün UTC.
 *
 * ⚠ SAF: `prisma`/`express`/saat yok. Tutarlar `Prisma.Decimal` (P1X 6 ondalık,
 *   kayıpsız) — "toplam = mutasyon toplamı" eşitliği yuvarlamayla bozulmasın.
 */
import { Prisma } from '@prisma/client'

export const SEFFAFLIK_ONEKI = 'sk-'
export const SEFFAFLIK_GUN_SAYISI = 30
export const GUN_MS = 24 * 60 * 60_000
export const SEFFAFLIK_IMZA_SURUMU = 'sk-treasury-v1-ed25519'

/** Tür başına günlük iz: satır sayısı + toplamlar (P1X ve H2O ondalık dize). */
export type TurIzi = { rows: number; p1x: string; gold: number; h2o: string }
export type TurHaritasi = Record<string, TurIzi>

/** Sütun ↔ mutasyon türü. İşaret: harcama satırı negatif yazılır, sütun pozitif tutar. */
export const SATIRLAR = {
  mintedP1x: { kinds: ['SK_STARTER_PACK'], isaret: 1 },
  arcadeStakedP1x: { kinds: ['SK_ARCADE_STAKE'], isaret: -1 },
  arcadePaidP1x: { kinds: ['SK_ARCADE_PAYOUT'], isaret: 1 },
  arcadeRefundedP1x: { kinds: ['SK_ARCADE_REFUND'], isaret: 1 },
  positionMarginP1x: { kinds: ['SK_POSITION_OPEN'], isaret: -1 },
  positionPaidP1x: { kinds: ['SK_POSITION_CLOSE'], isaret: 1 },
  eventStakedP1x: { kinds: ['SK_EVENT_BUY'], isaret: -1 },
  eventPaidP1x: { kinds: ['SK_EVENT_PAYOUT'], isaret: 1 },
  launchFeesP1x: { kinds: ['SK_LAUNCH_FEE'], isaret: -1 },
} as const

export type SatirAdi = keyof typeof SATIRLAR

/** KEYS yalnız kesimde basılır (h.42) — S3-A'nın türü. */
export const KEYS_BASIM_TURU = 'SK_CUTOFF_REWARD'

export type GunToplami = {
  day: Date
  rows: number
  netP1x: Prisma.Decimal
  burnedP1x: Prisma.Decimal
  keysMintedUnits: bigint | null
  h2oPaid: Prisma.Decimal
  goldPaid: number
  byKind: TurHaritasi
} & Record<SatirAdi, Prisma.Decimal>

const D = (x: Prisma.Decimal.Value) => new Prisma.Decimal(x)

export function gunBasi(ms: number): Date {
  return new Date(Math.floor(ms / GUN_MS) * GUN_MS)
}

export const gunAdi = (d: Date) => d.toISOString().slice(0, 10)

/** Tür haritasından günün sütunları (saf; servisin topladığı satırlardan). */
export function gunuKur(
  day: Date,
  byKind: TurHaritasi,
  burnedP1x: Prisma.Decimal.Value,
  keysMintedUnits: bigint | null,
): GunToplami {
  let rows = 0
  let net = D(0)
  let gold = 0
  let h2o = D(0)
  for (const iz of Object.values(byKind)) {
    rows += iz.rows
    net = net.plus(iz.p1x)
    gold += iz.gold
    h2o = h2o.plus(iz.h2o)
  }
  const satirlar = {} as Record<SatirAdi, Prisma.Decimal>
  for (const [ad, { kinds, isaret }] of Object.entries(SATIRLAR) as [SatirAdi, (typeof SATIRLAR)[SatirAdi]][]) {
    let t = D(0)
    for (const k of kinds) if (byKind[k]) t = t.plus(byKind[k].p1x)
    satirlar[ad] = t.times(isaret)
  }
  return { day, rows, netP1x: net, burnedP1x: D(burnedP1x), keysMintedUnits, h2oPaid: h2o, goldPaid: gold, byKind, ...satirlar }
}

/**
 * "Havuzun %x'i ödendi" (arcade): uzlaşan girişlere ödenen + iade ÷ yatırılan.
 * Yatırılan 0 ise null (0/0 uydurulmaz). Kazanan tarafı kimse seçmediyse
 * stake kimseye ödenmez (M3 §9 D1) — yüzde 100'ün altına düşer ve görünür.
 */
export function havuzOdemeYuzdesi(staked: Prisma.Decimal.Value, paid: Prisma.Decimal.Value, refunded: Prisma.Decimal.Value): number | null {
  const s = D(staked)
  if (s.lte(0)) return null
  return D(paid).plus(refunded).div(s).times(100).toDecimalPlaces(2).toNumber()
}

/** P1X → istemci doları (100 P1X = 1 $, cent'e yuvarlı). */
export const dolar = (p1x: Prisma.Decimal.Value) => D(p1x).div(100).toDecimalPlaces(2).toNumber()

/** İmzalanan kanon: sabit sıra, ondalıklar dize, tür haritası sıralı. */
export function gunKanonu(g: GunToplami): string {
  const turler = Object.keys(g.byKind)
    .sort()
    .map((k) => [k, g.byKind[k].rows, g.byKind[k].p1x, g.byKind[k].gold, g.byKind[k].h2o])
  return (
    'sk-treasury/v1|' +
    JSON.stringify([
      gunAdi(g.day),
      g.rows,
      g.netP1x.toFixed(6),
      ...(Object.keys(SATIRLAR) as SatirAdi[]).map((a) => g[a].toFixed(6)),
      g.burnedP1x.toFixed(6),
      g.keysMintedUnits === null ? null : g.keysMintedUnits.toString(),
      g.h2oPaid.toFixed(6),
      g.goldPaid,
      turler,
    ])
  )
}
