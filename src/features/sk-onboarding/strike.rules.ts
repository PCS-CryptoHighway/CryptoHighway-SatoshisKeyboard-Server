/**
 * İlk strike'ın kuralı (M1-C · uyanış, 2026-09-25)
 *
 * Kaynak: `sk-prototype/src/screens/onboarding/StrikeStage.tsx` +
 * `config/demo-params.ts` › `firstStrike` (sunucuda `sk.config.ts` › DEMO).
 * Pozisyon matematiği `sk-piyasa/perps.rules.ts`in KENDİSİ; burada yalnız
 * strike'a özgü sabitler, ücret kuralı, sonuç dökümü ve alan (field) var.
 *
 * ── ÜCRET AFFI YOK (orkestra KARARI 2026-09-25) ─────────────────────────────
 * Prototip ilk strike'ı `waived: true` açıyordu: ücret, kayma, borç
 * "hediye", oyuncu çıplak hareketi görüyordu. Kaldırıldı:
 *   · `DERSLER.md` KARAR 3 — tek kural, %0,1 sanal ücret, HER dolumda
 *     (giriş ve çıkış ayrı ayrı).
 *   · plan §0.4 h.30 — tek defter + tek kural seti (SK: %0,1).
 *   · `DERSLER.md` KARAR 10 — dersler gerçeği yumuşatmaz: ücret kârı
 *     yiyorsa oyuncu bunu ilk dakikada YAŞAR. Öğretmenin yolu ayarı değil
 *     geri bildirimi derinleştirmek ⇒ sonuç brüt → ücret → net + başa baş
 *     hareketi + piyasanın gerçek hareketiyle döner (`sonucDokumu`).
 * Ücret tablosu (`sk.config` › `MARKETS`) M1-D S1-a'da (2026-09-27) KARAR 3'e
 *   geçti (`UCGHJ635`); strike'ın ayrı pazarı kalktı, `STRIKE_PAZARI` artık
 *   tablonun BTC satırıdır. `SK_UCRET_BPS` tablonun yanında yaşar, buradan
 *   yeniden ihraç edilir (ithal yolları kırılmasın).
 *
 * ⚠ SAF KURAL DOSYASI: `prisma`/`express` yok, saat dışarıdan
 *   (`tools/nobet/sk_saf_kural_guard.py`).
 */

import { DEMO, MARKET_BY_ID, SK_UCRET_BPS, type Market } from '../sk-cekirdek/sk.config'
import { leverageOf } from '../sk-klavye/keyboard.rules'
import { closePosition, markPosition, openPosition, type CloseReason, type ClosedTrade, type Position, type Side } from '../sk-piyasa/perps.rules'

/** DERSLER KARAR 3: her dolumda dolum tutarının %0,1'i (tablo: `sk.config`). */
export { SK_UCRET_BPS }

/** Strike'ın pazarı: canlı BTC, tablonun kendi satırı (ücret KARAR 3). */
export const STRIKE_PAZARI: Market = MARKET_BY_ID[DEMO.firstStrike.market as 'BTC']

export const STRIKE_MARJ = DEMO.firstStrike.margin
export const STRIKE_SURE_MS = DEMO.firstStrike.durationMs
/** Deneme klavyesi Paragon +30 ⇒ 5,0× (`leverageOf`). */
export const STRIKE_KALDIRAC = leverageOf(DEMO.firstStrike.trial.tier as 'paragon', DEMO.firstStrike.trial.plus)
/** Prototip: yarım sentin altı "düz" sayılır, kazanç değildir. */
export const DUZ_USD = 0.005
/**
 * İlk strike gold'u — prototip önerisi (`firstStrike.rewardGold`). DERSLER
 * KARAR 4: gold miktarları sezon ekonomisiyle tek tabloda kesinleşir; o gün
 * bu iki sayı tablodan okunur. Yalnız HESABIN İLK sonuçlanan strike'ı öder
 * ("revenge" gold getirmez; prototip `firstStrikeRewarded`).
 */
export const STRIKE_GOLD = DEMO.firstStrike.rewardGold

export const STRIKE_TARAFLARI = ['long', 'short'] as const satisfies readonly Side[]

export function strikeAc(a: { id: string; side: Side; markPrice: number; now: number }): Position {
  return openPosition({
    id: a.id,
    market: STRIKE_PAZARI,
    side: a.side,
    margin: STRIKE_MARJ,
    leverage: STRIKE_KALDIRAC,
    markPrice: a.markPrice,
    now: a.now,
    keyboardId: 'trial-paragon',
    waived: false,
  })
}

export type CanliDurum = { price: number; pnlNet: number; pnlPct: number; equity: number; liqPrice: number }

