/**
 * perps — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/perps.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import type { Market, MarketId } from '../sk-cekirdek/sk.config'
import type { Mode } from '../sk-klavye/keyboard.rules'

// Virtual perpetual positions priced like Jupiter Perps: open and close fee, price impact fee,
// hourly borrow fee and swap-style slippage. Every cost is shown before the position opens.

export type Side = 'long' | 'short'

// Equity at or below this share of position size triggers liquidation.
export const MAINTENANCE_RATE = 0.002

export type TriggerReason = 'liquidation' | 'stop-loss' | 'take-profit' | 'trailing-stop'
export type CloseReason = TriggerReason | 'manual' | 'strike-timer' | 'trial-ended' | 'legend-lost'

export type Position = {
  id: string
  marketId: MarketId
  side: Side
  leverage: number
  margin: number
  collateral: number
  size: number
  qty: number
  entryPrice: number
  markAtOpen: number
  openedAt: number
  keyboardId: string
  // Play or Craft. Craft trades count in the KEYS lanes; older records default to Play.
  mode: Mode
  // First Strike: costs are gifted. The real amounts stay on record so the player sees what they would be.
  waived: boolean
  openFee: number
  impactFee: number
  entrySlippageUsd: number
  closeFeeBps: number
  borrowPctPerHour: number
  slippageBps: number
  tp: number | null
  sl: number | null
  trailPct: number | null
  trailAnchor: number
}

export type Quote = {
  size: number
  qty: number
  entryPrice: number
  openFee: number
  impactFee: number
  slippageUsd: number
  closeFee: number
  borrowPerHour: number
  collateral: number
  liqPrice: number
  openCosts: number
}

export type Mark = {
  price: number
  exitPrice: number
  upnl: number
  borrow: number
  closeFee: number
  equity: number
  pnlNet: number
  pnlPct: number
  liqPrice: number
  heldMs: number
}

export type CostBreakdown = { open: number; impact: number; slippage: number; borrow: number; close: number; total: number }

export type ClosedTrade = {
  id: string
  marketId: MarketId
  side: Side
  leverage: number
  margin: number
  size: number
  entryPrice: number
  exitPrice: number
  openedAt: number
  closedAt: number
  reason: CloseReason
  keyboardId: string
  mode: Mode
  waived: boolean
  payout: number
  pnlNet: number
  pnlPct: number
  costs: CostBreakdown
  giftedCosts: number
}

const bps = (n: number) => n / 10_000
const dir = (side: Side) => (side === 'long' ? 1 : -1)

type LiqInput = Pick<Position, 'side' | 'size' | 'qty' | 'collateral' | 'entryPrice'> & { slip: number; closeFee: number }

function liqPriceOf(p: LiqInput, borrow: number): number {
  const target = p.size * MAINTENANCE_RATE
  const price =
    p.side === 'long'
      ? (target - p.collateral + p.qty * p.entryPrice + borrow) / (p.qty * (1 - p.slip) * (1 - p.closeFee))
      : (p.collateral + p.qty * p.entryPrice - borrow - target) / (p.qty * (1 + p.slip) * (1 + p.closeFee))
  return Math.max(0, price)
}

export function quote(market: Market, side: Side, margin: number, leverage: number, markPrice: number): Quote {
  const slip = bps(market.slippageBps)
  const entryPrice = markPrice * (1 + dir(side) * slip)
  const size = margin * leverage
  const qty = size / entryPrice
  const openFee = size * bps(market.openFeeBps)
  const impactFee = size * bps(size / market.impactUsdPerBps)
  const slippageUsd = qty * Math.abs(entryPrice - markPrice)
  const collateral = margin - openFee - impactFee
  const liqPrice = liqPriceOf({ side, size, qty, collateral, entryPrice, slip, closeFee: bps(market.closeFeeBps) }, 0)
  return {
    size,
    qty,
    entryPrice,
    openFee,
    impactFee,
    slippageUsd,
    closeFee: size * bps(market.closeFeeBps),
    borrowPerHour: (size * market.borrowPctPerHour) / 100,
    collateral,
    liqPrice,
    openCosts: openFee + impactFee + slippageUsd,
  }
}

export type OpenArgs = {
  id: string
  market: Market
  side: Side
  margin: number
  leverage: number
  markPrice: number
  now: number
  keyboardId: string
  mode?: Mode
  waived?: boolean
  tp?: number | null
  sl?: number | null
  trailPct?: number | null
}

export function openPosition(a: OpenArgs): Position {
  const q = quote(a.market, a.side, a.margin, a.leverage, a.markPrice)
  const waived = a.waived ?? false
  const entryPrice = waived ? a.markPrice : q.entryPrice
  return {
    id: a.id,
    marketId: a.market.id,
    side: a.side,
    leverage: a.leverage,
    margin: a.margin,
    collateral: waived ? a.margin : q.collateral,
    size: q.size,
    qty: q.size / entryPrice,
    entryPrice,
    markAtOpen: a.markPrice,
    openedAt: a.now,
    keyboardId: a.keyboardId,
    mode: a.mode ?? 'play',
    waived,
    openFee: q.openFee,
    impactFee: q.impactFee,
    entrySlippageUsd: q.slippageUsd,
    closeFeeBps: a.market.closeFeeBps,
    borrowPctPerHour: a.market.borrowPctPerHour,
    slippageBps: a.market.slippageBps,
    tp: a.tp ?? null,
    sl: a.sl ?? null,
    trailPct: a.trailPct ?? null,
    trailAnchor: entryPrice,
  }
}

export function markPosition(pos: Position, price: number, now: number): Mark {
  const slip = pos.waived ? 0 : bps(pos.slippageBps)
  const closeFeeRate = pos.waived ? 0 : bps(pos.closeFeeBps)
  const exitPrice = price * (1 - dir(pos.side) * slip)
  const upnl = dir(pos.side) * pos.qty * (exitPrice - pos.entryPrice)
  const heldMs = Math.max(0, now - pos.openedAt)
  const borrow = pos.waived ? 0 : ((pos.size * pos.borrowPctPerHour) / 100) * (heldMs / 3_600_000)
  const closeFee = pos.qty * exitPrice * closeFeeRate
  const equity = pos.collateral + upnl - borrow - closeFee
  const pnlNet = equity - pos.margin
  return {
    price,
    exitPrice,
    upnl,
    borrow,
    closeFee,
    equity,
    pnlNet,
    pnlPct: (pnlNet / pos.margin) * 100,
    liqPrice: liqPriceOf({ ...pos, slip, closeFee: closeFeeRate }, borrow),
    heldMs,
  }
}

export function nextTrailAnchor(pos: Position, price: number): number {
  return pos.side === 'long' ? Math.max(pos.trailAnchor, price) : Math.min(pos.trailAnchor, price)
}

export function trailStopPrice(pos: Position): number | null {
  if (pos.trailPct == null) return null
  return pos.side === 'long' ? pos.trailAnchor * (1 - pos.trailPct / 100) : pos.trailAnchor * (1 + pos.trailPct / 100)
}

export function checkTriggers(pos: Position, price: number, now: number): TriggerReason | null {
  const m = markPosition(pos, price, now)
  if (m.equity <= pos.size * MAINTENANCE_RATE) return 'liquidation'
  const long = pos.side === 'long'
  if (pos.sl != null && (long ? price <= pos.sl : price >= pos.sl)) return 'stop-loss'
  if (pos.tp != null && (long ? price >= pos.tp : price <= pos.tp)) return 'take-profit'
  const trail = trailStopPrice(pos)
  if (trail != null && (long ? price <= trail : price >= trail)) return 'trailing-stop'
  return null
}

function giftedTotal(pos: Position, price: number, now: number): number {
  const slip = bps(pos.slippageBps)
  const hours = Math.max(0, now - pos.openedAt) / 3_600_000
  const exitSlippage = pos.qty * price * slip
  const borrow = ((pos.size * pos.borrowPctPerHour) / 100) * hours
  const closeFee = pos.qty * price * (1 - dir(pos.side) * slip) * bps(pos.closeFeeBps)
  return pos.openFee + pos.impactFee + pos.entrySlippageUsd + exitSlippage + borrow + closeFee
}

export function closePosition(pos: Position, price: number, now: number, reason: CloseReason): ClosedTrade {
  const m = markPosition(pos, price, now)
  const payout = reason === 'liquidation' ? 0 : Math.max(0, m.equity)
  const pnlNet = payout - pos.margin
  let costs: CostBreakdown = { open: 0, impact: 0, slippage: 0, borrow: 0, close: 0, total: 0 }
  if (!pos.waived) {
    const slippage = pos.entrySlippageUsd + pos.qty * Math.abs(price - m.exitPrice)
    costs = {
      open: pos.openFee,
      impact: pos.impactFee,
      slippage,
      borrow: m.borrow,
      close: m.closeFee,
      total: pos.openFee + pos.impactFee + slippage + m.borrow + m.closeFee,
    }
  }
  return {
    id: pos.id,
    marketId: pos.marketId,
    side: pos.side,
    leverage: pos.leverage,
    margin: pos.margin,
    size: pos.size,
    entryPrice: pos.entryPrice,
    exitPrice: m.exitPrice,
    openedAt: pos.openedAt,
    closedAt: now,
    reason,
    keyboardId: pos.keyboardId,
    mode: pos.mode ?? 'play',
    waived: pos.waived,
    payout,
    pnlNet,
    pnlPct: (pnlNet / pos.margin) * 100,
    costs,
    giftedCosts: pos.waived ? giftedTotal(pos, price, now) : 0,
  }
}
