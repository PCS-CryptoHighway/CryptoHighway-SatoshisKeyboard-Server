/**
 * LSA odak seansı — bitiş hesabı (M4 · S5-a, 2026-09-29)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Sözleşme: `M4-MIMARI-NOTU.md` §2.1 LSA satırı · §4.1 "bitiş". Kural kaynağı
 * `sk-arena/lfa.rules.ts` (`FOCUS`, `focusClose`, `focusQuality`,
 * `focusEndPoints`, `focusDropCombo`, `rollDrop`, `runGold` — prototip
 * `lfa.ts` AYNEN). Akış prototip `store.ts` `focusTrade` (1723-1768) ·
 * `triggerFocusActive` (1771-1785) · `finishFocus` (1788-1824) ile birebir;
 * fark: prototip combo'yu her kapanışta anında yürütür, sunucu seans bitince
 * kapanmış pozisyon DEFTERİNDEN (`ActiveMission`, `matchContext=FOCUS`)
 * aynı sırayla yeniden yürütür — sonuç aynıdır, çünkü her adım yalnız o ana
 * kadarki kapanışlara ve güç zamanlarına bakar.
 *
 *  · `balanceBefore` = seans sermayesi + önceki kapanışların net P&L'i
 *    (klavye başına tek pozisyon kuralıyla prototipin `f.balance`ı budur).
 *  · Lock-on (30 s) ve Lucky Strike odakta çalışan iki güçtür; her eşya
 *    seansta bir kez (sunucu `powersJson`a yazarken denetler).
 *  · Drop: kazançlı kapanışta combo ≥ 2 ise, indeks = o ana kadarki kapanış
 *    sayısı, combo = `focusDropCombo(comboAfter)`; odakta ilk-drop zorlaması
 *    YOK (prototipte de yok; oradaki `forceLfaRelic` sunum modunun aracıdır,
 *    sunucuda karşılığı yoktur).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma` ya da `express` İTHAL EDEMEZ.
 */
import {
  FOCUS,
  LFA_BASE_BY_ID,
  focusClose,
  focusDropCombo,
  focusEndPoints,
  focusQuality,
  gradeOf,
  loadoutEffects,
  rollDrop,
  runGold,
  type FocusCloseResult,
  type LfaDrop,
  type LfaGrade,
  type LfaItemStats,
} from '../sk-arena/lfa.rules'

/** Seans süreleri, saniye (prototip `FOCUS.durationsMs` 60/180/300 s). */
export const FOCUS_DURATIONS_S: readonly number[] = FOCUS.durationsMs.map((ms) => ms / 1_000)
/** Seans bankrolu, $ (prototip `FOCUS.stake`) — P1X'e servis çevirir (100 P1X = 1 $). */
export const FOCUS_STAKE_USD = FOCUS.stake
/** Equity bunun altına inince seans erken biter (not §4.1 "equity < 1 $"). */
export const FOCUS_MIN_EQUITY_USD = 1
/** Fiyat yokken bitiş bu kadar bekler; sonra seans VOID + iade (not §4.5 "kopuş ≥ 60 s"). */
export const FOCUS_OFFLINE_VOID_MS = 60_000
/** Odak seansında çalışan güçler (prototip `triggerFocusActive` 1777). */
export const FOCUS_ACTIVES = ['lock-on', 'lucky-strike'] as const

export type FocusTrade = { closedAt: number; pnlNetUsd: number }
export type FocusPower = { itemId: string; at: number }
export type FocusLoadoutItem = LfaItemStats & { id: string }

export type FocusTradeStep = FocusCloseResult & { closedAt: number; pnlNetUsd: number; lockOn: boolean; drop: LfaDrop | null }

export type FocusResult = {
  trades: number
  wins: number
  maxCombo: number
  /** Kapanış puanları toplamı + `focusEndPoints`. */
  points: number
  pnlUsd: number
  pnlPct: number
  quality: number
  grade: LfaGrade
  /** Seans sonu gold'u (`runGold`, işlem yoksa 0). */
  runGold: number
  /** Drop'lardan düşen gold. */
  pouchGold: number
  gold: number
  drops: LfaDrop[]
  steps: FocusTradeStep[]
}

