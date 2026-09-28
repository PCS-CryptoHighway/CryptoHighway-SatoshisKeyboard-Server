/**
 * community — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/community.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * M3 · S3-B (2026-09-28): tohumdan öneri/sonuç/şampiyon üreten fonksiyonlar
 * SÖKÜLDÜ (dosyanın sonundaki not); kalan matematik aynen.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { DAY_MS, utcMidnight } from './competition.rules'

export const COUNCIL_SEATS = 21

// ---------- PAL owners and their Daily Streaks ----------

export type PalOwner = { handle: string; streak: number; lastBreakDay: number; forgeKeys: number }

export function dayIndex(ms: number): number {
  return Math.floor(utcMidnight(ms) / DAY_MS)
}

export type Seat = PalOwner & { seat: number }

// Seats go to the 21 PAL owners with the longest unbroken Daily Streak.
export function council(owners: readonly PalOwner[]): { seats: Seat[]; waitlist: PalOwner[] } {
  const ranked = owners.filter((o) => o.streak > 0).sort((a, b) => b.streak - a.streak || a.handle.localeCompare(b.handle))
  return { seats: ranked.slice(0, COUNCIL_SEATS).map((o, i) => ({ ...o, seat: i + 1 })), waitlist: ranked.slice(COUNCIL_SEATS, COUNCIL_SEATS + 6) }
}

export type SeatChange = { day: number; lost: string; brokenStreak: number; to: string; toStreak: number }

export type PlayerSeat = { eligible: false; reason: string } | { eligible: true; rank: number; seated: boolean; streak: number; gap: number }

export function playerSeat(owners: readonly PalOwner[], hasPal: boolean, streak: number): PlayerSeat {
  if (!hasPal) return { eligible: false, reason: 'A seat needs a Primal Ancient Legendary keyboard.' }
  if (streak <= 0) return { eligible: false, reason: 'A seat needs an unbroken Daily Streak.' }
  const longer = owners.filter((o) => o.streak > streak).length
  const rank = longer + 1
  const cutoff = council(owners).seats[COUNCIL_SEATS - 1]?.streak ?? 0
  return { eligible: true, rank, seated: rank <= COUNCIL_SEATS, streak, gap: Math.max(0, cutoff - streak + 1) }
}

// ---------- Hall of Champions ----------

export type Champion = {
  season: number
  lane: 'tradeAvg' | 'account'
  handle: string
  value: number
  // Added after the season's first champion was disqualified.
  replaced: string | null
  disqualified: { reason: string; proposedAt: number; approvedAt: number; votes: string; tx: string } | null
  design: { name: string; concept: string } | null
}

export type Season = { season: number; from: number; to: number; champions: Champion[] }

// ---------- Player vote ----------

export type Topic = 'theme' | 'cosmetic' | 'module' | 'markets'

export type VoteOption = { id: string; label: string; detail: string; botKey: number; by: string | null }

export type Proposal = {
  id: string
  topic: Topic
  title: string
  preparedBy: string
  appliedBy: 'code' | 'promise'
  opensAt: number
  endsAt: number
  options: VoteOption[]
}

const WEEK_MS = 7 * DAY_MS

// Votes run Monday to Monday, 00:00 UTC.
export function voteWeek(now: number): { opensAt: number; endsAt: number } {
  const day = new Date(utcMidnight(now)).getUTCDay()
  const opensAt = utcMidnight(now) - ((day + 6) % 7) * DAY_MS
  return { opensAt, endsAt: opensAt + WEEK_MS }
}

// `proposals(seed)` ve `pastResults(seed)` (tohumdan öneri + uydurma `botKey`
// ağırlığı) ve `hallOfChampions(seed)` M3 · S3-B'de SÖKÜLDÜ: öneriler yalnız
// Reader kararıyla yazılmış listeden gelir, sonuç gerçek oylardan sayılır,
// şampiyon gerçek kulvardan yazılır (`M3-MIMARI-NOTU.md` §9 D8 · `sk-efsane/`).
// `sk_saf_kural_guard` K4 bu adların geri gelmesini kırmızı yapar.

// One unit: KEYS. A keyboard weighs the KEYS spent on its forge; KEYS locked for the vote add one to one.
export function voteWeightKey(keyboardForgeKey: number, lockedKey: number): number {
  return Math.max(0, keyboardForgeKey) + Math.max(0, lockedKey)
}
