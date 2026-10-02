/**
 * `ActiveMission` satırı ↔ `perps.rules` › `Position` — PositionRules adapter
 * (M1-D S1-a, 2026-09-27; `M1D-MIMARI-NOTU.md` §3.1–3.3)
 *
 * h.30 tek defter: SK terminali YENİ tablo açmaz, 1.3'ün `ActiveMission`
 * satırlarını büyütür. Satırın hangi kural setiyle yaşadığını `rulesVersion`
 * söyler (`CH_13` = 1.3 formülü, `SK_1` = tek kural seti). Bu dosya YALNIZ
 * SK_1 satırını kurala çevirir; CH_13 satırı buraya girerse hata (iki formül
 * aynı satırda buluşmaz).
 *
 * Sütun eşlemesi (SK_1):
 *   side            long ↔ REINFORCE · short ↔ ATTACK (şema yorumu)
 *   energyP1x       size ×100          baseEnergy   margin ×100
 *   deploymentIndex giriş fiyatı       collateralP1x teminat ×100
 *   costOpenP1x · costImpactP1x · costSlipEntryP1x  açılış maliyetleri ×100
 *   feeSnapshot     açılışta dondurulan pazar parametreleri
 *   powerMultiplier kaldıracın TAMSAYI izdüşümü (1.3 istemcisi okur);
 *                   gerçek kaldıraç `size / margin` (tek ondalık, `leverageOf`)
 *   qty · deploymentIndex  ikisi de Dec(36,6): MUTLAK 6 ondalık. Kural
 *                   `qty = size / entryPrice` ister; hangisi büyükse onun
 *                   GÖRELİ hatası küçüktür ⇒ büyük olan okunur, öbürü
 *                   `size`tan türer (JUP 0,33 $'da fiyat 1,5e-6 göreli hata
 *                   taşırdı, 30.000 adetlik qty 1,7e-11 taşır)
 *   markAtOpen      sütun yok; `entryPrice / (1 ± slip)`ten türer
 *   fee (Int)       KULLANILMAZ, 0 kalır
 *
 * ⚠ SAF: `prisma`/`express` ithal etmez (tipler yapısal). Saat dışarıdan.
 */
import type { Market, MarketId } from '../sk-cekirdek/sk.config'
import type { Mode } from '../sk-klavye/keyboard.rules'
import type { Position, Side } from '../sk-piyasa/perps.rules'
import { pozisyonP1x, sayi } from './p1x'
import { VARSAYILAN_KLAVYE, type DefterKapanisi } from './terminal.rules'

export type KuralSurumu = 'CH_13' | 'SK_1'
export type SkMod = 'FUN' | 'RANKED'
export type DbYon = 'ATTACK' | 'REINFORCE'

/** Açılışta dondurulan pazar parametreleri (kural değişse pozisyon değişmez). */
export type UcretAnlik = {
  openFeeBps: number
  closeFeeBps: number
  borrowPctPerHour: number
  slippageBps: number
  impactUsdPerBps: number
}

type Ondalik = { toString(): string } | number | string

/** Adapter'ın okuduğu `ActiveMission` alanları (yapısal; Prisma satırı uyar). */
export type TerminalSatiri = {
  id: string
  symbol: string
  side: DbYon
  rulesVersion: KuralSurumu
  skMode: SkMod | null
  keyboardRef: string | null
  deploymentIndex: Ondalik
  qty: Ondalik | null
  energyP1x: Ondalik
  baseEnergy: Ondalik
  collateralP1x: Ondalik | null
  costOpenP1x: Ondalik | null
  costImpactP1x: Ondalik | null
  costSlipEntryP1x: Ondalik | null
  takeProfit: Ondalik | null
  stopLoss: Ondalik | null
  trailPct: Ondalik | null
  trailAnchor: Ondalik | null
  feeSnapshot: unknown
  openedAt: Date
}

export const yondenDb = (side: Side): DbYon => (side === 'long' ? 'REINFORCE' : 'ATTACK')
export const dbdenYon = (side: DbYon): Side => (side === 'REINFORCE' ? 'long' : 'short')

/** Fun = prototipin Play'i (kaldıraç × 1 gold) · Ranked = Craft (+ H2O). */
export const moddanSk = (mode: Mode): SkMod => (mode === 'craft' ? 'RANKED' : 'FUN')
export const skdenMod = (m: SkMod | null): Mode => (m === 'RANKED' ? 'craft' : 'play')

export function ucretAnligi(m: Market): UcretAnlik {
  return {
    openFeeBps: m.openFeeBps,
    closeFeeBps: m.closeFeeBps,
    borrowPctPerHour: m.borrowPctPerHour,
    slippageBps: m.slippageBps,
    impactUsdPerBps: m.impactUsdPerBps,
  }
}

