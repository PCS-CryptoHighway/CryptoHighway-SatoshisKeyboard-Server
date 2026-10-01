/**
 * KAPSAM KARARI — ⓘ ürün satırı ilan edilen coin kümesine uyar (2026-10-01)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Uygulama içi feragat (hukuki metin, Reader'ın; DOKUNULMAZ) şunu der:
 *   "BTC, ETH, SOL, JUP and PAXG appear only as live price references".
 * Prototipten taşınan dört ürün satırı ise hisse/şirket piyasalarını
 * (Apple, NVIDIA, SpaceX; bStocks, SPCX) ürünün piyasası diye anıyordu.
 * Ürün feragate uyar: hisse/şirket piyasası yok, ⓘ'de şirket adı yok.
 *
 * Karar: `MAGAZA-2.0.md` §14.9 bulgu 1 + §14.10 R3 ("feragate dokunma;
 * Arcade'den hisse havuzları ve marka adları kalksın — ürün kararı KARAR 22
 * ile") · `DERSLER.md` KARAR 22 (a) "ekranda üçüncü taraf marka adı yok",
 * (c) istisnaları: canlı fiyat referansı olarak varlık kodları, veri kaynağı
 * (Binance · Jupiter), hukuk/lisans metni. Kapsamın tek kaynağı
 * `src/features/market/coin-kapsami.ts` › `ILAN_EDILEN_COINLER`.
 *
 * ═══ NEDEN AYRI KATMAN ════════════════════════════════════════════════════
 * `dogruluk.mjs` `urun`a dokunamaz (İ3: ürün satırı bir KARARDIR; düzeltme
 * motoru `urun`u reddeder). Bu dosya YALNIZ `urun` değiştirir ve yalnız bu
 * kararın satırlarını: her satır beklenen metni (`once`) taşır, tutmazsa
 * UYGULANMAZ ve "bayat" sayılır (`cikar.mjs --denetle` fark döner, nöbet İ1).
 * Satırın anlattığı karar kapsam dışı piyasayı düşürmekten ibarettir; geri
 * kalan cümle aynı kalır. Süpürülen alanlar (`nedir` · `nasil` · `prototip`
 * · `dengeler`) `dogruluk.mjs`te düzeltilir, TR eşleri elle.
 *
 * Nöbet: `tests/sk/arcade-kapsam.test.ts` (ⓘ'de şirket adı 0, EN + TR).
 */

export const KAPSAM_URUN = {
  'arcade.round': {
    kod: 'sk.config.ts arcadeCoverageMarket · arcade-tur.rules.ts YAYIN_HAVUZLARI (12 havuz: BTC · SOL · ETH · JUP · GOLD/PAXG)',
    once: 'Settled with the live price: Binance for BTC, ETH, SOL, JUP, gold (PAXG), Apple and NVIDIA (bStocks); Jupiter for SpaceX (SPCX) until Binance lists it, and for KEYS and H2O.',
    sonra: 'Settled with the live price: Binance for BTC, ETH, SOL, JUP and gold (PAXG); on-chain prices for KEYS and H2O.',
  },
  'arcade.stocks': {
    kod: 'sk.config.ts arcadeCoverageMarket (AAPL · NVDA · SPCX kapsam dışı; tasarım tablosunda durur, yayına çıkmaz)',
    once: 'Binance bStocks for Apple and NVIDIA, Jupiter’s SPCX for SpaceX; the game server schedules the rounds.',
    sonra: 'No stock pools: the Arcade stays on the coins the game declares as live price references (BTC, ETH, SOL, JUP, PAXG).',
  },
  'landing.price': {
    kod: 'coin-kapsami.ts ILAN_EDILEN_COINLER [BTC, ETH, SOL, JUP, PAXG]',
    once: 'Binance for every market it lists (BTC, ETH, SOL, JUP, PAXG for gold, Apple, NVIDIA). Jupiter for KEYS, H2O, SPCX and long-tail tokens, and as the fallback when Binance drops. Pyth on-chain prices as a public anchor.',
    sonra: 'Binance for every market it lists (BTC, ETH, SOL, JUP, PAXG for gold). Jupiter for KEYS, H2O and long-tail tokens, and as the fallback when Binance drops. Pyth on-chain prices as a public anchor.',
  },
  'terminal.markets': {
    kod: 'coin-kapsami.ts ILAN_EDILEN_COINLER (hisse tokenı kapsam dışı)',
    once: 'Binance stream for BTC, ETH, SOL, JUP, PAXG and bStocks; Jupiter for the rest. The weekly Craft set follows an on-chain KEYS vote lock.',
    sonra: 'Binance stream for BTC, ETH, SOL, JUP and PAXG; Jupiter for the rest. The weekly Craft set follows an on-chain KEYS vote lock.',
  },
};

/** Katalogdaki `urun` satırlarına kapsam kararını uygular. Dönüş: `{ uygulanan, bayat }`. */
export function kapsamUygula(katalog) {
  const bayat = [];
  let uygulanan = 0;
  const sayfalar = {};
  for (const grup of Object.values(katalog)) Object.assign(sayfalar, grup);

  for (const [k, { once, sonra }] of Object.entries(KAPSAM_URUN)) {
    const kayit = sayfalar[k];
    if (!kayit) {
      bayat.push(`${k} (sayfa yok)`);
      continue;
    }
    if (kayit.urun !== once) {
      bayat.push(`${k}.urun`);
      continue;
    }
    kayit.urun = sonra;
    uygulanan++;
  }
  return { uygulanan, bayat };
}
