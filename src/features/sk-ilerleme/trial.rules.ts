/**
 * trial — prototipten AYNEN taşındı (M1-B, 2026-09-21).
 *
 * Kaynak: `sk-prototype/src/sim/trial.ts` (dondurulmuş klon `SatoshisKeyboardApp/`;
 * `v1.0-prototype-frozen`). Matematik ve sayılar DEĞİŞTİRİLMEDİ; değişen
 * yalnız ithal yolları.
 *
 * ⚠ OYUNCU DİZELERİ (M2 · S2-d, 2026-09-28): `TRIAL_PATH` başlık/gövdeleri
 *   `/sk/path` ile oyuncuya gider; prototipten AYRILANLAR: T18 (forge adı →
 *   Quantum Reforge) · D8 (başlangıçta ücretsiz paket YOK — kit gold/H2O/
 *   scroll verir; terminalde AI komutu YOK; sıralama ödülü M3) · S2-f adı
 *   (Craft → Ranked). Sayılar, sıra, dakikalar AYNEN. TR: `ilerleme.metin.tr.ts`.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ
 * (`tools/nobet/sk_saf_kural_guard.py`). Uç yok, veritabanı yok, yan etki yok.
 */

import { DEMO } from '../sk-cekirdek/sk.config'
import { MODULE_BUILT, type ModuleId } from '../sk-cekirdek/sk.config'
import type { Tier } from '../sk-klavye/keyboard.rules'

export type TrialUnlock = { tier: Tier; plus: number; atMs: number }

export const TRIAL_UNLOCKS: readonly TrialUnlock[] = DEMO.trial.unlocks

export function trialIdOf(tier: Tier): string {
  return `trial-${tier}`
}

export type TrialPhase = {
  elapsed: number
  remaining: number
  unlocked: TrialUnlock[]
  next: TrialUnlock | null
  // The last seconds before the trial keyboards go back to Quantum Reforge.
  ending: boolean
  ended: boolean
}

export function trialPhase(startedAt: number | null, now: number): TrialPhase | null {
  if (startedAt == null) return null
  const elapsed = Math.max(0, now - startedAt)
  const remaining = Math.max(0, DEMO.trial.durationMs - elapsed)
  const unlocked = TRIAL_UNLOCKS.filter((u) => u.atMs <= elapsed)
  const next = remaining > 0 ? (TRIAL_UNLOCKS.find((u) => u.atMs > elapsed) ?? null) : null
  return { elapsed, remaining, unlocked, next, ending: remaining > 0 && remaining <= DEMO.trial.endWarnMs, ended: remaining <= 0 }
}

export type PathRoute = '/arcade' | '/forge' | '/packs' | '/terminal' | '/leaderboards' | '/legend' | '/launch' | '/manipulation' | '/lfa' | '/merge-fall' | '/arena/duel' | '/arena/royale'

// What happens when, done = the player already did it.
export type PathCheck = {
  arcadeSettled: boolean
  forged: boolean
  packOpened: boolean
  traded: boolean
  craftTasted: boolean
  boardsSeen: boolean
  legendSeen: boolean
  manipTried: boolean
  lfaPlayed: boolean
  mergePlayed: boolean
  duelPlayed: boolean
  royaleJoined: boolean
}

export type PathStep = {
  id: string
  fromMin: number
  toMin: number
  title: string
  body: string
  route: PathRoute | null
  module: ModuleId
  // Steps that hand a trial keyboard back for five minutes, from the guide, long after the trial.
  replay?: Tier
  done: (c: PathCheck, elapsedMin: number) => boolean
}

// The first 30 minutes of the design, row by row. Steps for modules that aren't in this build stay hidden.
export const TRIAL_PATH: readonly PathStep[] = [
  { id: 'arcade', fromMin: 1, toMin: 2, title: 'Arcade result', body: 'If the smaller side wins, it takes the jackpot.', route: '/arcade', module: 'arcade', done: (c) => c.arcadeSettled },
  { id: 'forge', fromMin: 2, toMin: 4, title: 'Your first Quantum Reforge', body: 'The gift Boost Scroll makes Standard +0 → +1 certain.', route: '/forge', module: 'forge', done: (c) => c.forged },
  { id: 'pack', fromMin: 4, toMin: 6, title: 'Open a pack', body: 'Public odds. Sell back at 85% the moment it opens.', route: '/packs', module: 'packs', done: (c) => c.packOpened },
  { id: 'terminal', fromMin: 6, toMin: 9, title: 'Trade with trial Paragon', body: 'Stop-loss and take-profit, up to 5x.', route: '/terminal', module: 'terminal', replay: 'paragon', done: (c) => c.traded },
  { id: 'merge-fall', fromMin: 9, toMin: 10, title: 'A quick Merge Fall', body: 'Falling keycaps merge. First cosmetic drop.', route: '/merge-fall', module: 'mergeFall', done: (c) => c.mergePlayed },
  { id: 'ancient', fromMin: 10, toMin: 10, title: 'Trial Ancient unlocks', body: 'Worn dark metal, a steady light, up to 25x.', route: null, module: 'terminal', replay: 'ancient', done: (_c, m) => m >= 10 },
  { id: 'duel', fromMin: 10, toMin: 14, title: 'PvP duel', body: 'One on one, three minutes, ELO on the line.', route: '/arena/duel', module: 'duel', done: (c) => c.duelPlayed },
  { id: 'lfa', fromMin: 14, toMin: 17, title: 'Laser Focus Again', body: 'Lit targets on the keycaps, then a focus session.', route: '/lfa', module: 'lfa', done: (c) => c.lfaPlayed },
  { id: 'craft', fromMin: 17, toMin: 20, title: 'Taste Ranked', body: 'The screen goes quiet. Trial keyboards don’t count here.', route: '/terminal', module: 'craft', done: (c) => c.craftTasted },
  { id: 'legendary', fromMin: 20, toMin: 20, title: 'Trial Legendary unlocks', body: 'Engraved code lines glowing, up to 50x.', route: null, module: 'terminal', replay: 'legendary', done: (_c, m) => m >= 20 },
  { id: 'manipulation', fromMin: 20, toMin: 24, title: 'Manipulation mode', body: 'A virtual token launch, a whale pump, a rug.', route: '/launch', module: 'manipulation', done: (c) => c.manipTried },
  { id: 'royale', fromMin: 24, toMin: 27, title: 'Battle royale lobby', body: 'Twenty players, the lowest PnL out every minute.', route: '/arena/royale', module: 'royale', done: (c) => c.royaleJoined },
  { id: 'boards', fromMin: 24, toMin: 27, title: 'Countdown to the cutoff', body: 'Who is on top right now.', route: '/leaderboards', module: 'boards', done: (c) => c.boardsSeen },
  { id: 'legend', fromMin: 27, toMin: 29.5, title: 'Satoshi’s Keyboard', body: 'Keeper No. 7 may be vulnerable today. Then the council and the hall.', route: '/legend', module: 'legend', done: (c) => c.legendSeen },
  { id: 'end', fromMin: 29.5, toMin: 30, title: 'The trial ends', body: 'Trial keyboards turn to embers and flow back to Quantum Reforge.', route: null, module: 'terminal', done: (_c, m) => m >= 30 },
]

export function visiblePath(): PathStep[] {
  return TRIAL_PATH.filter((s) => MODULE_BUILT[s.module])
}
