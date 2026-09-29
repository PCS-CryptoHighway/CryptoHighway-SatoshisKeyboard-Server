/**
 * ARCADE PİYASA YAYINI — yalnız CANLI akışı olan piyasa yayınlanır
 * (M1E-MIMARI-NOTU §5.4 / G15, E-S · 2026-09-28; §0.3 "her şey gerçek").
 *
 * `sk.config.ts` ARCADE_MARKETS prototipin TASARIM tablosudur (10 piyasa,
 * 22 havuz) ve öyle kalır. Ama üçü `SIM:` sembollüdür (SPCX · KEYS · H2O —
 * prototipte etiketli rastgele yürüyüş) ve ikisi (AAPL · NVDA) sunucunun
 * dinlediği hiçbir akışta yoktur. 2.0'da fiyatı olmayan piyasa oyuncuya
 * piyasa diye verilmez: OFFLINE'dır.
 *
 * KURAL: bir arcade piyasası ancak sembolü sunucunun Binance akışında
 * (`coin-kapsami.ILAN_EDILEN_COINLER` × USDT, `binance.service`) ise YAYINDA.
 * Arcade listesini oyuncuya taşıyacak her uç BU dosyadan okur; `ARCADE_MARKETS`
 * / `ARCADE_POOLS`'u doğrudan okuyan uç nöbette kırmızıdır
 * (`tests/sk/sim-yayin-disi.test.ts`).
 */
import {
  ARCADE_MARKET_BY_ID,
  ARCADE_MARKETS,
  ARCADE_POOL_BY_ID,
  ARCADE_POOLS,
  type ArcadeMarket,
  type ArcadeMarketId,
  type ArcadePool,
} from '../sk-cekirdek/sk.config';
import { ILAN_EDILEN_COINLER } from './coin-kapsami';

const CANLI_SEMBOLLER: ReadonlySet<string> = new Set(ILAN_EDILEN_COINLER.map(c => `${c}USDT`));

/** Prototipin etiketli rastgele yürüyüşü: gerçek akışı hiç olmayacak piyasa. */
export const arcadePiyasasiSimMi = (m: Pick<ArcadeMarket, 'symbol'>): boolean => m.symbol.startsWith('SIM:');

export const arcadePiyasasiCanliMi = (m: Pick<ArcadeMarket, 'symbol'>): boolean =>
  !arcadePiyasasiSimMi(m) && CANLI_SEMBOLLER.has(m.symbol);

/** Oyuncuya yayınlanabilecek arcade piyasaları (canlı akışı olanlar). */
export const YAYINDAKI_ARCADE_PIYASALARI: readonly ArcadeMarket[] = ARCADE_MARKETS.filter(arcadePiyasasiCanliMi);

/** Yayında olmayanlar — gizlenmez, OFFLINE diye söylenir. */
export const OFFLINE_ARCADE_PIYASALARI: readonly ArcadeMarket[] = ARCADE_MARKETS.filter(
  m => !arcadePiyasasiCanliMi(m),
);

const YAYINDAKI_KIMLIKLER = new Set(YAYINDAKI_ARCADE_PIYASALARI.map(m => m.id));

/** Yayındaki piyasaların havuzları. */
export const YAYINDAKI_ARCADE_HAVUZLARI = ARCADE_POOLS.filter(p => YAYINDAKI_KIMLIKLER.has(p.market));

/**
 * ARCADE TURU (M3 · S4-A, `sk-arcade/arcade-tur.rules.ts`) — dalga 2 birleşimi.
 * Tur listesi `SIM:` piyasaları hiç listelemez (M3 D2); sembolü gerçek ama akışı
 * sunucuda henüz olmayan piyasa (bugün AAPL · NVDA) listede kalır ve fiyatı
 * okunamadığı için `live:false` / `PRICE_OFFLINE` söyler — gizlenmez, OFFLINE.
 * Tasarım tablosuna kimlikle erişim de bu kapıdan geçer (S3 nöbeti).
 */
export const ARCADE_TUR_HAVUZLARI: readonly ArcadePool[] = ARCADE_POOLS.filter(
  p => !arcadePiyasasiSimMi(ARCADE_MARKET_BY_ID[p.market]),
);

/** Tasarım tablosundaki sıra (BTC ilk) — tur listesinin sıralaması. */
export const ARCADE_PIYASA_SIRASI: ReadonlyMap<ArcadeMarketId, number> = new Map(
  ARCADE_MARKETS.map((m, i) => [m.id, i]),
);

export const arcadeTasarimPiyasasi = (id: ArcadeMarketId): ArcadeMarket => ARCADE_MARKET_BY_ID[id];

export const arcadeTasarimHavuzu = (id: string): ArcadePool | undefined => ARCADE_POOL_BY_ID[id];
