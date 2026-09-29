/**
 * SK Merge Fall — tam replay (M4 · S5-b, 2026-09-29; `M4-MIMARI-NOTU.md` §2.2 · §4.2 · §4.5 · §7).
 *
 * İstemci yalnız HAMLE DEFTERİ yollar: `[{ i, col }]` — i. tuş kapağının
 * bırakıldığı sütun. Sunucu tahtayı `sk-arena/merge-fall.rules.ts` ile
 * (prototipten AYNEN; burada okunur, değiştirilmez) baştan kurar; skor,
 * zincir, en yüksek kademe, PAL sayısı ve kozmetik drop adayları sunucunundur.
 * İstemcinin skor/olay/hız iddiası okunmaz.
 *
 * Prototip paritesi (`sk-prototype/src/screens/MergeFall.tsx`):
 *   · i. kapağın kademesi `spawnTier(seed, i)` (ilk kapak i = 0), kimliği i + 1.
 *   · kapak `dropKeycap` ile bırakılır; `placed:false` = kutu taştı → oyun biter.
 *   · `highest` hem bırakılan kapağın hem birleşmenin kademesiyle büyür.
 *   · toTier ≥ 2 her birleşme bir drop adayıdır (sıra no = dropIndex, 0'dan);
 *     ilk drop'u hiç olmamış oyuncuda ilk aday garantidir (`mfDropRoll`).
 *   · PAL (tepe kademe) doğunca oyun 2,6 sn durur (ekran sabiti; süre sınırında).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma`/`express` ithal etmez, saati okumaz
 *   (`tools/nobet/sk_saf_kural_guard.py`). Zaman argümanla gelir.
 */

import type { Rarity } from '../sk-klavye/cosmetics.rules'
import { MF, PAL_TIER, dropKeycap, emptyCells, fallMsPerRow, mfDropRoll, mfGold, rangePct, spawnTier, type MfEvent, type MfTile } from '../sk-arena/merge-fall.rules'

export type MfMove = { i: number; col: number }

/** Defter reddi — oyun VOID olur, ödül yazılmaz. `at` = reddedilen hamlenin sırası. */
export type MfVoidReason = 'MOVE_OUT_OF_ORDER' | 'MOVE_OUT_OF_COLUMNS' | 'MOVE_AFTER_OVERFLOW'

export type MfDropCandidate = { index: number; tier: number }

export type MfReplay =
  | {
      ok: true
      score: number
      merges: number
      chainMax: number
      tierMax: number
      pals: number
      /** Bırakılan kapak sayısı (taşan son kapak dâhil). */
      keycaps: number
      /** Son kapak kutuyu taşırdı (oyun kendi sonuna geldi). false = oyuncu bıraktı. */
      overflow: boolean
      events: MfEvent[]
      dropCandidates: MfDropCandidate[]
      cells: (MfTile | null)[]
    }
  | { ok: false; reason: MfVoidReason; at: number }

/** Tohum + hamle defteri → sunucunun tahtası. Aynı girdi = aynı çıktı. */
export function mfReplay(seed: number, moves: readonly MfMove[]): MfReplay {
  let cells = emptyCells()
  const events: MfEvent[] = []
  const dropCandidates: MfDropCandidate[] = []
  let score = 0
  let chainMax = 0
  let tierMax = 0
  let pals = 0
  let overflow = false
  for (let k = 0; k < moves.length; k++) {
    const m = moves[k]!
    if (overflow) return { ok: false, reason: 'MOVE_AFTER_OVERFLOW', at: k }
    if (m.i !== k) return { ok: false, reason: 'MOVE_OUT_OF_ORDER', at: k }
    if (!Number.isInteger(m.col) || m.col < 0 || m.col >= MF.cols) return { ok: false, reason: 'MOVE_OUT_OF_COLUMNS', at: k }
    const tier = spawnTier(seed, k)
    const r = dropKeycap(cells, m.col, { id: k + 1, tier })
    if (!r.placed) {
      overflow = true
      continue
    }
    cells = r.cells
    tierMax = Math.max(tierMax, tier)
    for (const e of r.events) {
      events.push(e)
      score += e.points
      chainMax = Math.max(chainMax, e.chain)
      tierMax = Math.max(tierMax, e.toTier)
      if (e.toTier >= 2) dropCandidates.push({ index: dropCandidates.length, tier: e.toTier })
      if (e.toTier === PAL_TIER) pals += 1
    }
  }
  return { ok: true, score, merges: events.length, chainMax, tierMax, pals, keycaps: moves.length, overflow, events, dropCandidates, cells }
}

export type MfDrop = { index: number; tier: number; rarity: Rarity; pickBps: number }

/**
 * Drop zarları — prototip `mergeFallDrop` sırası: ilk drop'u olmamış oyuncuda
 * ilk aday garantidir, bir drop çıkınca garanti kalkar. Zar tohumu oyunun
 * tohum METNİ + oyun kimliği (prototipte dünya tohumu + oyun kimliği).
 */
