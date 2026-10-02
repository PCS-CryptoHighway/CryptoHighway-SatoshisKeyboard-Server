/**
 * sk.config.ts — prototipin AYNEN taşınan yapılandırma sayıları (M1-B, 2026-09-21)
 *
 * Kaynak dört dosya, bire bir birleştirildi:
 *   `config/demo-params.ts` · `config/markets.ts` ·
 *   `config/arcade-markets.ts` · `config/modules.ts`
 * (+ `core/format.ts`ten yalnız `KEY_PER_KEYS`; biçimlendirme yardımcıları
 *  arayüz metnidir ve TAŞINMADI.)
 *
 * ⚠ SAYILAR DEĞİŞTİRİLMEDİ — TEK İSTİSNA: `MARKETS` açılış/kapanış ücreti
 *   6 → 10 bps (M1-D S1-a, 2026-09-27; DERSLER KARAR 3 + plan §0.4 h.30,
 *   kaynak izi `UCGHJ635`). Tablonun geri kalanı prototipin değeridir.
 *
 *   `DEMO` bloğu prototipin demo değerleridir ve
 *   ADIYLA demo'dur: 2.0'ın ürün eğrisi ayrı bir karardır (M2). Buradaki
 *   hiçbir sayı "yeni ekonomi" diye okunmamalı.
 *
 * ⚠ SAF: `prisma`/`express` yok, yan etki yok (`sk_saf_kural_guard`).
 *   Tek ithal `market/coin-kapsami` (kendisi de ithalsiz, saf): Arcade'in
 *   yayın kümesi ilan edilen coin kümesinden türer (2026-10-01, aşağıda).
 */

import { ILAN_EDILEN_COINLER } from '../market/coin-kapsami'


export const DEMO = {
  starterPack: { usd: 10_000, gold: 300, h2o: 40 },
  firstStrike: {
    margin: 1_000,
    durationMs: 15_000,
    offerRingMs: 15_000,
    market: 'BTC',
    trial: { tier: 'paragon', plus: 30 },
    rewardGold: { win: 50, loss: 25 },
  },
  trial: {
    durationMs: 30 * 60_000,
    // From the guide, later: each trial keyboard comes back for five minutes, once a day.
    replayMs: 5 * 60_000,
    endWarnMs: 30_000,
    unlocks: [
      { tier: 'paragon', plus: 30, atMs: 0 },
      { tier: 'ancient', plus: 150, atMs: 10 * 60_000 },
      { tier: 'legendary', plus: 250, atMs: 20 * 60_000 },
    ],
  },
  arcade: { entryGold: 1, roundMs: 60_000, callLeadMs: 12_000, stakes: [10, 50, 100, 500], defaultStake: 100 },
  forge: {
    // KEYS curve calibrated so a player who is always in the top two reaches Primal Ancient Legendary in ~317 days.
    targetDaysToPal: 317,
    topTwoDailyKeys: 90,
    keysRatio: 1.00137,
    goldBase: 10,
    usdBase: 100,
    growth: 1.0025,
    chanceBps: { standard: 9_000, paragon: 7_500, ancient: 6_000, legendary: 5_000, 'ancient-legendary': 4_000, primal: 3_000, pal: 0 },
    transformChanceBps: 5_000,
    seedRotateEvery: 20,
    kit: { copy: 3, boost: 1 },
  },
  nft: { mintSol: 0.003, h2oUsd: 0.1, marginPct: 5, solUsdFallback: 150 },
  packs: { giftPackValueGold: 200 },
  // Craft lanes pay 625 KEYS a day each (design doc). Play pools and weekly or monthly KEYS are demo values.
  rewards: { playH2OPool: 1_000, playGoldPool: 500, arcadeH2OPool: 400, arcadeGoldPool: 250, manipH2OPool: 400, manipGoldPool: 250, lfaH2OPool: 400, lfaGoldPool: 250, mergeH2OPool: 400, mergeGoldPool: 250, arenaH2OPool: 400, arenaGoldPool: 250, weeklyPool: 1_250, monthlyPool: 2_500, keysUsd: 1 },
  // Daily Streak gold grows with the streak; the design leaves the amounts open.
  streak: { baseGold: 10, stepGold: 2, capGold: 60 },
  invite: { inviterGold: 100, inviteeGold: 100, joinAfterMs: 6_000, playAfterMs: 14_000 },
  gift: { expiryMs: 72 * 3_600_000, claimAfterMs: 9_000 },
  // Manipulation mode: a position costs 1 gold per 1x and no H2O (design doc). Margins, fees and schedules are demo values.
  manipulation: {
    margins: [100, 500, 1_000, 5_000],
    liquidationLossPct: 90,
    launchFeeGold: 20,
    devBuys: [0, 250, 1_000, 5_000],
    buys: [50, 250, 1_000, 5_000],
    vestPcts: [0, 10, 20, 50, 80],
    vestCliffDays: 7,
    vestDays: 30,
    feedWindowMs: 90 * 60_000,
  },
  seasons: { lengthDays: 60, championKeys: 5_000, disputeDays: 7 },
  field: { playersLive: 3_000 },
  session: { keyTtlMs: 24 * 60 * 60_000 },
  cutoffUtcHour: 0,
} as const


