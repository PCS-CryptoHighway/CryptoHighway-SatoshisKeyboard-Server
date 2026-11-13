/**
 * Classic/Pro açılışı SK_1 kuralıyla — SAF (S1-h30, 2026-10-01; plan §0.4 h.30 ·
 * `M1D-MIMARI-NOTU.md` §3.2 "her yeni açılış SK_1 (SK ucu da, Classic'in
 * `/processing-queue`'su da)" · §3.5 "kaldıraç kaynağı Classic'te bugünkü
 * `keyboardLevel + 1`, motor kaynağı sorgulamaz")
 * ══════════════════════════════════════════════════════════════════════════
 *
 *  · TEK KURAL SETİ: Classic'in açtığı pozisyon terminalinkiyle AYNI motordan
 *    geçer (`perps.rules` › `openPosition`): %0,1 açılış/kapanış (KARAR 3,
 *    UCGHJ635), etki, kayma, saatlik ödünç; trailing var, harvest yok.
 *  · KALDIRAÇ girdidir: Classic klavyesinin `keyboardLevel + 1`'i (deneme
 *    hakkı varsa onunki). Motor kaynağını sorgulamaz.
 *  · PAZAR eşlemesi (Classic sembolü → SK pazarı, CH_13 dar istisnası)
 *    `terminal.klasik.pazar.ts`'tedir: Pro listesi `sk-*` çemberinin dışında
 *    (`market/coin-kapsami`) ve saf kural dosyası onu ithal edemez.
 *  · DOĞARKEN LİKİT POZİSYON AÇILMAZ: maliyetler teminatı yiyorsa ya da açılış
 *    fiyatında özsermaye bakım eşiğindeyse (ilk canlı tikte likidasyon) açılış
 *    422 `MARGIN_TOO_SMALL` — oyuncuya o kaldıraçla taşınabilecek en büyük
 *    kaldıraç söylenir. Ücret yumuşatılmaz (DERSLER KARAR 10); imkânsız işlem
 *    "açıldı" diye gösterilmez.
 *
 * ⚠ SAF: `prisma`/`express` ithal etmez (`sk_saf_kural_guard`). Saat dışarıdan.
 */
import type { Market } from '../sk-cekirdek/sk.config'
import { MAINTENANCE_RATE, markPosition, openPosition, quote, type Position, type Side } from '../sk-piyasa/perps.rules'
import { pozisyondanSatir, satirdanPozisyon, type TerminalSatiri } from './terminal.adapter'
import { VARSAYILAN_KLAVYE, tetikSorunu } from './terminal.rules'

/** Açılış fiyatında özsermaye bakım eşiğinde mi (ilk canlı tik likide ederdi). */
export function dogarkenLikit(pos: Position, now: number): boolean {
  if (!(pos.collateral > 0)) return true
  return markPosition(pos, pos.markAtOpen, now).equity <= pos.size * MAINTENANCE_RATE
}

function tasinabilir(market: Market, side: Side, margin: number, leverage: number, markPrice: number): boolean {
  const q = quote(market, side, margin, leverage, markPrice)
  if (!(q.collateral > 0)) return false
  // Açılış anı (borç 0): kapanış ücreti + çıkış kayması sonrası özsermaye bakımın üstünde mi.
  const pos = openPosition({ id: '', market, side, margin, leverage, markPrice, now: 0, keyboardId: VARSAYILAN_KLAVYE })
  return !dogarkenLikit(pos, 0)
}

/**
 * Bu teminatla taşınabilen en büyük TAMSAYI kaldıraç (≤ `tavan`); 1× bile
 * taşınamıyorsa 0. Maliyetler kaldıraçla tekdüze büyür ⇒ ikili arama.
 */