export function mfDrops(args: { seed: string; gameId: string; candidates: readonly MfDropCandidate[]; firstDropDone: boolean }): MfDrop[] {
  const out: MfDrop[] = []
  let firstDone = args.firstDropDone
  for (const c of args.candidates) {
    const roll = mfDropRoll({ seed: args.seed, gameId: args.gameId, index: c.index, tier: c.tier, guaranteed: !firstDone && c.tier >= 2 })
    if (!roll) continue
    firstDone = true
    out.push({ index: c.index, tier: c.tier, rarity: roll.rarity, pickBps: roll.pickBps })
  }
  return out
}

/** Oyunun gold'u — prototip `finishMergeFall` (`mfGold`, tavan 25). */
export const mfGameGold = (score: number) => mfGold(score)

// ── Süre sınırı: sunucunun kendi BTC örnekleriyle ────────────────────────────

/** PAL doğunca ekranın durduğu süre (prototip `MergeFall.tsx` `pausedUntil = now + 2_600`). */
export const MF_PAL_PAUSE_MS = 2_600
/** Bir kapağın en çok adımı: -1. satırdan dibe (rows) + kilit adımı. */
export const MF_STEPS_PER_KEYCAP = MF.rows + 1
/** En sakin piyasanın satır süresi — ölçülemeyen saniyede bu varsayılır (oyuncu lehine). */
export const MF_SLOWEST_FALL_MS = fallMsPerRow(0)
/** İki örnek arası bundan uzunsa piyasa OFFLINE sayılır (strike/terminal `TAZE_MS` ile aynı sayı). */
export const MF_OFFLINE_GAP_MS = 5_000
/** Ağ + ekran payı: başlangıç yanıtı ile ilk kapak, son kapak ile finish isteği arası. */
export const MF_SLACK_MS = 15_000

export type MfSample = { t: number; price: number }

export type MfSpeed = {
  /** Oyun penceresinde ölçülen en yüksek 1 dk aralığı (%); ölçüm yoksa null. */
  volPctMax: number | null
  /** Ölçülen en hızlı / en yavaş satır süresi (ms); ölçüm yoksa null. */
  fallMsMin: number | null
  fallMsMax: number | null
  /** Oyun penceresinde fiyatın olmadığı (OFFLINE ya da ölçülemeyen) süre. */
  offlineMs: number
  /** Örnek sayısı (pencere ± 60 sn). */
  samples: number
}

/**
 * Oyun penceresinin hız özeti — her saniye `rangePct` → `fallMsPerRow`
 * (istemcinin `useBtcFall`'ı ile aynı). Fiyatsız saniye hıza katılmaz,
 * `offlineMs`e yazılır (istemci o arada durur; §4.5).
 */
export function mfSpeed(samples: readonly MfSample[], startedAt: number, finishedAt: number): MfSpeed {
  const s = [...samples].sort((a, b) => a.t - b.t)
  let volPctMax: number | null = null
  let fallMsMin: number | null = null
  let fallMsMax: number | null = null
  let offlineMs = 0
  let j = 0
  let last: number | null = null
  for (let t = startedAt; t <= finishedAt; t += 1_000) {
    while (j < s.length && s[j]!.t <= t) last = s[j++]!.t
    if (last == null || t - last > MF_OFFLINE_GAP_MS) {
      offlineMs += Math.min(1_000, finishedAt - t)
      continue
    }
    const v = rangePct(s, t)
    const f = fallMsPerRow(v)
    volPctMax = volPctMax == null ? v : Math.max(volPctMax, v)
    fallMsMin = fallMsMin == null ? f : Math.min(fallMsMin, f)
    fallMsMax = fallMsMax == null ? f : Math.max(fallMsMax, f)
  }
  return { volPctMax, fallMsMin, fallMsMax, offlineMs, samples: s.length }
}

/**
 * Bir oyunun gerçekte sürebileceği en uzun süre: her kapak en yavaş ölçülen
 * hızla dibe iner (oyuncu hiç hızlandırmasa bile kilitlenir) + PAL duraklamaları
 * + OFFLINE süre + pay. Ölçüm yoksa en sakin hız varsayılır — belirsizlik
 * oyuncunun aleyhine yorumlanmaz. Bunu aşan oyun çevrim dışı hesaplanmış
 * sayılır (VOID `TOO_SLOW`).
 */
export function mfMaxDurationMs(args: { keycaps: number; pals: number; speed: MfSpeed }): number {
  const perRow = args.speed.fallMsMax ?? MF_SLOWEST_FALL_MS
  return args.keycaps * MF_STEPS_PER_KEYCAP * perRow + args.pals * MF_PAL_PAUSE_MS + args.speed.offlineMs + MF_SLACK_MS
}
