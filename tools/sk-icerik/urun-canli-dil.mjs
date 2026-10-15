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
 * ═══ ZİNCİR (Blok 251 · KARAR 56 c · 22) ═══════════════════════════════════
 * Server'da zincir kodu yok: oyunun hiçbir işlemi bugün zincire gitmez. Bir
 * oyun işlemini "on-chain" anlatan `urun` cümlesi "Design, not in the game
 * yet:" ile başlar (ⓘ gövdesinin önekiyle aynı); Ranked bataryası gerçek
 * davranışla (sunucunun tuttuğu H2O bakiyesi, zincir adımı yok). Marka adları
 * `once`/`sonra`da prototipteki gibi kalır; marka katmanı sonra rol adına çevirir.
 *
 * Nöbet: `tests/sk/urun-canli-dil-222.test.ts` (C1 · C2) ·
 * `tests/sk/zincir-swap-251.test.ts` (Z1–Z4) ·
 * `tests/sk/urun-mod-adi-228.test.ts` (M1 · M2 · M3).
 */

export const CANLI_DIL_URUN = {
  'manip.page': {
    once: 'Game server, off-chain: the simulated order book, its matching engine and the board. The board’s H2O comes on-chain from the H2O program; the reward rule is added before the program is locked.',
    sonra: 'Game server, off-chain: the in-game order book, its matching engine and the board. Design, not in the game yet: the board’s H2O comes on-chain from the H2O program; the reward rule is added before the program is locked.',
  },
  'launch.graduation': {
    once: 'Game server, off-chain: Studio’s migration to a pool, simulated with virtual dollars.',
    sonra: 'Game server, off-chain: Studio’s migration to a pool, run in-game with virtual dollars.',
  },
  // Blok 228: mod adı Play/Craft → Fun/Ranked.
  'craft.mode': {
    once: 'Game server; Craft batteries are an on-chain H2O transaction.',
    sonra: 'Game server: when Ranked opens, its battery’s H2O comes off the H2O balance the game server keeps; there is no on-chain step.',
  },
  'terminal.markets': {
    once: 'Binance stream for BTC, ETH, SOL, JUP and PAXG; the rest are planned from a swap router and not read by the game server today. The weekly Craft set follows an on-chain KEYS vote lock.',
    sonra: 'Binance stream for BTC, ETH, SOL, JUP and PAXG; the rest are planned from a swap router and not read by the game server today. Design, not in the game yet: the weekly Ranked set follows an on-chain KEYS vote lock.',
  },
  'terminal.battery': {
    once: 'Play batteries are gold and stay off-chain. A Craft battery’s H2O returns to the treasury in one on-chain transaction; opening the position is then instant.',
    sonra: 'Fun batteries are gold and stay off-chain. When Ranked opens, a Ranked battery’s H2O comes off the H2O balance the game server keeps, in the same step as its gold; there is no on-chain step.',
  },
  // Blok 251 (KARAR 56 c): oyunda zincir işlemi yok — oyun işlemini "on-chain" anlatan cümle tasarım önekiyle.
  'agent.realtx': {
    once: 'On-chain: a Jupiter swap signed by your wallet and confirmed on Solana, prepared through mcp.jup.ag. No separate MCP server is run.',
    sonra: 'Design, not in the game yet: on-chain, a Jupiter swap signed by your wallet and confirmed on Solana, prepared through mcp.jup.ag. No separate MCP server is run.',
  },
  'craft.battery': {
    once: 'Treasury program receives the H2O on-chain.',
    sonra: 'Design, not in the game yet: the treasury program receives the H2O on-chain. Today the game server keeps the H2O balance; there is no on-chain step.',
  },
  'craft.fee': {
    once: 'Kora fee payer; KEYS and H2O prices are planned from a swap router and not read by the game server today. The fee and its deduction settle in the same on-chain transaction.',
    sonra: 'Kora fee payer; KEYS and H2O prices are planned from a swap router and not read by the game server today. Design, not in the game yet: the fee and its deduction settle in the same on-chain transaction; today no network fee is taken.',
  },
  'forge.keys': {
    once: 'On-chain KEYS transfer; the network fee is taken in key through Kora.',
    sonra: 'Design, not in the game yet: an on-chain KEYS transfer; the network fee is taken in key through Kora.',
  },
  'gift.page': {
    once: 'Jupiter Send, on-chain; Kora pays the SOL network fee and takes it in H2O. The invite gold that follows is off-chain.',
    sonra: 'Design, not in the game yet: Jupiter Send, on-chain; Kora pays the SOL network fee and takes it in H2O. The invite gold that follows is off-chain.',
  },
  'gift.code': {
    once: 'Jupiter Send invite code; the H2O it unlocks sits on-chain.',
    sonra: 'Jupiter Send invite code. Design, not in the game yet: the H2O it unlocks sits on-chain.',
  },
  'hall.page': {
    once: 'On-chain record.',
    sonra: 'Design, not in the game yet: an on-chain record.',
  },
  'hall.record': {
    once: 'On-chain note and approval.',
    sonra: 'Design, not in the game yet: an on-chain note and approval.',
  },
  'inventory.weight': {
    once: 'Counted from on-chain forge spending.',
    sonra: 'Design, not in the game yet: counted from on-chain forge spending.',
  },
  'legend.record': {
    once: 'A permanent on-chain record of the keyboard’s history.',
    sonra: 'Design, not in the game yet: a permanent on-chain record of the keyboard’s history.',
  },
  'manip.board': {
    once: 'Game server, off-chain; the H2O comes on-chain from the H2O treasury program, with the rule added before its lock. gold stays off-chain.',
    sonra: 'Game server, off-chain. Design, not in the game yet: the H2O comes on-chain from the H2O treasury program, with the rule added before its lock. gold stays off-chain.',
  },
  'packs.odds': {
    once: 'On-chain verifiable randomness, as in Jupiter Gacha. Results are checkable by anyone.',
    sonra: 'Design, not in the game yet: on-chain verifiable randomness, as in Jupiter Gacha. Results are checkable by anyone.',
  },
  'vote.company': {
    once: 'On-chain transfers and votes.',
    sonra: 'Design, not in the game yet: on-chain transfers and votes.',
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
