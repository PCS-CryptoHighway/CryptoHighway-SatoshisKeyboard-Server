/**
 * ⓘ ÜRÜN SATIRI CANLI DİL (Blok 222, 2026-10-15 · DERSLER KARAR 52 · web K6)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Canlı dil süpürmesi (`cikar.mjs › supur`) `urun`a dokunmaz (İ3: ürün satırı
 * bir karardır). Prototipten taşınan iki ürün satırı oyunun kendi piyasasını
 * "simulated" diye anıyordu; oyun "live data · virtual $" konuşur. Satırın
 * anlattığı karar aynı kalır (oyun sunucusu, zincir dışı); yalnız söz değişir.
 *
 * ═══ NEDEN AYRI KATMAN ════════════════════════════════════════════════════
 * `dogruluk.mjs` `urun`a dokunamaz; `kapsam.mjs` (feragat kapsamı) ve
 * `urun-kaynak.mjs` (SOR-J, okunan kaynak) başka kararların katmanıdır. Bu
 * dosya YALNIZ `urun` değiştirir, yalnız bu kararın satırlarını, SOR-J'den
 * SONRA, kesme ve markadan ÖNCE (`once` prototipin kıvrık kesmesini taşır).
 * Tutmayan `once` UYGULANMAZ ve "bayat" sayılır (`cikar.mjs --denetle` fark).
 *
 * ═══ MOD ADI (Blok 228 · plan §0.3 Canlı dil · KARAR v19) ═════════════════
 * Prototipin mod adı Play/Craft her yerde Fun/Ranked'dir; aynı katman, aynı
 * kural: üç `urun` satırı yalnız adı değiştirir, anlattığı karar aynı kalır.
 * `terminal.markets` `once`u SOR-J'nin `sonra`sıdır (`urun-kaynak.mjs`).
 *
 * Nöbet: `tests/sk/urun-canli-dil-222.test.ts` (C1 · C2) ·
 * `tests/sk/urun-mod-adi-228.test.ts` (M1 · M2 · M3).
 */

export const CANLI_DIL_URUN = {
  'manip.page': {
    once: 'Game server, off-chain: the simulated order book, its matching engine and the board. The board’s H2O comes on-chain from the H2O program; the reward rule is added before the program is locked.',
    sonra: 'Game server, off-chain: the in-game order book, its matching engine and the board. The board’s H2O comes on-chain from the H2O program; the reward rule is added before the program is locked.',
  },
  'launch.graduation': {
    once: 'Game server, off-chain: Studio’s migration to a pool, simulated with virtual dollars.',
    sonra: 'Game server, off-chain: Studio’s migration to a pool, run in-game with virtual dollars.',
  },
  // Blok 228: mod adı Play/Craft → Fun/Ranked.
  'craft.mode': {
    once: 'Game server; Craft batteries are an on-chain H2O transaction.',
    sonra: 'Game server; Ranked batteries are an on-chain H2O transaction.',
  },
  'terminal.markets': {
    once: 'Binance stream for BTC, ETH, SOL, JUP and PAXG; the rest are planned from a swap router and not read by the game server today. The weekly Craft set follows an on-chain KEYS vote lock.',
    sonra: 'Binance stream for BTC, ETH, SOL, JUP and PAXG; the rest are planned from a swap router and not read by the game server today. The weekly Ranked set follows an on-chain KEYS vote lock.',
  },
  'terminal.battery': {
    once: 'Play batteries are gold and stay off-chain. A Craft battery’s H2O returns to the treasury in one on-chain transaction; opening the position is then instant.',
    sonra: 'Fun batteries are gold and stay off-chain. A Ranked battery’s H2O returns to the treasury in one on-chain transaction; opening the position is then instant.',
  },
};

/** Katalogdaki `urun` satırlarına canlı dil kararını uygular. Dönüş: `{ uygulanan, bayat }`. */
export function canliDilUygula(katalog) {
  const bayat = [];
  let uygulanan = 0;
  const sayfalar = {};
  for (const grup of Object.values(katalog)) Object.assign(sayfalar, grup);

  for (const [k, { once, sonra }] of Object.entries(CANLI_DIL_URUN)) {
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