export function azamiKaldirac(market: Market, side: Side, margin: number, markPrice: number, tavan: number): number {
  if (!tasinabilir(market, side, margin, 1, markPrice)) return 0
  let alt = 1
  let ust = Math.max(1, Math.floor(tavan))
  if (tasinabilir(market, side, margin, ust, markPrice)) return ust
  while (ust - alt > 1) {
    const orta = Math.floor((alt + ust) / 2)
    if (tasinabilir(market, side, margin, orta, markPrice)) alt = orta
    else ust = orta
  }
  return alt
}

export type KlasikAcilisGirdisi = {
  id: string
  market: Market
  side: Side
  /** Sanal $ (baseEnergy P1X / 100). */
  margin: number
  /** Classic klavyesinin `keyboardLevel + 1`'i (ya da deneme hakkı). */
  leverage: number
  markPrice: number
  now: number
  trailPct: number | null
}

export type KlasikAcilisSonucu =
  | { ok: true; pos: Position }
  | { ok: false; kod: 'TRIGGER_INVALID'; field: 'trailPct' }
  | { ok: false; kod: 'MARGIN_TOO_SMALL'; azamiKaldirac: number }

/** Classic açılışının SK_1 pozisyonu (yan etki yok). */
export function klasikAcilis(a: KlasikAcilisGirdisi): KlasikAcilisSonucu {
  if (tetikSorunu(a.side, a.markPrice, null, null, a.trailPct) === 'trailPct') {
    return { ok: false, kod: 'TRIGGER_INVALID', field: 'trailPct' }
  }
  const pos = openPosition({
    id: a.id,
    market: a.market,
    side: a.side,
    margin: a.margin,
    leverage: a.leverage,
    markPrice: a.markPrice,
    now: a.now,
    keyboardId: VARSAYILAN_KLAVYE,
    mode: 'play',
    tp: null,
    sl: null,
    trailPct: a.trailPct,
  })
  if (dogarkenLikit(pos, a.now)) {
    return {
      ok: false,
      kod: 'MARGIN_TOO_SMALL',
      azamiKaldirac: azamiKaldirac(a.market, a.side, a.margin, a.markPrice, a.leverage),
    }
  }
  return { ok: true, pos }
}

/**
 * Classic açılış satırının SK_1 alanları. Terminal satırından farkı: `skMode`
 * null (Classic Fun/Ranked değildir, §3.2), SK klavyesi yok (`keyboardRef`
 * null), `clientKey` yok (emir başına tek pozisyonu `@@unique(orderId)` tutar).
 */
export function klasikSatiri(pos: Position, market: Market) {
  return { ...pozisyondanSatir(pos, market, ''), skMode: null, keyboardRef: null, clientKey: null }
}

/**
 * SK_1 satırının likidasyon fiyatı (terminal `PositionDTO.liqPrice` ile aynı
 * formül: `markPosition(…).liqPrice`, ödünç `now`a kadar işler). Classic
 * DTO'su ve TP/SL bandı bunu okur — CH_13'ün `E × (1 ∓ 1/L)`'si SK_1'e
 * uygulanmaz (maliyetler likidasyonu yaklaştırır).
 */
export function sk1LikidasyonFiyati(r: TerminalSatiri, now: number): number {
  const p = satirdanPozisyon(r)
  return markPosition(p, p.entryPrice, now).liqPrice
}

/** SK_1 satırının o fiyattaki net PnL'i (P1X; Classic listesinin `pnlUsd`'si). */
export function sk1NetP1x(r: TerminalSatiri, price: number, now: number): number {
  return sk1NetP1xPozisyon(satirdanPozisyon(r), price, now)
}

/**
 * Aynı net PnL, satırdan kurulmuş pozisyondan (X165 · KARAR 153): gözcünün canlı
 * `pcs:update` yayını ve liste yanıtı TEK formülden — iki yerde ayrı yazılmaz.
 */
export function sk1NetP1xPozisyon(pos: Position, price: number, now: number): number {
  return Math.round(markPosition(pos, price, now).pnlNet * 100 * 100) / 100
}