function anlikOku(x: unknown): UcretAnlik {
  const o = (x ?? {}) as Record<string, unknown>
  const al = (k: keyof UcretAnlik): number => {
    const v = o[k]
    if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`feeSnapshot.${k} missing`)
    return v
  }
  return {
    openFeeBps: al('openFeeBps'),
    closeFeeBps: al('closeFeeBps'),
    borrowPctPerHour: al('borrowPctPerHour'),
    slippageBps: al('slippageBps'),
    impactUsdPerBps: al('impactUsdPerBps'),
  }
}

function zorunlu(x: Ondalik | null, ad: string): number {
  const n = sayi(x)
  if (n == null) throw new Error(`ActiveMission.${ad} missing on SK_1 row`)
  return n
}

/** SK_1 satırı → kuralın `Position`ı. */
export function satirdanPozisyon(r: TerminalSatiri): Position {
  if (r.rulesVersion !== 'SK_1') throw new Error(`rulesVersion ${r.rulesVersion} is not SK_1`)
  const f = anlikOku(r.feeSnapshot)
  const side = dbdenYon(r.side)
  const size = zorunlu(r.energyP1x, 'energyP1x') / 100
  const margin = zorunlu(r.baseEnergy, 'baseEnergy') / 100
  const fiyat = zorunlu(r.deploymentIndex, 'deploymentIndex')
  const adet = zorunlu(r.qty, 'qty')
  const entryPrice = fiyat >= adet ? fiyat : size / adet
  const slip = f.slippageBps / 10_000
  return {
    id: r.id,
    marketId: r.symbol as MarketId,
    side,
    leverage: Math.round((size / margin) * 10) / 10,
    margin,
    collateral: zorunlu(r.collateralP1x, 'collateralP1x') / 100,
    size,
    qty: size / entryPrice,
    entryPrice,
    markAtOpen: entryPrice / (1 + (side === 'long' ? 1 : -1) * slip),
    openedAt: r.openedAt.getTime(),
    keyboardId: r.keyboardRef ?? VARSAYILAN_KLAVYE,
    mode: skdenMod(r.skMode),
    waived: false,
    openFee: zorunlu(r.costOpenP1x, 'costOpenP1x') / 100,
    impactFee: zorunlu(r.costImpactP1x, 'costImpactP1x') / 100,
    entrySlippageUsd: zorunlu(r.costSlipEntryP1x, 'costSlipEntryP1x') / 100,
    closeFeeBps: f.closeFeeBps,
    borrowPctPerHour: f.borrowPctPerHour,
    slippageBps: f.slippageBps,
    tp: sayi(r.takeProfit),
    sl: sayi(r.stopLoss),
    trailPct: sayi(r.trailPct),
    trailAnchor: sayi(r.trailAnchor) ?? entryPrice,
  }
}

/**
 * `keyboardRef` sütunu M2'de `SkKeyboard.id`e FK'dir (M2 notu G3: "klavyesiz
 * açılışlar null kalır"). M1-D'nin varsayılan yuvası (`VARSAYILAN_KLAVYE`) bir
 * `SkKeyboard` satırı değildir → veritabanında null; SK_1 satırı okunurken
 * null yine varsayılan yuvadır. Açılış yazması ve "klavye başına tek açık"
 * sorgusu bu tek eşlemeden geçer (M2 birleşimi, 2026-09-29).
 */
export function klavyeRefi(keyboardId: string): string | null {
  return keyboardId && keyboardId !== VARSAYILAN_KLAVYE ? keyboardId : null
}

/**
 * "Klavye başına tek açık" sorgusunun yuva koşulu. Varsayılan yuva DB'de iki
 * biçimde yaşar: bugün null, M2'den önce açılmış SK_1 satırlarında (`sk-terminal`
 * göçü dev DB'ye M2'den önce girer) `'std-default'` — veri göçü yok (yalnız
 * ekleme), o yüzden ikisi de AYNI yuvadır. Gerçek klavye kendi id'siyle eşlenir.
 */
export function klavyeYuvasiKosulu(
  keyboardId: string,
): { OR: [{ keyboardRef: null }, { keyboardRef: string }] } | { keyboardRef: string } {
  const ref = klavyeRefi(keyboardId)
  return ref === null ? { OR: [{ keyboardRef: null }, { keyboardRef: VARSAYILAN_KLAVYE }] } : { keyboardRef: ref }
}