export function strikeIsaretle(pos: Position, price: number, now: number): CanliDurum {
  const m = markPosition(pos, price, now)
  return { price, pnlNet: m.pnlNet, pnlPct: m.pnlPct, equity: m.equity, liqPrice: m.liqPrice }
}

export type SonucDokumu = {
  exitPrice: number
  /** Ücret ve kaymadan önceki kâr/zarar — piyasanın oyuncuya verdiği. */
  gross: number
  costs: ClosedTrade['costs']
  pnlNet: number
  pnlPct: number
  won: boolean
  /** BTC'nin strike boyunca gerçek hareketi (açılış işaretinden kapanış işaretine). */
  movePct: number
  /** Maliyetleri karşılamak için fiyatın oyuncu yönünde gitmesi gereken yüzde. */
  breakEvenMovePct: number
  reason: CloseReason
}

/**
 * Kapanış + KARAR 10 dökümü. `gross = net + maliyetler`: net zaten her
 * maliyeti düşülmüş hâldir, döküm onu geri açar (uydurma sayı yok, aynı
 * `closePosition` çıktısı).
 */
export function strikeKapat(pos: Position, price: number, now: number, reason: CloseReason): SonucDokumu {
  const t = closePosition(pos, price, now, reason)
  return {
    exitPrice: t.exitPrice,
    gross: t.pnlNet + t.costs.total,
    costs: t.costs,
    pnlNet: t.pnlNet,
    pnlPct: t.pnlPct,
    won: t.pnlNet >= DUZ_USD,
    movePct: ((price - pos.markAtOpen) / pos.markAtOpen) * 100,
    breakEvenMovePct: (t.costs.total / pos.size) * 100,
    reason,
  }
}

/**
 * İlk strike gold'unun defter anahtarı (`EconomyMutation.idempotencyKey`).
 * Yazan `strike.service` (kapanış transaction'ı), okuyan `onboarding.service`
 * (`GET /sk/onboarding` › firstStrikeRewarded) — tek kaynak, iki ucu bağlar.
 */
export const ilkStrikeAltinAnahtari = (uid: string): string => `sk-first-strike:${uid}`

/** İlk sonuçlanan strike'a gold; sonrakiler 0. */
export function strikeGoldu(ilkMi: boolean, won: boolean): number {
  if (!ilkMi) return 0
  return won ? STRIKE_GOLD.win : STRIKE_GOLD.loss
}

// ── ALAN (field) — GERÇEK OYUNCULAR YA DA DÜRÜST BOŞ ────────────────────────
// Prototip `strikeField` alanı tohumdan ÜRETİYORDU (uydurma oyuncu, uydurma
// ad). Plan §0.3 "Kurgusal piyasa yapıcı YOK": alan yalnız öteki GERÇEK
// hesapların sonuçlanmış strike'larından kurulur; kimse yoksa boş döner.

export const ALAN_PENCERE_MS = 24 * 60 * 60_000
export const ALAN_UST_SIRA = 3

export type AlanSatiri = { handle: string; pnlPct: number }
export type Alan = {
  /** Pencerede sonuçlanmış strike'ı olan öteki oyuncu sayısı (oyuncu başına en iyi). */
  strikers: number
  windowHours: number
  /** Senin altında kalanların yüzdesi; alan boşsa null. */
  percentile: number | null
  rankAfter: number
  rankAtZero: number
  top: AlanSatiri[]
}

/**
 * `akranlar`: öteki oyuncuların penceredeki sonuçları (aynı kişi birden çok
 * kez gelebilir — oyuncu başına EN İYİSİ sayılır, bir kişi alanı
 * şişirmesin).
 */
export function strikeAlani(benimPct: number, akranlar: readonly { userId: string; handle: string; pnlPct: number }[]): Alan {
  const enIyi = new Map<string, AlanSatiri>()
  for (const a of akranlar) {
    const o = enIyi.get(a.userId)
    if (!o || a.pnlPct > o.pnlPct) enIyi.set(a.userId, { handle: a.handle, pnlPct: a.pnlPct })
  }
  const satirlar = [...enIyi.values()]
  const n = satirlar.length
  const ustte = satirlar.filter((s) => s.pnlPct > benimPct).length
  const altta = satirlar.filter((s) => s.pnlPct < benimPct).length
  const sifirUstu = satirlar.filter((s) => s.pnlPct > 0).length
  return {
    strikers: n,
    windowHours: ALAN_PENCERE_MS / 3_600_000,
    percentile: n === 0 ? null : Math.floor((altta / n) * 100),
    rankAfter: ustte + 1,
    rankAtZero: sifirUstu + 1,
    top: satirlar.sort((a, b) => b.pnlPct - a.pnlPct).slice(0, ALAN_UST_SIRA),
  }
}
