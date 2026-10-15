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
 * Nöbet: `tests/sk/urun-canli-dil-222.test.ts` (C1 · C2).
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
