/**
 * bonding-curve — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/bonding-curve.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

// A virtual token launch on Jupiter Studio's bonding-curve rules: buys push the price up the curve,
// the token graduates to a pool at a set size, and the creator earns half of the trading fees before and after.
// Numbers are demo values. The curve and the pool meet at the same price, so graduation doesn't jump.

export const CURVE = {
  supply: 1_000_000_000,
  // Without vesting, 75% of the supply sells on the curve and 25% seeds the pool at graduation.
  curveTokens: 750_000_000,
  poolTokens: 250_000_000,
  virtualQuote: 30_000,
  virtualTokens: 1_125_000_000,
  // Dollars raised on the curve when it graduates.
  graduationQuote: 60_000,
  feeBps: 100,
  creatorShare: 0.5,
  // Optional anti-sniper fee: starts high and falls to the normal fee within the first minute.
  sniperStartBps: 5_000,
  sniperWindowMs: 60_000,
  // Studio lets a creator lock 0 to 80% of the supply.
  maxVestPct: 80,
} as const

export type Curve = {
  quote: number
  tokens: number
  raised: number
  sold: number
  graduated: boolean
  creatorFees: number
  volume: number
  // Share of the supply the curve and the pool trade: 1 minus the creator's vested part.
  scale: number
}

export function newCurve(vestPct = 0): Curve {
  const scale = 1 - Math.min(CURVE.maxVestPct, Math.max(0, vestPct)) / 100
  return { quote: CURVE.virtualQuote, tokens: CURVE.virtualTokens * scale, raised: 0, sold: 0, graduated: false, creatorFees: 0, volume: 0, scale }
}

export function curvePrice(c: Curve): number {
  return c.quote / c.tokens
}

// Price × the whole supply, vested tokens included.
export function marketCap(c: Curve): number {
  return curvePrice(c) * CURVE.supply
}

export function graduationProgress(c: Curve): number {
  return c.graduated ? 1 : Math.min(1, c.raised / CURVE.graduationQuote)
}

export function feeBpsAt(launchedAt: number, antiSniper: boolean, now: number): number {
  if (!antiSniper) return CURVE.feeBps
  const t = (now - launchedAt) / CURVE.sniperWindowMs
  if (t >= 1) return CURVE.feeBps
  return Math.round(CURVE.sniperStartBps + (CURVE.feeBps - CURVE.sniperStartBps) * Math.max(0, t))
}

export type CurveTrade = { curve: Curve; out: number; fee: number; graduatedNow: boolean }

// Spend dollars, receive tokens.
export function buyCurve(c: Curve, quoteIn: number, feeBps: number): CurveTrade {
  const fee = (quoteIn * feeBps) / 10_000
  let net = quoteIn - fee
  let { quote, tokens, raised, sold, graduated } = c
  let out = 0
  let graduatedNow = false
  if (!graduated) {
    const onCurve = Math.min(net, CURVE.graduationQuote - raised)
    const k = quote * tokens
    const got = tokens - k / (quote + onCurve)
    out += got
    tokens -= got
    quote += onCurve
    raised += onCurve
    sold += got
    net -= onCurve
    if (raised >= CURVE.graduationQuote - 1e-6) {
      graduated = true
      graduatedNow = true
      quote = CURVE.graduationQuote
      tokens = CURVE.poolTokens * c.scale
    }
  }
  if (graduated && net > 0) {
    const k = quote * tokens
    const got = tokens - k / (quote + net)
    out += got
    tokens -= got
    quote += net
  }
  return { curve: { ...c, quote, tokens, raised, sold, graduated, creatorFees: c.creatorFees + fee * CURVE.creatorShare, volume: c.volume + quoteIn }, out, fee, graduatedNow }
}

// Sell tokens, receive dollars.
export function sellCurve(c: Curve, tokensIn: number, feeBps: number): CurveTrade {
  if (tokensIn <= 0) return { curve: c, out: 0, fee: 0, graduatedNow: false }
  const k = c.quote * c.tokens
  let gross = c.quote - k / (c.tokens + tokensIn)
  let raised = c.raised
  let sold = c.sold
  if (!c.graduated) {
    // Only what the curve raised can come back out.
    gross = Math.min(gross, c.raised)
    raised -= gross
    sold = Math.max(0, sold - tokensIn)
  }
  const fee = (gross * feeBps) / 10_000
  return {
    curve: { ...c, quote: c.quote - gross, tokens: c.tokens + tokensIn, raised, sold, creatorFees: c.creatorFees + fee * CURVE.creatorShare, volume: c.volume + gross },
    out: gross - fee,
    fee,
    graduatedNow: false,
  }
}