export type MarketId = 'BTC' | 'ETH' | 'SOL' | 'JUP'

export type Market = {
  id: MarketId
  symbol: string
  name: string
  // Cost parameters shaped like Jupiter Perps: open and close fee (the game's rule, 10 bps),
  // price impact, hourly borrow, plus a swap-style slippage estimate.
  openFeeBps: number
  closeFeeBps: number
  impactUsdPerBps: number
  borrowPctPerHour: number
  slippageBps: number
}

/**
 * DERSLER KARAR 3 + plan §0.4 h.30 (tek kural seti): her dolumda dolum
 * tutarının %0,1'i — giriş ve çıkış ayrı ayrı. Prototip Jupiter Perps'in
 * 6 bps'ini taşıyordu (`UCTTGB56`, gerçek dünya değeri doğru); oyunun kuralı
 * 10 bps'tir (`UCGHJ635`). Strike, terminal ve Classic aynı sayıyı okur.
 */
export const SK_UCRET_BPS = 10

// Kaynak izi (değerler prototipten, M1-D'de değişmedi):
//   impactUsdPerBps  `UC7ST2CV` (DOGRULANAMADI) · JUP satırı `UC280WX8`
//   borrowPctPerHour `FNZ6PKMD` yapı DOGRULANDI · `FNJD63KB` oranlar DOGRULANAMADI
//   slippageBps      `UCNYBEXR` (DOGRULANAMADI)
export const MARKETS: readonly Market[] = [
  { id: 'BTC', symbol: 'BTCUSDT', name: 'Bitcoin', openFeeBps: SK_UCRET_BPS, closeFeeBps: SK_UCRET_BPS, impactUsdPerBps: 2_500_000, borrowPctPerHour: 0.0012, slippageBps: 1 },
  { id: 'ETH', symbol: 'ETHUSDT', name: 'Ethereum', openFeeBps: SK_UCRET_BPS, closeFeeBps: SK_UCRET_BPS, impactUsdPerBps: 1_500_000, borrowPctPerHour: 0.0014, slippageBps: 1 },
  { id: 'SOL', symbol: 'SOLUSDT', name: 'Solana', openFeeBps: SK_UCRET_BPS, closeFeeBps: SK_UCRET_BPS, impactUsdPerBps: 1_000_000, borrowPctPerHour: 0.0018, slippageBps: 2 },
  { id: 'JUP', symbol: 'JUPUSDT', name: 'Jupiter', openFeeBps: SK_UCRET_BPS, closeFeeBps: SK_UCRET_BPS, impactUsdPerBps: 150_000, borrowPctPerHour: 0.003, slippageBps: 6 },
]

export const MARKET_BY_ID = Object.fromEntries(MARKETS.map((m) => [m.id, m])) as Record<MarketId, Market>

// The Arcade's ten markets (prototype design table, kept whole: eksiltme yasak). `SIM:` symbols were
// the prototype's labeled random walk. 2.0 publishes ONLY markets on a declared coin
// (`arcadeCoverageMarket` below; `market/arcade-yayini.ts`); the rest — `SIM:`, the stock and company
// markets, the game's own KEYS and H2O — stay in this table and never reach a player.

export type ArcadeMarketId = 'BTC' | 'SOL' | 'ETH' | 'JUP' | 'GOLD' | 'AAPL' | 'NVDA' | 'SPCX' | 'KEYS' | 'H2O'

