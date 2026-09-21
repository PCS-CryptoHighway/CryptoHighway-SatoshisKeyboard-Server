/**
 * dice — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/dice.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { hmacSha256Hex, sha256Hex } from '../sk-cekirdek/sha256.rules'

// Verifiable dice for the forge and packs. The server commits to a seed by publishing its hash before any
// roll. Each roll mixes that seed with the player's seed and a nonce, so neither side can choose the result.
// Once the seed is revealed, anyone can recompute every roll made with it.

export type SeedCommit = { serverSeed: string; hash: string }

export function randomSeedHex(bytes = 16): string {
  const buf = new Uint8Array(bytes)
  crypto.getRandomValues(buf)
  return Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function commitSeed(serverSeed: string): SeedCommit {
  return { serverSeed, hash: sha256Hex(serverSeed) }
}

// A roll in basis points, 0 to 9,999. 52 bits of the HMAC keep the conversion exact.
export function rollBps(serverSeed: string, clientSeed: string, nonce: number): number {
  const hex = hmacSha256Hex(serverSeed, `${clientSeed}:${nonce}`)
  return Math.floor((parseInt(hex.slice(0, 13), 16) / 2 ** 52) * 10_000)
}

export function verifyRoll(r: { serverSeed: string; hash: string; clientSeed: string; nonce: number; bps: number }): boolean {
  return sha256Hex(r.serverSeed) === r.hash && rollBps(r.serverSeed, r.clientSeed, r.nonce) === r.bps
}
