/**
 * manip-market — manipülasyon modunun POZİSYON matematiği (M3-C, 2026-09-28).
 *
 * Kaynak: `sk-prototype/src/sim/manip-market.ts` (M1-B'de aynen taşındı).
 * M3-C'de dosyadan ÇIKANLAR — plan §0.3 "Kurgusal piyasa yapıcı YOK"
 * (2026-09-21 KARAR) + h.42 + `M3-MIMARI-NOTU.md` §9 D4, kaynak izi
 * `EKT800A0`:
 *   · "Sim KEYS / sH2O / sGOLD / sPARAGON / sPAL / sRELIC" enstrüman listesi
 *     ve 1,04 çapası (`MANIP_INSTRUMENTS`, `basePrice`) — sentetik değerleme.
 *   · `botImpacts` · `crowdReaction` · `recentAlarms` · `pushesBetween` —
 *     tohumdan üretilen balina/pump/dump kalabalığı.
 *   · `bookAt` · `walkBook` · `tapeAt` — 12 kademeli SENTETİK defter ve
 *     uydurma şerit.
 * Enstrüman artık gerçek oyuncuların çıkardığı tokenlardır (`launchpad.rules`),
 * defter gerçek limit emirleridir (`manip-defter.rules`), şerit gerçek
 * işlemlerdir (`SkTokenTrade`). KALANLAR prototiple bayt-bayt aynı: kaldıraçlı
 * pozisyonun likidasyon fiyatı, PnL'i ve likidasyon eşiği.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { DEMO } from '../sk-cekirdek/sk.config'

export type ManipSide = 'long' | 'short'

// Leveraged position on a real player token: 1 gold per 1x to open, margin in virtual dollars.
// KARAR 75 (b), 2026-10-08: leverage comes from the equipped keyboard, by the terminal's own
// rule (`terminal.rules` › `klavyeKaldiraci`); with no keyboard equipped it is K3's Standard
// 1.0x. The M1-D K3 exception ("Standard 1.0x until keyboards arrive with M2") is closed:
// keyboards arrived, the terminal switched on 2026-10-01 (S2-b'), manipulation follows.
export type ManipPosition = {
  id: string
  instrumentId: string
  side: ManipSide
  margin: number
  leverage: number
  notional: number
  qty: number
  entry: number
  liq: number
  openedAt: number
  gold: number
}

/** K3 default slot (no keyboard equipped): Standard +0 = 1.0x, the terminal's `FUN_KALDIRACI`. */
export const MANIP_LEVERAGE_STANDARD = 1

/** Why a position closed (`SkManipPosition.closeReason`); rows from before KARAR 75 carry null. */
export const MANIP_KAPANIS_SEBEPLERI = ['manual', 'liquidation', 'trial-ended', 'legend-lost'] as const
export type ManipKapanisSebebi = (typeof MANIP_KAPANIS_SEBEPLERI)[number]

/**
 * Position size in P1X (cents): margin × leverage, the amount bought on the curve at open.
 * One definition for both ends — the open buys exactly this, the close repays exactly
 * `size − margin` out of it.
 */
export function positionSizeP1x(marginP1x: number, leverage: number): number {
  return Math.round(marginP1x * leverage)
}

/**
 * What the player gets back when the position closes (P1X): the curve sale minus the
 * borrowed part (`size − margin`), never below 0 — prototype `closeManip`
 * (`payout = max(0, margin + PnL)`). At 1.0x nothing is borrowed and the whole sale
 * comes back, as before. Paying the whole sale at higher leverage would hand out the
 * borrowed dollars as profit: virtual dollars minted from nothing.
 */
export function closePayoutP1x(saleP1x: number, marginP1x: number, leverage: number): number {
  const borrowed = Math.max(0, positionSizeP1x(marginP1x, leverage) - marginP1x)
  return Math.max(0, saleP1x - borrowed)
}

/** Gold cost of opening: 1 gold per 1x, rounded up so a fractional leverage never pays 0 (ⓘ manip.position). */
export function positionGold(leverage: number): number {
  return Math.max(1, Math.ceil(leverage))
}

export function liquidationPrice(side: ManipSide, entry: number, leverage: number): number {
  const loss = DEMO.manipulation.liquidationLossPct / 100
  return side === 'long' ? entry * (1 - loss / leverage) : entry * (1 + loss / leverage)
}

export function positionPnl(pos: Pick<ManipPosition, 'side' | 'qty' | 'entry'>, price: number): number {
  return pos.side === 'long' ? pos.qty * (price - pos.entry) : pos.qty * (pos.entry - price)
}

export function crossedLiquidation(pos: Pick<ManipPosition, 'side' | 'liq'>, price: number): boolean {
  return pos.side === 'long' ? price <= pos.liq : price >= pos.liq
}