export type ArcadeMarket = {
  id: ArcadeMarketId
  name: string
  symbol: string
  source: string
  // Stock rounds run only while the US exchange is open.
  stock: boolean
  // Thin markets: one big buy can move the round.
  thin: boolean
  // Relative size of the crowd's stakes.
  depth: number
}

export const ARCADE_MARKETS: readonly ArcadeMarket[] = [
  { id: 'BTC', name: 'Bitcoin', symbol: 'BTCUSDT', source: 'Binance', stock: false, thin: false, depth: 1 },
  { id: 'SOL', name: 'Solana', symbol: 'SOLUSDT', source: 'Binance', stock: false, thin: false, depth: 0.8 },
  { id: 'ETH', name: 'Ethereum', symbol: 'ETHUSDT', source: 'Binance', stock: false, thin: false, depth: 0.7 },
  { id: 'JUP', name: 'Jupiter', symbol: 'JUPUSDT', source: 'Binance', stock: false, thin: false, depth: 0.35 },
  { id: 'GOLD', name: 'Gold ounce', symbol: 'PAXGUSDT', source: 'Binance · PAXG', stock: false, thin: false, depth: 0.4 },
  { id: 'AAPL', name: 'Apple', symbol: 'AAPLBUSDT', source: 'Binance · bStocks', stock: true, thin: false, depth: 0.3 },
  { id: 'NVDA', name: 'NVIDIA', symbol: 'NVDABUSDT', source: 'Binance · bStocks', stock: true, thin: false, depth: 0.35 },
  { id: 'SPCX', name: 'SpaceX', symbol: 'SIM:SPCXUSD', source: 'Jupiter · SPCX', stock: true, thin: true, depth: 0.15 },
  { id: 'KEYS', name: 'KEYS', symbol: 'SIM:KEYSUSD', source: 'Jupiter', stock: false, thin: true, depth: 0.12 },
  { id: 'H2O', name: 'H2O', symbol: 'SIM:H2OUSD', source: 'Jupiter', stock: false, thin: true, depth: 0.1 },
]

export const ARCADE_MARKET_BY_ID = Object.fromEntries(ARCADE_MARKETS.map((m) => [m.id, m])) as Record<ArcadeMarketId, ArcadeMarket>

export type ArcadePool = { id: string; market: ArcadeMarketId; roundMs: number }

// 1-minute rounds on BTC and SOL only; 5- and 15-minute rounds on every market: 22 pools.
export const ARCADE_POOLS: readonly ArcadePool[] = [
  { id: 'BTC-1m', market: 'BTC', roundMs: 60_000 },
  { id: 'SOL-1m', market: 'SOL', roundMs: 60_000 },
  ...ARCADE_MARKETS.flatMap((m) => [
    { id: `${m.id}-5m`, market: m.id, roundMs: 5 * 60_000 },
    { id: `${m.id}-15m`, market: m.id, roundMs: 15 * 60_000 },
  ]),
]

export const ARCADE_POOL_BY_ID = Object.fromEntries(ARCADE_POOLS.map((p) => [p.id, p])) as Record<string, ArcadePool>

// M3 arcade round (`sk-arcade/arcade-tur.rules.ts`) reads the design table only through these
// accessors: a rules file stays inside the sk-* import circle (sk_saf_kural_guard K1) and only this
// file and the publication gate (`market/arcade-yayini.ts`) touch the table itself (sim-yayin-disi
// S3).
//
// COVERAGE (2026-10-01 · MAGAZA-2.0 §14.9 finding 1 / §14.10 R3 · DERSLER KARAR 22): the in-app
// disclaimer says BTC, ETH, SOL, JUP and PAXG appear only as live price references, so the round
// list holds ONLY markets whose symbol is a declared coin against USDT (`ILAN_EDILEN_COINLER`, the
// single source). It drops `SIM:` (M3 D2), the stock and company markets (AAPL · NVDA · SPCX) and
// KEYS · H2O — not listed and not shown OFFLINE, whatever price feed exists. A listed market without
// a fresh tick still reads PRICE_OFFLINE. Widening the list is a compliance decision in
// `coin-kapsami.ts`, never an edit here (`tests/sk/arcade-kapsam.test.ts`).
export const arcadeSimMarket = (m: Pick<ArcadeMarket, 'symbol'>): boolean => m.symbol.startsWith('SIM:')
export const arcadeCoverageMarket = (m: Pick<ArcadeMarket, 'symbol'>): boolean =>
  ILAN_EDILEN_COINLER.some((coin) => m.symbol === `${coin}USDT`)
