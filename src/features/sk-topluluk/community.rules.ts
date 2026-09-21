/**
 * community — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/community.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { KEY_PER_KEYS } from '../sk-cekirdek/sk.config'
import { createRng } from '../sk-cekirdek/rng.rules'
import { DAY_MS, utcMidnight } from './competition.rules'

export const COUNCIL_SEATS = 21

// ---------- PAL owners and their Daily Streaks ----------

export type PalOwner = { handle: string; streak: number; lastBreakDay: number; forgeKeys: number }

const EPOCH_DAY = 20_000
const SPAN_DAYS = 3_000
const OWNER_COUNT = 47

type OwnerSeed = { handle: string; breaks: number[]; forgeKeys: number }

const ownerCache = new Map<string, OwnerSeed[]>()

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

const DESIGNS = [
  { name: 'Night Ledger', concept: 'Keycaps that fill with amber ink, one ledger line per winning trade.' },
  { name: 'Cold Start', concept: 'A frost animation that melts from the key you pressed first.' },
  { name: 'Block Zero Frame', concept: 'A frame of tiny hash digits that settle into the genesis hash.' },
  { name: 'Quiet Hands', concept: 'A badge for the Craft room: a closed fist over a single amber key.' },
]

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

const keys = (n: number) => Math.round(n * KEY_PER_KEYS)

export function proposals(seed: string, now: number, champions: { tradeAvg: string; account: string; designs: [string, string] }): Proposal[] {
  const { opensAt, endsAt } = voteWeek(now)
  const rng = createRng(`${seed}:votes:${opensAt}`)
  const w = (lo: number, hi: number) => keys(Math.round(rng.range(lo, hi)))
  return [
    {
      id: `theme-${opensAt}`,
      topic: 'theme',
      title: 'Season 4 theme and its opening event',
      preparedBy: 'The council',
      appliedBy: 'promise',
      opensAt,
      endsAt,
      options: [
        { id: 'genesis-winter', label: 'Genesis Winter', detail: 'Cold amber, the first blocks, a week of frost cosmetics.', botKey: w(21_000, 48_000), by: null },
        { id: 'cypherpunk-summer', label: 'Cypherpunk Summer', detail: 'Mailing lists, PGP keys, an event where the chat speaks only in hashes.', botKey: w(14_000, 40_000), by: null },
        { id: 'halving-night', label: 'Halving Night', detail: 'A countdown event: every hour the Arcade pools halve and the jackpot doubles.', botKey: w(9_000, 36_000), by: null },
      ],
    },
    {
      id: `cosmetic-${opensAt}`,
      topic: 'cosmetic',
      title: 'Season 3 cosmetic',
      preparedBy: 'The council, plus the designs of the two individual season champions',
      appliedBy: 'promise',
      opensAt,
      endsAt,
      options: [
        { id: 'merkle-frost', label: 'Merkle Frost keycaps', detail: 'Council option. Branches of frost that meet at the space bar.', botKey: w(8_000, 30_000), by: null },
        { id: 'champion-a', label: champions.designs[0], detail: `Champion’s design. Concept, color, name and story by ${champions.tradeAvg}, drawn in amber phosphor.`, botKey: w(12_000, 38_000), by: champions.tradeAvg },
        { id: 'champion-b', label: champions.designs[1], detail: `Champion’s design. Concept, color, name and story by ${champions.account}, drawn in amber phosphor.`, botKey: w(10_000, 34_000), by: champions.account },
      ],
    },
    {
      id: `module-${opensAt}`,
      topic: 'module',
      title: 'Which Play module is polished next',
      preparedBy: 'The council',
      appliedBy: 'promise',
      opensAt,
      endsAt,
      options: [
        { id: 'lfa', label: 'Laser Focus Again', detail: 'More item powers and a longer focus session.', botKey: w(10_000, 35_000), by: null },
        { id: 'merge-fall', label: 'Merge Fall', detail: 'A weekly speed ladder tied to Bitcoin’s volatility.', botKey: w(10_000, 35_000), by: null },
        { id: 'arena', label: 'PvP Arena', detail: 'Team duels and a bigger battle royale.', botKey: w(10_000, 35_000), by: null },
      ],
    },
    {
      id: `markets-${opensAt}`,
      topic: 'markets',
      title: 'Craft market set for next week',
      preparedBy: 'Nobody: every market that passes the bar is a candidate',
      appliedBy: 'code',
      opensAt,
      endsAt,
      options: [
        { id: 'sol', label: 'SOL', detail: 'Pyth price · Jupiter verified · organic score 97 · deep pools (demo data)', botKey: w(20_000, 50_000), by: null },
        { id: 'jup', label: 'JUP', detail: 'Pyth price · Jupiter verified · organic score 93 · deep pools (demo data)', botKey: w(15_000, 42_000), by: null },
        { id: 'eth', label: 'ETH', detail: 'Pyth price · Jupiter verified · organic score 95 · deep pools (demo data)', botKey: w(15_000, 44_000), by: null },
        { id: 'btc', label: 'BTC', detail: 'Pyth price · Jupiter verified · organic score 96 · deep pools (demo data)', botKey: w(18_000, 48_000), by: null },
        { id: 'paxg', label: 'PAXG (gold)', detail: 'Pyth price · Jupiter verified · organic score 88 · pools just above the depth bar (demo data)', botKey: w(4_000, 20_000), by: null },
        { id: 'bonk', label: 'BONK', detail: 'Pyth price · Jupiter verified · organic score 81 · deep pools (demo data)', botKey: w(3_000, 18_000), by: null },
      ],
    },
  ]
}

// The same proposals one week earlier, already decided.
export function pastResults(seed: string, now: number, champions: { tradeAvg: string; account: string; designs: [string, string] }) {
  const last = proposals(seed, voteWeek(now).opensAt - DAY_MS, champions)
  return last.map((p) => {
    const winner = [...p.options].sort((a, b) => b.botKey - a.botKey)[0]!
    const total = p.options.reduce((n, o) => n + o.botKey, 0)
    return { ...p, winner, share: winner.botKey / Math.max(1, total) }
  })
}

// One unit: KEYS. A keyboard weighs the KEYS spent on its forge; KEYS locked for the vote add one to one.
export function voteWeightKey(keyboardForgeKey: number, lockedKey: number): number {
  return Math.max(0, keyboardForgeKey) + Math.max(0, lockedKey)
}
