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
import { ARCADE_MARKETS, ARCADE_POOLS, type ArcadeMarket } from '../sk-cekirdek/sk.config';
import { ILAN_EDILEN_COINLER } from './coin-kapsami';

const CANLI_SEMBOLLER: ReadonlySet<string> = new Set(ILAN_EDILEN_COINLER.map(c => `${c}USDT`));

export const arcadePiyasasiCanliMi = (m: Pick<ArcadeMarket, 'symbol'>): boolean =>
  !m.symbol.startsWith('SIM:') && CANLI_SEMBOLLER.has(m.symbol);

/** Oyuncuya yayınlanabilecek arcade piyasaları (canlı akışı olanlar). */
export const YAYINDAKI_ARCADE_PIYASALARI: readonly ArcadeMarket[] = ARCADE_MARKETS.filter(arcadePiyasasiCanliMi);

/** Yayında olmayanlar — gizlenmez, OFFLINE diye söylenir. */
export const OFFLINE_ARCADE_PIYASALARI: readonly ArcadeMarket[] = ARCADE_MARKETS.filter(
  m => !arcadePiyasasiCanliMi(m),
);

const YAYINDAKI_KIMLIKLER = new Set(YAYINDAKI_ARCADE_PIYASALARI.map(m => m.id));

/** Yayındaki piyasaların havuzları. */
export const YAYINDAKI_ARCADE_HAVUZLARI = ARCADE_POOLS.filter(p => YAYINDAKI_KIMLIKLER.has(p.market));
