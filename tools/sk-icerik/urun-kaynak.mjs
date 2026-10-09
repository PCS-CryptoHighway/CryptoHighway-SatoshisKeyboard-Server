/**
 * SOR-J — ⓘ ürün satırı okunmayan kaynağı adlandırmaz (Blok 180, 2026-10-10)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * DERSLER KARAR 22 (c) `dataSource` istisnası yalnız build'in GERÇEKTEN okuduğu
 * canlı kaynak içindir (KARAR 90: "bugün Binance; Jupiter okunmuyor"). Ölçüm
 * (kod, Blok 180): oyun sunucusu yalnız Binance (spot websocket
 * `binance.service.ts`, spot REST `klines.service.ts` · `derinlik.ts`, vadeli
 * REST `perp.kaynak.ts`) ve CoinGecko (`market.service.ts`,
 * `coingecko.proxy.job.ts`) okur. Jupiter, Pyth ve bir Solana RPC'si için kodda
 * tek adres yok. Prototipten taşınan 11 ürün satırı Jupiter/Pyth'i kaynak diye
 * anıyordu; `terminal.feed` "If the Binance stream drops, prices fall back to
 * Jupiter" diyordu — kod tersini yapar (`terminal.service.ts` 409
 * `PRICE_OFFLINE`, `terminal.fiyat.ts` TAZE_MS 5 s, yedek fiyat YOK).
 *
 * Karar: okunan kaynak adıyla ve gerçek davranışıyla kalır; okunmayan kaynak
 * yalnız plan diliyle ve rol adıyla (`marka/sozluk.json › roller`: swap router ·
 * prediction market) anılır. Varlık kodları (BTC, ETH, SOL, JUP, PAXG) kalır.
 *
 * ═══ NEDEN AYRI KATMAN ════════════════════════════════════════════════════
 * `dogruluk.mjs` `urun`a dokunamaz (İ3); `kapsam.mjs` başka bir kararın
 * (feragat kapsamı) katmanıdır. Bu dosya YALNIZ `urun` değiştirir, yalnız bu
 * kararın satırlarını, kapsam katmanından SONRA, marka sözlüğünden ÖNCE (ürün
 * adı → rol adı sonra gelir: `craft.fee` "Kora fee payer" → "Network-fee payer") (`landing.price` ve
 * `terminal.markets` için `once` = kapsamın `sonra`sı). Tutmayan `once`
 * UYGULANMAZ ve "bayat" sayılır (`cikar.mjs --denetle` fark döner).
 *
 * Nöbet: `tests/sk/urun-kaynak-180.test.ts` (U1–U6) · mutasyon
 * `tools/nobet/urun_kaynak_180_mutasyon.py`.
 */

const PLAN = 'Planned, not read by the game server today:';

