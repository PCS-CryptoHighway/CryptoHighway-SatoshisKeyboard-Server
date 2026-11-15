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
 *     S2-b' (2026-10-01): `SK_TERMINAL_KLAVYE_ENABLED` açıkken kaldıraç
 *     kuşanılmış `SkKeyboard`dan (`klavyeKaldiraci`); varsayılan yuva yalnız
 *     kuşanılmış klavye yokken (ya da bayrak kapalıyken) kalır.
 *
 * İmzalanan kayıt DEFTERDEN kurulur (`imzaliKayit`): para tamsayı cent
 * hareket eder, kayıt da o cent'leri taşır. İstemci DTO'daki sayılarla
 * `canonicalTrade` metnini AYNEN kurar ve imzayı doğrular.
 *
 * ⚠ SAF KURAL DOSYASI: `prisma`/`express` yok, saat yok.
 */
import type { Market, MarketId } from '../sk-cekirdek/sk.config'
import { displayName, leverageOf, type Mode, type Tier } from '../sk-klavye/keyboard.rules'
import { markPosition, openPosition, type ClosedTrade, type CloseReason, type CostBreakdown, type Position, type Side } from '../sk-piyasa/perps.rules'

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

// ── S2-b' (2026-10-01) · kuşanılmış klavye terminale bağlanır ─────────────────
// M2 notu :84 G3 ("SK açılışında kuşanılmış klavye kaldıracı (leverageOf) —
// M1-D'nin 'M2'ye kadar Standard varsayılan' satırı kapanır"). Kaldıraç
// ekipmandır (ⓘ terminal.leverage): istemci göndermez, sunucu kuşanılmış
// `SkKeyboard`dan okur. Kuşanılmış klavye yoksa (ya da `SK_TERMINAL_KLAVYE_ENABLED`
// kapalıysa) K3'ün varsayılan yuvası aynen: Standard +0, 1,0×.

/** Terminalin gördüğü klavye (saf; Prisma satırından servis kurar). */
export type TerminalKlavyesi = {
  id: string
  tier: Tier
  plus: number
  serial: number
  legend: boolean
  /** Deneme klavyesinin bitişi (ms); kalıcı klavyede null. */
  trialEndsAt: number | null
}

/** Pozisyonun kaldıracı: kuşanılmış klavyenin `leverageOf(tier, plus)`ı; yoksa K3 (1,0×). */
export function klavyeKaldiraci(kb: Pick<TerminalKlavyesi, 'tier' | 'plus'> | null): number {
  return kb ? leverageOf(kb.tier, kb.plus) : FUN_KALDIRACI
}

/** Kotasyonun ve tahtanın klavye özeti. `id: null` = varsayılan yuva (bir `SkKeyboard` değil). */
export type KlavyeOzeti = {
  id: string | null
  name: string
  tier: Tier
  plus: number
  leverage: number
  serial: number | null
  legend: boolean
  trialEndsAt: string | null
}

export function klavyeOzeti(kb: TerminalKlavyesi | null): KlavyeOzeti {
  if (!kb) {
    return { id: null, name: displayName({ tier: 'standard', plus: 0 }), tier: 'standard', plus: 0, leverage: FUN_KALDIRACI, serial: null, legend: false, trialEndsAt: null }
  }
  return {
    id: kb.id,
    name: displayName(kb),
    tier: kb.tier,
    plus: kb.plus,
    leverage: klavyeKaldiraci(kb),
    serial: kb.serial,
    legend: kb.legend,
    trialEndsAt: kb.trialEndsAt == null ? null : new Date(kb.trialEndsAt).toISOString(),
  }
}

/**
 * Prototip `OrderPanel.tsx:91-94` · `store.ts:862` ("Trial keyboards stay in
 * Play"): deneme klavyesiyle Ranked'e girilmez. Ranked kapalıyken de (K2) ÖNCE
 * bu sorulur — prototipin sırası; deneme oyuncusuna doğru sebep söylenir.
 */
export function modKlavyeSorunu(mode: TerminalModu, kb: Pick<TerminalKlavyesi, 'trialEndsAt'> | null): 'TRIAL_IN_RANKED' | null {
  return mode === 'ranked' && kb != null && kb.trialEndsAt != null ? 'TRIAL_IN_RANKED' : null
}

