/**
 * Terminalin saf kuralları — kaldıraç kaynağı, batarya, tetik denetimi,
 * imzalanan kayıt (M1-D S1-b.2, 2026-09-27; not §3.5 · §3.6 · §4.2)
 *
 * Kararlar (KARAR 16, derslerden; kaynaklar `DURUM.md` › "K1–K4 KARARLARI"):
 *   · K1 — Fun bataryası `max(1, floor(kaldıraç))` gold: kesirli kaldıraç
 *     AŞAĞI yuvarlanır (fazla tahsil yok); kotasyondaki sayı = düşülen sayı.
 *   · K2 — Ranked'ın H2O'su sunucuda yok ⇒ Ranked açılmaz (409
 *     `RANKED_NOT_OPEN`, servis). Bu dosya Ranked bataryasını HESAPLAMAZ.
 *   · K3 — SK klavyesi M2'ye kadar sunucuda yok ⇒ Fun kaldıracı Standard +0
 *     (1,0×); deneme Paragon yok. Klavye başına tek açık ⇒ tek varsayılan yuva.
 *
 * İmzalanan kayıt DEFTERDEN kurulur (`imzaliKayit`): para tamsayı cent
 * hareket eder, kayıt da o cent'leri taşır. İstemci DTO'daki sayılarla
 * `canonicalTrade` metnini AYNEN kurar ve imzayı doğrular.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma`/`express` yok, saat yok.
 */
import type { MarketId } from '../sk-cekirdek/sk.config'
import { leverageOf, type Mode } from '../sk-klavye/keyboard.rules'
import type { ClosedTrade, CloseReason, CostBreakdown, Side } from '../sk-piyasa/perps.rules'

export const TERMINAL_PAZARLARI: readonly MarketId[] = ['BTC', 'ETH', 'SOL', 'JUP']
export const TERMINAL_TARAFLARI = ['long', 'short'] as const
export const TERMINAL_MODLARI = ['fun', 'ranked'] as const
export type TerminalModu = (typeof TERMINAL_MODLARI)[number]

/** K3 — Fun kaldıracı: Standard +0. Sunucu sabiti; istemci kaldıraç göndermez. */
export const FUN_KALDIRACI = leverageOf('standard', 0)

/** K3 — M2'ye kadar tek klavye yuvası. DB'de `ActiveMission.keyboardRef` null
 *  (M2 G3 FK'si `SkKeyboard.id`e bağlar; eşleme `terminal.adapter` › `klavyeRefi`). */
export const VARSAYILAN_KLAVYE = 'std-default'

export type Batarya = { gold: number; h2o: number; networkFeeH2o: number }

/** K1 — Fun: kaldıraç × 1 gold, kesir AŞAĞI, en az 1. H2O yok. */
export function funBataryasi(leverage: number): Batarya {
  return { gold: Math.max(1, Math.floor(leverage + 1e-9)), h2o: 0, networkFeeH2o: 0 }
}

export type TetikAlani = 'tp' | 'sl' | 'trailPct'

/**
 * Prototipin `triggerProblem`i (`screens/terminal/OrderPanel.tsx:23`) +
 * trailing: TP long'da fiyatın ÜSTÜ, short'ta ALTI; SL tersi; trail yüzdesi
 * (0, 100) — %100'lük bir long trail'i sıfırın altında durur, hiç tetiklenmez.
 * Sorunlu İLK alan döner; hepsi geçerliyse null.
 */
export function tetikSorunu(
  side: Side,
  price: number,
  tp: number | null,
  sl: number | null,
  trailPct: number | null,
): TetikAlani | null {
  const long = side === 'long'
  if (tp != null && (!(tp > 0) || (long ? tp <= price : tp >= price))) return 'tp'
  if (sl != null && (!(sl > 0) || (long ? sl >= price : sl <= price))) return 'sl'
  if (trailPct != null && !(trailPct > 0 && trailPct < 100)) return 'trailPct'
  return null
}

/** Defterdeki kapanış değerleri ($; cent ya da alt-cent, satırdan okunmuş). */
export type DefterKapanisi = {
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
  mode: Mode
  payout: number
  costs: Omit<CostBreakdown, 'total'>
}

const yuvarla = (x: number, basamak: number) => {
  const k = 10 ** basamak
  return Math.round(x * k) / k
}

/**
 * İmzalanan kayıt. `pnlNet` = ödeme − teminat (ikisi de tamsayı cent ⇒ cent);
 * `costs.total` 8 ondalık (kanon `toFixed(8)` yazar). DTO bu nesnenin
 * sayılarını AYNEN taşır, istemci kanonu onlardan kurar.
 */
export function imzaliKayit(d: DefterKapanisi): ClosedTrade {
  const pnlNet = yuvarla(d.payout - d.margin, 2)
  const c = d.costs
  return {
    id: d.id,
    marketId: d.marketId,
    side: d.side,
    leverage: d.leverage,
    margin: d.margin,
    size: d.size,
    entryPrice: d.entryPrice,
    exitPrice: d.exitPrice,
    openedAt: d.openedAt,
    closedAt: d.closedAt,
    reason: d.reason,
    keyboardId: '',
    mode: d.mode,
    waived: false,
    payout: d.payout,
    pnlNet,
    pnlPct: (pnlNet / d.margin) * 100,
    costs: { ...c, total: yuvarla(c.open + c.impact + c.slippage + c.borrow + c.close, 8) },
    giftedCosts: 0,
  }
}

/** KARAR 10 karnesi: brüt → maliyet → net; hareket ve başa baş. */
export function karne(t: ClosedTrade, markAtOpen: number, closeMark: number) {
  return {
    gross: t.pnlNet + t.costs.total,
    movePct: ((closeMark - markAtOpen) / markAtOpen) * 100,
    breakEvenMovePct: (t.costs.total / t.size) * 100,
  }
}

/** Bir sonraki 00:00 UTC (prototip `cutoffUtcHour: 0`). */
export function sonrakiKesim(now: number): number {
  const d = new Date(now)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)
}

/** Bugünün 00:00 UTC'si (Fun tahtası penceresi). */
export function gunBasi(now: number): number {
  const d = new Date(now)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

/** Bu UTC ayın başı (`monthCostsUsd`). */
export function ayBasi(now: number): number {
  const d = new Date(now)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)
}