export const KAYNAK_URUN = {
  'arcade.thin': {
    kod: 'arcade-tur.rules.ts SIM: havuzlar yayına çıkmaz · sunucuda zincir üstü fiyat okuyucu yok',
    once: 'Jupiter prices from thin on-chain pools.',
    sonra: `${PLAN} prices from thin on-chain pools through a swap router.`,
  },
  'craft.fee': {
    kod: 'sk.config.ts KEYS · H2O SIM: (canlı akış yok) · sunucuda zincir üstü fiyat okuyucu yok',
    once: 'Kora fee payer; KEYS and H2O prices from Jupiter. The fee and its deduction settle in the same on-chain transaction.',
    sonra: `Kora fee payer; KEYS and H2O prices are planned from a swap router and not read by the game server today. The fee and its deduction settle in the same on-chain transaction.`,
  },
  'events.page': {
    kod: 'sk-etkinlik: olaylar oyun içinde çözülür · sunucuda tahmin piyasası istemcisi yok',
    once: 'Jupiter Predict (Prediction API).',
    sonra: `${PLAN} a prediction market’s API.`,
  },
  'events.contract': {
    kod: 'sk-etkinlik: olaylar oyun içinde çözülür · sunucuda tahmin piyasası istemcisi yok',
    once: 'Jupiter Predict order book.',
    sonra: `${PLAN} a prediction market’s order book.`,
  },
  'landing.price': {
    kod: 'binance.service.ts BINANCE_WS_URL (BTC · ETH · SOL · JUP · PAXG) · terminal.fiyat.ts TAZE_MS · sunucuda Jupiter / Pyth adresi yok',
    once: 'Binance for every market it lists (BTC, ETH, SOL, JUP, PAXG for gold). Jupiter for KEYS, H2O and long-tail tokens, and as the fallback when Binance drops. Pyth on-chain prices as a public anchor.',
    sonra: 'Binance for every market it lists (BTC, ETH, SOL, JUP, PAXG for gold). KEYS, H2O and long-tail tokens are planned from a swap router and an on-chain price oracle as a public anchor; neither is read by the game server today. When Binance drops, the price shows OFFLINE: there is no fallback source.',
  },
  'terminal.chart': {
    kod: 'klines.service.ts KLINES_KAYNAK_URL (data-api.binance.vision) · KEYS · H2O SIM: (mum yok)',
    once: 'Binance for every market it lists; Jupiter for KEYS, H2O and long-tail tokens.',
    sonra: 'Binance for every market it lists; KEYS, H2O and long-tail tokens are planned from a swap router and have no chart until then.',
  },
  'terminal.markets': {
    kod: 'binance.service.ts BINANCE_WS_URL · coin-kapsami.ts ILAN_EDILEN_COINLER · KEYS · H2O SIM:',
    once: 'Binance stream for BTC, ETH, SOL, JUP and PAXG; Jupiter for the rest. The weekly Craft set follows an on-chain KEYS vote lock.',
    sonra: 'Binance stream for BTC, ETH, SOL, JUP and PAXG; the rest are planned from a swap router and not read by the game server today. The weekly Craft set follows an on-chain KEYS vote lock.',
  },
  'terminal.feed': {
    kod: 'binance.service.ts (trade akışı, 500 ms) · terminal.fiyat.ts TAZE_MS 5 s · terminal.service.ts 409 PRICE_OFFLINE, yedek fiyat YOK',
    once: 'Binance’s free websocket for everything Binance lists; Jupiter’s free plan for KEYS, H2O and long-tail tokens. If the Binance stream drops, prices fall back to Jupiter.',
    sonra: 'Binance’s free websocket for everything Binance lists; KEYS, H2O and long-tail tokens are planned from a swap router. If no Binance trade arrives for 5 seconds, the price shows OFFLINE and opening or closing waits: there is no fallback source.',
  },
  'wallet.value': {
    kod: 'sunucuda Solana RPC ve zincir üstü fiyat okuyucu yok · KEYS · H2O SIM:',
    once: 'Balances read from Solana; KEYS and H2O prices from Jupiter.',
    sonra: `${PLAN} balances read from Solana; KEYS and H2O prices from a swap router.`,
  },
  'token.card': {
    kod: 'sunucuda token verisi istemcisi yok',
    once: 'Jupiter Tokens API, reporting on-chain mint, freeze and holder data.',
    sonra: `${PLAN} a swap router’s token data, reporting on-chain mint, freeze and holder data.`,
  },
  'vote.markets': {
    kod: 'sunucuda token verisi istemcisi ve zincir üstü havuz okuyucu yok',
    once: 'Jupiter Tokens API and on-chain pools.',
    sonra: `${PLAN} a swap router’s token data and on-chain pools.`,
  },
};

/** Katalogdaki `urun` satırlarına SOR-J kararını uygular. Dönüş: `{ uygulanan, bayat }`. */
export function kaynakUygula(katalog) {
  const bayat = [];
  let uygulanan = 0;
  const sayfalar = {};
  for (const grup of Object.values(katalog)) Object.assign(sayfalar, grup);

  for (const [k, { once, sonra }] of Object.entries(KAYNAK_URUN)) {
    const kayit = sayfalar[k];
    if (!kayit) {
      bayat.push(`${k} (sayfa yok)`);
      continue;
    }
    if (kayit.urun !== once) {
      bayat.push(`${k}.urun — bulunan: ${JSON.stringify(kayit.urun)}`);
      continue;
    }
    kayit.urun = sonra;
    uygulanan++;
  }
  return { uygulanan, bayat };
}