/**
 * KARAR 161 (a) — kotasyonun çıkış kayması tahmini (`exitSlippageUsd`): bu
 * kotasyonla açılan pozisyon ŞİMDİKİ mark'ta kapansaydı kapanışın yazacağı
 * çıkış kayması. Kural kapanışın kendisidir, kopya formül yok: pozisyon
 * `openPosition`la kurulur (aynı bp, aynı giriş), çıkış fiyatı `markPosition`dan;
 * tutar `closePosition`daki çıkış payı `qty × |fiyat − çıkış fiyatı|`
 * (`perps.rules.ts` closePosition). Kapanışta fiyat etkisi yoktur (yalnız
 * açılışta). Tahmindir: gerçek çıkış kayması kapanış anındaki mark'la doğar.
 */
export function cikisKaymasiTahminiUsd(market: Market, side: Side, margin: number, leverage: number, markPrice: number): number {
  const pos = openPosition({ id: '', market, side, margin, leverage, markPrice, now: 0, keyboardId: VARSAYILAN_KLAVYE })
  return pos.qty * Math.abs(markPrice - markPosition(pos, markPrice, 0).exitPrice)
}

// ── S2-b' · Fun tahtası gerçeği (prototip `BoardPanel.tsx:36-51, 120-198`) ────
// Satır oyuncunun ŞU AN tuttuğu pozisyonu taşır (piyasa · yön · giriş ·
// kaldıraç · kademe+plus · yaş · PnL%) ya da 'flat'. M1-D'nin "o gün son
// kapanan sembol" anlamı KALKTI (`DENETIM-EKSILTME` fake_data/high).
// Gizlilik (prototip `craftPrivacy`): `hideLive` → satır canlı pozisyonun
// HİÇBİR alanını taşımaz ('hidden'; flat mı açık mı da söylenmez);
// `blockCopy` → pozisyon görünür, kopya ucu 409.

export type TahtaHali = 'live' | 'flat' | 'hidden'

export type TahtaPozisyonu = {
  marketId: MarketId
  side: Side
  entryPrice: number
  leverage: number
  keyboard: { tier: Tier; plus: number; name: string }
  openedAt: string
  ageMs: number
  /** Canlı tikle işaretlenmiş net PnL %; fiyat OFFLINE ise null (uydurulmaz). */
  pnlPct: number | null
}

export type TahtaCanli = {
  state: TahtaHali
  marketId: MarketId | null
  side: Side | null
  position: TahtaPozisyonu | null
  copyable: boolean
}

export type Gizlilik = { hideLive: boolean; blockCopy: boolean }
export const GIZLILIK_YOK: Gizlilik = { hideLive: false, blockCopy: false }

/**
 * Bir tahta satırının canlı kısmı. `pos` oyuncunun en son açtığı Fun
 * pozisyonu (yoksa null); `klavye` o pozisyonun klavyesi (null = varsayılan
 * yuva); `fiyat` piyasanın taze tiki (yoksa null → PnL null).
 */
export function tahtaCanli(
  g: Gizlilik,
  pos: Position | null,
  klavye: Pick<TerminalKlavyesi, 'tier' | 'plus' | 'legend'> | null,
  fiyat: number | null,
  now: number,
): TahtaCanli {
  if (g.hideLive) return { state: 'hidden', marketId: null, side: null, position: null, copyable: false }
  if (!pos) return { state: 'flat', marketId: null, side: null, position: null, copyable: false }
  const kb = klavye ?? { tier: 'standard' as Tier, plus: 0, legend: false }
  return {
    state: 'live',
    marketId: pos.marketId,
    side: pos.side,
    position: {
      marketId: pos.marketId,
      side: pos.side,
      entryPrice: pos.entryPrice,
      leverage: pos.leverage,
      keyboard: { tier: kb.tier, plus: kb.plus, name: displayName(kb) },
      openedAt: new Date(pos.openedAt).toISOString(),
      ageMs: Math.max(0, now - pos.openedAt),
      pnlPct: fiyat == null ? null : markPosition(pos, fiyat, now).pnlPct,
    },
    copyable: !g.blockCopy,
  }
}

/** Kopya kararı (prototip `BoardPanel.tsx:100-107`: yalnız piyasa + yön kopyalanır; kaldıraç kopyalayanın klavyesinden). */
export type KopyaSorunu = 'COPY_BLOCKED' | 'NOTHING_TO_COPY'
export function kopyaSorunu(c: TahtaCanli): KopyaSorunu | null {
  if (c.state === 'hidden' || (c.state === 'live' && !c.copyable)) return 'COPY_BLOCKED'
  if (c.state !== 'live') return 'NOTHING_TO_COPY'
  return null
}

