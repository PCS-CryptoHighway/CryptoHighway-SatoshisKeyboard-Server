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
// M1-D K3 (KARAR 16): Fun = Standard 1.0x until keyboards arrive with M2; `leverage` stays a field.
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

export const MANIP_LEVERAGE_STANDARD = 1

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