/** Açılış satırının SK_1 alanları (kimlik, kullanıcı, kaynak çağıranın). */
export function pozisyondanSatir(p: Position, market: Market, clientKey: string) {
  if (p.waived) throw new Error('SK_1 has no waived positions')
  return {
    symbol: p.marketId,
    side: yondenDb(p.side),
    rulesVersion: 'SK_1' as const,
    skMode: moddanSk(p.mode),
    keyboardRef: klavyeRefi(p.keyboardId),
    powerMultiplier: Math.max(1, Math.round(p.leverage)),
    fee: 0,
    deploymentIndex: p.entryPrice.toFixed(6),
    energyP1x: pozisyonP1x(p.size),
    baseEnergy: pozisyonP1x(p.margin),
    collateralP1x: pozisyonP1x(p.collateral),
    qty: p.qty.toFixed(6),
    costOpenP1x: pozisyonP1x(p.openFee),
    costImpactP1x: pozisyonP1x(p.impactFee),
    costSlipEntryP1x: pozisyonP1x(p.entrySlippageUsd),
    takeProfit: p.tp == null ? null : p.tp.toFixed(6),
    stopLoss: p.sl == null ? null : p.sl.toFixed(6),
    trailPct: p.trailPct == null ? null : p.trailPct.toFixed(6),
    trailAnchor: p.trailPct == null ? null : p.trailAnchor.toFixed(6),
    feeSnapshot: ucretAnligi(market),
    openedAt: new Date(p.openedAt),
    clientKey,
  }
}

/** DB kapanış sebebi ↔ kural sebebi (SK_1'de yalnız bunlar yazılır; S2-b' `trial-ended`, efsane #8 `legend-lost` ekledi). */
export type DbKapanisSebebi = 'MANUAL' | 'TAKE_PROFIT' | 'STOP_LOSS' | 'TRAILING_STOP' | 'LIQUIDATION' | 'TRIAL_ENDED' | 'LEGEND_LOST'
export type TerminalKapanisSebebi = 'manual' | 'take-profit' | 'stop-loss' | 'trailing-stop' | 'liquidation' | 'trial-ended' | 'legend-lost'

const SEBEP_DB: Record<TerminalKapanisSebebi, DbKapanisSebebi> = {
  manual: 'MANUAL',
  'take-profit': 'TAKE_PROFIT',
  'stop-loss': 'STOP_LOSS',
  'trailing-stop': 'TRAILING_STOP',
  liquidation: 'LIQUIDATION',
  'trial-ended': 'TRIAL_ENDED',
  'legend-lost': 'LEGEND_LOST',
}

export const sebeptenDb = (r: TerminalKapanisSebebi): DbKapanisSebebi => SEBEP_DB[r]

export function dbdenSebep(r: string | null): TerminalKapanisSebebi {
  const bulunan = (Object.keys(SEBEP_DB) as TerminalKapanisSebebi[]).find((k) => SEBEP_DB[k] === r)
  if (!bulunan) throw new Error(`closeReason ${r} is not an SK_1 reason`)
  return bulunan
}

/** Kapanmış SK_1 satırı (adapter'ın okuduğu ek alanlar). */
export type KapanmisSatir = TerminalSatiri & {
  closedAt: Date | null
  closePrice: Ondalik | null
  closeReason: string | null
  payoutP1x: Ondalik | null
  costBorrowP1x: Ondalik | null
  costCloseP1x: Ondalik | null
  costSlipExitP1x: Ondalik | null
}

/**
 * Kapanmış satır → defterdeki kapanış değerleri ($). Çıkış fiyatı
 * `closePrice` (kapanış tikinin kendisi) ve donmuş kaymadan türer — kuralın
 * `markPosition` formülüyle aynı. Kayıt, imza ve DTO bu TEK fonksiyondan
 * beslenir; üçü aynı sayıyı görür.
 */
export function satirdanKapanis(r: KapanmisSatir): { pos: Position; closeMark: number; d: DefterKapanisi } {
  const pos = satirdanPozisyon(r)
  if (!r.closedAt) throw new Error('ActiveMission.closedAt missing on closed SK_1 row')
  const closeMark = zorunlu(r.closePrice, 'closePrice')
  const slip = pos.slippageBps / 10_000
  const yon = pos.side === 'long' ? 1 : -1
  return {
    pos,
    closeMark,
    d: {
      id: pos.id,
      marketId: pos.marketId,
      side: pos.side,
      leverage: pos.leverage,
      margin: pos.margin,
      size: pos.size,
      entryPrice: pos.entryPrice,
      exitPrice: closeMark * (1 - yon * slip),
      openedAt: pos.openedAt,
      closedAt: r.closedAt.getTime(),
      reason: dbdenSebep(r.closeReason),
      mode: pos.mode,
      payout: zorunlu(r.payoutP1x, 'payoutP1x') / 100,
      costs: {
        open: pos.openFee,
        impact: pos.impactFee,
        slippage: pos.entrySlippageUsd + zorunlu(r.costSlipExitP1x, 'costSlipExitP1x') / 100,
        borrow: zorunlu(r.costBorrowP1x, 'costBorrowP1x') / 100,
        close: zorunlu(r.costCloseP1x, 'costCloseP1x') / 100,
      },
    },
  }
}