export type FocusResultArgs = {
  seed: string
  sessionId: string
  stakeUsd?: number
  /** Seans sonundaki equity ($) — bütün pozisyonlar kapandıktan sonra bankrol. */
  equityEndUsd: number
  trades: readonly FocusTrade[]
  powers?: readonly FocusPower[]
  loadout?: readonly FocusLoadoutItem[]
}

/** Gücün odakta kullanılıp kullanılamayacağı (servis yazmadan önce sorar). */
export function focusPowerAllowed(item: Pick<LfaItemStats, 'baseId'>): boolean {
  return (FOCUS_ACTIVES as readonly string[]).includes(LFA_BASE_BY_ID[item.baseId].active.id)
}

export function focusResult(a: FocusResultArgs): FocusResult {
  const stake = a.stakeUsd ?? FOCUS_STAKE_USD
  const loadout = a.loadout ?? []
  const effects = loadoutEffects(loadout)
  const trades = [...a.trades].sort((x, y) => x.closedAt - y.closedAt)
  const powers = [...(a.powers ?? [])].sort((x, y) => x.at - y.at)
  const byId = new Map(loadout.map((i) => [i.id, i]))

  let balance = stake
  let combo = 0
  let maxCombo = 0
  let wins = 0
  let points = 0
  let pouchGold = 0
  let lockOnUntil: number | null = null
  let lucky = false
  let p = 0
  const drops: LfaDrop[] = []
  const steps: FocusTradeStep[] = []

  trades.forEach((tr, k) => {
    // o kapanışa kadar ateşlenen güçler (prototip: güç kapanıştan önce ateşlenir)
    while (p < powers.length && powers[p]!.at <= tr.closedAt) {
      const it = byId.get(powers[p]!.itemId)
      const active = it ? LFA_BASE_BY_ID[it.baseId].active : null
      if (active?.id === 'lock-on') lockOnUntil = powers[p]!.at + active.durationMs
      else if (active?.id === 'lucky-strike') lucky = true
      p += 1
    }
    const lockOn = lockOnUntil != null && tr.closedAt < lockOnUntil
    const out = focusClose({ combo, pnlNet: tr.pnlNetUsd, balanceBefore: balance, keepLossPct: effects.keepLossPct, lockOn, pointsPct: effects.pointsPct })
    balance += tr.pnlNetUsd
    combo = out.comboAfter
    maxCombo = Math.max(maxCombo, combo)
    if (out.win) wins += 1
    points += out.points
    let drop: LfaDrop | null = null
    if (out.win && out.comboAfter >= 2) {
      drop = rollDrop({ seed: a.seed, runId: a.sessionId, index: k + 1, combo: focusDropCombo(out.comboAfter), bonusPct: effects.dropPct + (lucky ? 100 : 0), force: null })
      lucky = false
      drops.push(drop)
      if (drop.kind === 'gold') pouchGold += drop.gold
    }
    steps.push({ ...out, closedAt: tr.closedAt, pnlNetUsd: tr.pnlNetUsd, lockOn, drop })
  })

  const pnlUsd = a.equityEndUsd - stake
  const pnlPct = (pnlUsd / stake) * 100
  const quality = focusQuality({ maxCombo, wins, trades: trades.length, pnlPct })
  const grade = gradeOf(quality)
  const endGold = trades.length > 0 ? runGold(grade, effects.goldPct) : 0
  return {
    trades: trades.length,
    wins,
    maxCombo,
    points: points + focusEndPoints(pnlPct, effects.pointsPct),
    pnlUsd,
    pnlPct,
    quality,
    grade,
    runGold: endGold,
    pouchGold,
    gold: Math.round((endGold + pouchGold) * 100) / 100,
    drops,
    steps,
  }
}