export const arcadeDesignMarket = (id: ArcadeMarketId): ArcadeMarket => ARCADE_MARKET_BY_ID[id]
export const arcadeDesignPool = (id: string): ArcadePool | undefined => ARCADE_POOL_BY_ID[id]
export const ARCADE_ROUND_POOLS: readonly ArcadePool[] = ARCADE_POOLS.filter((p) => arcadeCoverageMarket(ARCADE_MARKET_BY_ID[p.market]))
export const ARCADE_MARKET_ORDER: ReadonlyMap<ArcadeMarketId, number> = new Map(ARCADE_MARKETS.map((m, i) => [m.id, i]))

export function poolIdOf(market: ArcadeMarketId, roundMs: number): string {
  return `${market}-${Math.round(roundMs / 60_000)}m`
}

// Longer rounds and deeper markets draw bigger crowds.
export function poolScale(market: ArcadeMarketId, roundMs: number): number {
  return ARCADE_MARKET_BY_ID[market].depth * (roundMs >= 15 * 60_000 ? 2.6 : roundMs >= 5 * 60_000 ? 1.8 : 1)
}


// Which modules exist in this build. The first 30 minutes only lists steps whose module is playable,
// so nothing on screen ever points at something that isn't there.
export const MODULE_BUILT = {
  arcade: true,
  forge: true,
  packs: true,
  terminal: true,
  craft: true,
  boards: true,
  legend: true,
  mergeFall: true,
  duel: true,
  lfa: true,
  manipulation: true,
  royale: true,
  train: true,
} satisfies Record<string, boolean>

export type ModuleId = keyof typeof MODULE_BUILT

/**
 * MODULE_BUILT → BAYRAK (M4 · S5-0, 2026-09-29; M4-MIMARI-NOTU §3.4).
 *
 * `MODULE_BUILT` prototipin "bu yapıda var" haritasıdır ve vektör paritesi
 * için AYNEN kalır (`visiblePath()` argümansız çağrılınca prototipin
 * cevabını verir; m7/m8/m9 vektörleri bunu sınar). Ama sunucuda M4'ün dört
 * modülü için "var" = UCU AÇIK demektir: bugün dördü `true` yazıyor, uçları
 * S5-a/b/c/d yazar ve kapalı doğan bayrakların arkasındadır. Oyuncuya
 * yapılmamış şey gösterilmez → çalışma anında bir modülün açık olup
 * olmadığını `modulAcikMi` söyler: yapıda var VE (bayrağı varsa) bayrağı açık.
 * Bayrak değeri dışarıdan verilir (bu dosya saf; `evaluateFlagsForUser`
 * sonucu ya da `skBayraklari()`); belirsizlikte kapalı.
 */
export const MODULE_FLAG: Partial<Record<ModuleId, string>> = {
  lfa: 'SK_LFK_ENABLED',
  mergeFall: 'SK_MERGE_FALL_ENABLED',
  duel: 'SK_ARENA_ENABLED',
  royale: 'SK_ARENA_ENABLED',
  train: 'SK_TRAIN_ENABLED', // TRAIN · TS-0: uçlar yazıldıkça açılır, bayrak kapalı doğar
}

export function modulAcikMi(id: ModuleId, bayraklar: Readonly<Record<string, boolean | undefined>>): boolean {
  if (!MODULE_BUILT[id]) return false
  const bayrak = MODULE_FLAG[id]
  return bayrak === undefined ? true : bayraklar[bayrak] === true
}

/** KEYS'in en küçük birimi (kaynak: core/format.ts). */
export const KEY_PER_KEYS = 100_000_000

/**
 * Mum verisinin şekli. Prototipte `sim/candles.ts` Binance'ten ÇEKİYOR;
 * sunucuda veri klines yolundan gelir ve bu dosyaya yalnız TİP taşındı —
 * kural dosyaları mumun şeklini bilir, nereden geldiğini bilmez.
 */
export type Candle = { time: number; open: number; high: number; low: number; close: number }