// ── S2-b' · deneme bitince kapanış zamanı (prototip `engine.ts:203-230`) ──────
/**
 * Deneme klavyesindeki açık pozisyon deneme BİTTİĞİ AN kapanır: fiyat o anın
 * tikidir ve kapanış saati bitiş anıdır (strike zamanlayıcısıyla aynı kural:
 * kim ne zaman işlerse işlesin aynı sonuç). O an ölçülemediyse (besleme
 * kapalıydı) ilk canlı fiyat beklenir (prototip `waiting`) — kapanış saati o
 * an olur; yedek fiyat YOK. Açılıştan önceki bir saat yazılmaz.
 */
export function denemeKapanisAni(bitis: number, openedAt: number): number {
  return Math.max(bitis, openedAt)
}

// ── S2-b' · First Strike imzalı kayda girer (prototip `TradeHistory.tsx:10-18, 74`) ──
/**
 * Sonuçlanan strike'ın kaydı — terminalle AYNI kanon (V2) ve aynı imza.
 * ÜCRET AFFI YOK (orkestra KARARI 2026-09-25, DERSLER KARAR 3 + 10): strike
 * gerçek maliyetle hesaplandı, kayıt da `waived=false` ve gerçek `costs`
 * taşır. "gifted" bir İMZA alanı değil, ödeyenin adıdır: strike'ın teminatı
 * ve dolayısıyla maliyetleri cüzdandan değil uyanışın hediyesinden çıktı
 * (strike MAIN'e dokunmaz) — DTO `costsGifted: true` taşır.
 * `payout` = teminat + net (strike satırında ayrı ödeme sütunu yok; net zaten
 * `ödeme − teminat`tır). Sayılar satırdan okunur, kanon onlardan kurulur.
 */
export type StrikeDefteri = {
  id: string
  position: Position
  closedAt: number
  reason: CloseReason
  exitPrice: number
  pnlNet: number
  pnlPct: number
  costs: CostBreakdown
}

export function strikeKaydi(s: StrikeDefteri): ClosedTrade {
  const p = s.position
  if (p.waived) throw new Error('SK strike rows are never waived (KARAR 3)')
  return {
    id: s.id,
    marketId: p.marketId,
    side: p.side,
    leverage: p.leverage,
    margin: p.margin,
    size: p.size,
    entryPrice: p.entryPrice,
    exitPrice: s.exitPrice,
    openedAt: p.openedAt,
    closedAt: s.closedAt,
    reason: s.reason,
    keyboardId: '',
    mode: 'play',
    waived: false,
    payout: p.margin + s.pnlNet,
    pnlNet: s.pnlNet,
    pnlPct: s.pnlPct,
    costs: s.costs,
    giftedCosts: 0,
  }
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

/**
 * KARAR 10 karnesi: brüt → maliyet → net; hareket ve başa baş.
 *
 * Brüt FİYATLARDAN kurulur (KARAR 160 b): yön × adet × (closeMark − markAtOpen),
 * adet = size ÷ entryPrice (`satirdanPozisyon`un `qty`si). Kayma ayrı maliyet
 * satırındadır (mark → mark; `movePct` ile aynı eksen). Yuvarlanmış netten
 * türetilmez: alt-cent işlemde işaret yanlış çıkardı ($1 LONG gerçek −0,0019,
 * eski formül +0,0022).
 * Tutarlılık: brüt − maliyetler = ödemeden ÖNCEKİ değer − teminat. Yuvarlamayı
 * NET taşır (ödeme cent'e aşağı, KARAR 160 a) ⇒ 0 ≤ (brüt − maliyetler) − net
 * < 1 cent. İstisna: likidasyonda ödeme 0 (kalan equity el konur) ve equity
 * < 0'da ödeme 0'a kırpılır; fark o zaman yuvarlama değil, o kuraldır.
 */
export function karne(t: ClosedTrade, markAtOpen: number, closeMark: number) {
  const yon = t.side === 'long' ? 1 : -1
  return {
    gross: yon * (t.size / t.entryPrice) * (closeMark - markAtOpen),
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
