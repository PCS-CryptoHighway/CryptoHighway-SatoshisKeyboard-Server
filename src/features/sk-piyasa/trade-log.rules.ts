/**
 * trade-log — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/trade-log.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { hmacSha256Hex, sha256Hex } from '../sk-cekirdek/sha256.rules'
import type { ClosedTrade } from './perps.rules'

// Signed trade record. In the product a session key signs each trade with its price and timestamp,
// so anyone can recompute the leaderboard. Here an HMAC-SHA256 with a demo session secret stands in.

export type SignedTrade = ClosedTrade & { sessionKeyId: string; signature: string }

// Records signed before the mode, the percent and the costs joined the list.
const SIGNED_FIELDS_V1 = [
  'id', 'marketId', 'side', 'leverage', 'margin', 'size', 'entryPrice', 'exitPrice', 'openedAt', 'closedAt', 'reason', 'payout', 'pnlNet',
] as const

const SIGNED_FIELDS = [...SIGNED_FIELDS_V1, 'mode', 'waived', 'pnlPct'] as const

function fields(t: ClosedTrade, keys: readonly (keyof ClosedTrade)[]): string {
  return keys
    .map((k) => {
      const v = t[k]
      return `${k}=${typeof v === 'number' ? v.toFixed(8) : String(v)}`
    })
    .join('|')
}

export function canonicalTrade(t: ClosedTrade): string {
  return `${fields(t, SIGNED_FIELDS)}|costs=${t.costs.total.toFixed(8)}`
}

export function sessionSecret(worldSeed: string, address: string): string {
  return sha256Hex(`sk-session:${worldSeed}:${address}`)
}

export function sessionKeyId(secret: string): string {
  return sha256Hex(secret).slice(0, 16)
}

export function signTrade(t: ClosedTrade, secret: string): SignedTrade {
  return { ...t, sessionKeyId: sessionKeyId(secret), signature: hmacSha256Hex(secret, canonicalTrade(t)) }
}

export function verifyTrade(t: SignedTrade, secret: string): boolean {
  if (t.sessionKeyId !== sessionKeyId(secret)) return false
  if (t.signature === hmacSha256Hex(secret, canonicalTrade(t))) return true
  // Older records were signed before the mode, the percent and the costs were part of the record.
  return t.signature === hmacSha256Hex(secret, fields(t, SIGNED_FIELDS_V1))
}
