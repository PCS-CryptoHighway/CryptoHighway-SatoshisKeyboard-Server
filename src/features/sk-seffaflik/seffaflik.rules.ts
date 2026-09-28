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
 * ═══ TUTAR: MİKRO-P1X (`bigint`) ══════════════════════════════════════════
 * Defter P1X'i 6 ondalıklı tutar (`Decimal(36,6)`). Burada her tutar
 * 10⁶ ile çarpılmış TAMSAYIDIR (`bigint`): toplama kayıpsız, "toplam =
 * mutasyon toplamı" eşitliği yuvarlamayla bozulamaz. Dize ↔ mikro dönüşümü
 * `mikro` / `mikrodanDize`.
 *
 * ⚠ SAF: veritabanı, HTTP ve saat yok; paket ithali yok (`sk_saf_kural_guard`).
 */

export const SEFFAFLIK_ONEKI = 'sk-'
export const SEFFAFLIK_GUN_SAYISI = 30
export const GUN_MS = 24 * 60 * 60_000
export const SEFFAFLIK_IMZA_SURUMU = 'sk-treasury-v1-ed25519'

const OLCEK = 1_000_000n

/** "123.4567" / "-5" / "0.000001" → mikro birim. 6 ondalıktan fazlası hata (defter 6 tutar). */
export function mikro(dize: string): bigint {
  const m = /^(-)?(\d+)(?:\.(\d{1,6}))?$/.exec(dize.trim())
  if (!m) throw new RangeError(`invalid decimal amount: ${dize}`)
  const b = BigInt(m[2]) * OLCEK + BigInt((m[3] ?? '').padEnd(6, '0') || '0')
  return m[1] ? -b : b
}

/** Mikro birim → 6 ondalıklı dize ("-12.500000"). */
export function mikrodanDize(b: bigint): string {
  const n = b < 0n ? -b : b
  return `${b < 0n ? '-' : ''}${n / OLCEK}.${(n % OLCEK).toString().padStart(6, '0')}`
}

/** Tür başına günlük iz: satır sayısı + toplamlar (P1X ve H2O 6 ondalıklı dize). */
export type TurIzi = { rows: number; p1x: string; gold: number; h2o: string }
export type TurHaritasi = Record<string, TurIzi>

/** Sütun ↔ mutasyon türü. İşaret: harcama satırı negatif yazılır, sütun pozitif tutar. */
export const SATIRLAR = {
  mintedP1x: { kinds: ['SK_STARTER_PACK'], isaret: 1n },
  arcadeStakedP1x: { kinds: ['SK_ARCADE_STAKE'], isaret: -1n },
  arcadePaidP1x: { kinds: ['SK_ARCADE_PAYOUT'], isaret: 1n },
  arcadeRefundedP1x: { kinds: ['SK_ARCADE_REFUND'], isaret: 1n },
  positionMarginP1x: { kinds: ['SK_POSITION_OPEN'], isaret: -1n },
  positionPaidP1x: { kinds: ['SK_POSITION_CLOSE'], isaret: 1n },
  eventStakedP1x: { kinds: ['SK_EVENT_BUY'], isaret: -1n },
  eventPaidP1x: { kinds: ['SK_EVENT_PAYOUT'], isaret: 1n },
  launchFeesP1x: { kinds: ['SK_LAUNCH_FEE'], isaret: -1n },
} as const

export type SatirAdi = keyof typeof SATIRLAR
export const SATIR_ADLARI = Object.keys(SATIRLAR) as SatirAdi[]

/** KEYS yalnız kesimde basılır (h.42) — S3-A'nın türü. */
export const KEYS_BASIM_TURU = 'SK_CUTOFF_REWARD'

/** Bir günün toplamı; P1X ve H2O alanları MİKRO birimdir. */
export type GunToplami = {
  day: Date
  rows: number
  netP1x: bigint
  burnedP1x: bigint
  keysMintedUnits: bigint | null
  h2oPaid: bigint
  goldPaid: number
  byKind: TurHaritasi
} & Record<SatirAdi, bigint>

export function gunBasi(ms: number): Date {
  return new Date(Math.floor(ms / GUN_MS) * GUN_MS)
}

export const gunAdi = (d: Date) => d.toISOString().slice(0, 10)

/** Tür haritasından günün sütunları (saf; servisin topladığı satırlardan). */
export function gunuKur(day: Date, byKind: TurHaritasi, burnedP1x: bigint, keysMintedUnits: bigint | null): GunToplami {
  let rows = 0
  let net = 0n
  let gold = 0
  let h2o = 0n
  for (const iz of Object.values(byKind)) {
    rows += iz.rows
    net += mikro(iz.p1x)
    gold += iz.gold
    h2o += mikro(iz.h2o)
  }
  const satirlar = {} as Record<SatirAdi, bigint>
  for (const ad of SATIR_ADLARI) {
    let t = 0n
    for (const k of SATIRLAR[ad].kinds) if (byKind[k]) t += mikro(byKind[k].p1x)
    satirlar[ad] = t * SATIRLAR[ad].isaret
  }
  return { day, rows, netP1x: net, burnedP1x, keysMintedUnits, h2oPaid: h2o, goldPaid: gold, byKind, ...satirlar }
}

/**
 * "Havuzun %x'i ödendi" (arcade): uzlaşan girişlere ödenen + iade ÷ yatırılan,
 * iki ondalık. Yatırılan 0 ise null (0/0 uydurulmaz). Kazanan tarafı kimse
 * seçmediyse stake kimseye ödenmez (M3 §9 D1) — yüzde 100'ün altına düşer.
 */
export function havuzOdemeYuzdesi(staked: bigint, paid: bigint, refunded: bigint): number | null {
  if (staked <= 0n) return null
  const onbinde = ((paid + refunded) * 10_000n * 2n + staked) / (staked * 2n) // yarım yukarı
  return Number(onbinde) / 100
}

/** Mikro-P1X → istemci doları. 1 P1X = 1 cent: cent = mikro ÷ 10⁶ (yarım yukarı), $ = cent ÷ 100. */
export function dolar(m: bigint): number {
  const cent = m >= 0n ? (m + OLCEK / 2n) / OLCEK : -((-m + OLCEK / 2n) / OLCEK)
  return Number(cent) / 100
}

/** İmzalanan kanon: sabit sıra, tutarlar 6 ondalıklı dize, tür haritası sıralı. */
export function gunKanonu(g: GunToplami): string {
  const turler = Object.keys(g.byKind)
    .sort()
    .map((k) => [k, g.byKind[k].rows, g.byKind[k].p1x, g.byKind[k].gold, g.byKind[k].h2o])
  return (
    'sk-treasury/v1|' +
    JSON.stringify([
      gunAdi(g.day),
      g.rows,
      mikrodanDize(g.netP1x),
      ...SATIR_ADLARI.map((a) => mikrodanDize(g[a])),
      mikrodanDize(g.burnedP1x),
      g.keysMintedUnits === null ? null : g.keysMintedUnits.toString(),
      mikrodanDize(g.h2oPaid),
      g.goldPaid,
      turler,
    ])
  )
}
