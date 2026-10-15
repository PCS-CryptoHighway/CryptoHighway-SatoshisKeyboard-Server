/**
 * growth — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/growth.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ OYUNCU DİZELERİ (M2 · S2-d, 2026-09-28): `QUESTS` başlık/gövdeleri
 *   prototipten AYRILDI, sayılar AYNEN. T18 (mekaniğin adı Quantum Reforge,
 *   oyuncuya "forge" denmez) · D8 (yapılmamış şey anlatılmaz: KEYS kazanımı
 *   M3, Craft pili ücreti tasarım) · D3 (seri: her anlamlı oyun sayılır) ·
 *   S2-f adı (Craft → Ranked). TR karşılıkları `ilerleme.metin.tr.ts`.
 *   Eski dizeler `Server/DURUM.md` S2-d satırında.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { DEMO } from '../sk-cekirdek/sk.config'
import { sha256Hex } from '../sk-cekirdek/sha256.rules'
import { DAY_MS } from '../sk-topluluk/competition.rules'

// ---------- Daily Streak ----------

// One position a day keeps it. The daily gold grows with the streak.
export function streakGold(days: number): number {
  if (days <= 0) return 0
  return Math.min(DEMO.streak.capGold, DEMO.streak.baseGold + DEMO.streak.stepGold * (days - 1))
}

export type Milestone = { day: number; cosmeticId: string; badgeId: string }

export const STREAK_MILESTONES: readonly Milestone[] = [
  { day: 7, cosmeticId: 'caps-pilot-light', badgeId: 'badge-streak-7' },
  { day: 30, cosmeticId: 'anim-steady-flame', badgeId: 'badge-streak-30' },
  { day: 100, cosmeticId: 'frame-eternal-flame', badgeId: 'badge-streak-100' },
]

export function nextMilestone(days: number): Milestone | null {
  return STREAK_MILESTONES.find((m) => m.day > days) ?? null
}

// ---------- Quests: the gold faucet that also teaches ----------

export type QuestSnapshot = {
  closedTrades: number
  profitableDayRun: number
  forges: number
  packs: number
  craftTrades: number
  streakDays: number
  rewards: number
}

export type QuestDef = { id: string; title: string; body: string; goal: number; gold: number; value: (s: QuestSnapshot) => number }

export const QUESTS: readonly QuestDef[] = [
  { id: 'close-10', title: 'Close your first 10 positions', body: 'Any market, any mode. Every close shows its cost line.', goal: 10, gold: 60, value: (s) => s.closedTrades },
  { id: 'three-green-days', title: 'Three profitable days in a row', body: 'Net PnL above zero on three UTC days back to back.', goal: 3, gold: 120, value: (s) => s.profitableDayRun },
  { id: 'first-forge', title: 'Your first Quantum Reforge', body: 'One strike at the anvil, success or not.', goal: 1, gold: 40, value: (s) => s.forges },
  { id: 'first-pack', title: 'Open a pack', body: 'Public odds, and 85% back the moment it opens.', goal: 1, gold: 30, value: (s) => s.packs },
  { id: 'craft-taste', title: 'Close a Ranked trade', body: 'One trade closed in Ranked mode.', goal: 1, gold: 50, value: (s) => s.craftTrades },
  { id: 'streak-3', title: 'Keep a 3-day streak', body: "Play once a day, any mode counts. Winning isn't required.", goal: 3, gold: 45, value: (s) => s.streakDays },
]

export function profitableDayRun(trades: ReadonlyArray<{ closedAt: number; pnlNet: number; waived: boolean }>): number {
  const byDay = new Map<number, number>()
  for (const t of trades) {
    if (t.waived) continue
    const d = Math.floor(t.closedAt / DAY_MS)
    byDay.set(d, (byDay.get(d) ?? 0) + t.pnlNet)
  }
  const green = [...byDay.entries()].filter(([, pnl]) => pnl > 0).map(([d]) => d).sort((a, b) => a - b)
  let best = 0
  let run = 0
  let prev = Number.NaN
  for (const d of green) {
    run = d === prev + 1 ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

// The design's example order: one new system a day, so nothing piles up.
export const FIRST_WEEK: ReadonlyArray<{ day: number; title: string; done: (s: QuestSnapshot) => boolean }> = [
  { day: 1, title: 'First position', done: (s) => s.closedTrades > 0 },
  { day: 2, title: 'Quantum Reforge', done: (s) => s.forges > 0 },
  { day: 3, title: 'Ranked', done: (s) => s.craftTrades > 0 },
  { day: 4, title: 'Leaderboard reward', done: (s) => s.rewards > 0 },
]

// ---------- Invites and gift H2O ----------

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'

function b58(hex: string, length: number): string {
  let out = ''
  for (let i = 0; i < length; i++) out += B58[parseInt(hex.slice(i * 2, i * 2 + 2), 16) % 58]
  return out
}

export function inviteCode(address: string): string {
  return b58(sha256Hex(`invite:${address}`), 8)
}

export type InviteStage = 'sent' | 'joined' | 'playing'

// The reward is born when the invited player actually starts playing, not when they sign up.
export function inviteStage(createdAt: number, now: number): InviteStage {
  if (now - createdAt >= DEMO.invite.playAfterMs) return 'playing'
  if (now - createdAt >= DEMO.invite.joinAfterMs) return 'joined'
  return 'sent'
}

// A Jupiter Send invite code: the private key is derived from it, so whoever holds the code holds the H2O.
export function giftCode(seed: string): string {
  return b58(sha256Hex(`gift:${seed}`), 16)
}
