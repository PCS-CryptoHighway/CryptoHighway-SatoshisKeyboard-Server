/**
 * ARCADE PİYASA YAYINI — yalnız İLAN EDİLEN COİN yayınlanır
 * (M1E-MIMARI-NOTU §5.4 / G15, E-S · 2026-09-28; §0.3 "her şey gerçek";
 * KAPSAM 2026-10-01 · MAGAZA-2.0 §14.9 bulgu 1 / §14.10 R3 · DERSLER KARAR 22).
 *
 * `sk.config.ts` ARCADE_MARKETS prototipin TASARIM tablosudur (10 piyasa,
 * 22 havuz) ve öyle kalır (eksiltme yasak). Ama üçü `SIM:` sembollüdür
 * (SPCX · KEYS · H2O — prototipte etiketli rastgele yürüyüş), ikisi hisse
 * (AAPL · NVDA). Uygulama içi feragat "BTC, ETH, SOL, JUP and PAXG appear
 * only as live price references" der; hukuki metne dokunulmaz, ürün ona uyar.
 *
 * KURAL: bir arcade piyasası ancak sembolü ilan edilen bir coinin USDT çifti
 * ise YAYINDA (`sk.config.ts` › `arcadeCoverageMarket`; tek kaynak
 * `coin-kapsami.ILAN_EDILEN_COINLER`). Kapsam dışı piyasa listelenmez ve
 * OFFLINE diye de gösterilmez — fiyat akışı gelse bile; kapsamı büyütmek
 * bir UYUM kararıdır (`coin-kapsami.ts`). Yayındaki bir piyasanın taze tiki
 * yoksa havuzu `live:false` / PRICE_OFFLINE'dır (servis).
 * Arcade listesini oyuncuya taşıyacak her uç bu kapıdan ya da AYNI yüklemi
 * okuyan `arcade-tur.rules` › `YAYIN_HAVUZLARI`ndan okur; ikisinin aynı
 * kümeyi verdiği nöbettedir (`tests/sk/arcade-kapsam.test.ts`).
 * `ARCADE_MARKETS` / `ARCADE_POOLS`'u doğrudan okuyan uç nöbette kırmızıdır
 * (`tests/sk/sim-yayin-disi.test.ts`).
 */
import { ARCADE_MARKETS, ARCADE_POOLS, arcadeCoverageMarket, type ArcadeMarket } from '../sk-cekirdek/sk.config';

export const arcadePiyasasiYayindaMi = (m: Pick<ArcadeMarket, 'symbol'>): boolean => arcadeCoverageMarket(m);

/** Oyuncuya yayınlanabilecek arcade piyasaları (ilan edilen coinler). */
export const YAYINDAKI_ARCADE_PIYASALARI: readonly ArcadeMarket[] = ARCADE_MARKETS.filter(arcadePiyasasiYayindaMi);

/** Kapsam dışı — tasarım tablosunda durur; listelenmez, OFFLINE diye de gösterilmez. */
export const KAPSAM_DISI_ARCADE_PIYASALARI: readonly ArcadeMarket[] = ARCADE_MARKETS.filter(
  m => !arcadePiyasasiYayindaMi(m),
);

const YAYINDAKI_KIMLIKLER = new Set(YAYINDAKI_ARCADE_PIYASALARI.map(m => m.id));

/** Yayındaki piyasaların havuzları. */
export const YAYINDAKI_ARCADE_HAVUZLARI = ARCADE_POOLS.filter(p => YAYINDAKI_KIMLIKLER.has(p.market));
