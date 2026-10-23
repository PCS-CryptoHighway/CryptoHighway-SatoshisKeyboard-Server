/**
 * M2 ⓘ sayfaları bugünün KARARINA uyar (M2 · S2-f, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kapsam: M2 yüzeylerinin ⓘ grupları — forge · packs · inventory · wallet ·
 * profile · streak · boards · trial · quests (49 sayfa, EN + TR; S2-f'nin 47'si +
 * S2-b'nin `forge.trial`ı, M2 birleşimi 2026-09-29 + S2-k'nin `packs.openings`ı). Metin
 * `tools/sk-icerik/dogruluk.mjs`teki düzeltmelerle koda ve M2 notuna
 * (`M2-MIMARI-NOTU.md` §2 · §3 · §4 · §9) uyar.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  M1 — yapılmamış anlatılmaz (§9 D8): KEYS · NFT · SOL/Solana/Kora · kira ·
 *       kulvar · davet/hediye paketi · konsey/oy · pazar yeri/hazine · "M3" ·
 *       "yakında" · prototipin tarayıcı/sunum modu/"in-game" etiketi YOK.
 *  M2 — mekaniğin adı (T18 · §9 D1): oyuncuya "Forge" denmez; yalnız
 *       Quantum Reforge / reforge (EN) · reforge (TR).
 *  M3 — iki motor ve Boost farkı (h.29): klavyede %100, öteki eşyada
 *       +5 puan / en çok 5 scroll — sayılar CH motorunun KAYNAĞINDAN.
 *  M4 — EN ↔ TR aynı sayıları taşır (TR biçimi normalleştirilir).
 *  M5 — packs.currency: oyun içi para; mağaza paketleri ayrı (§2.2 · D4).
 *  M6 — kaynak izi `tools/kaynak-izi/m2-sabitler.tsv`: her değer koddan
 *       yeniden ölçülür ve EN parçası o sayfanın çizilen metninde geçer.
 *  M7 — H2O iki ondalık (§9 D10), trial replay günde bir (§4.4), rehber en
 *       çok 3 adım (§9 D7), seri claim (D3).
 *
 * `urun` alanı ÇİZİLMEZ (iOS `SKBilgiSayfasi`) ve İ3 gereği düzeltilmez;
 * bu test yalnız çizilen alanları okur.
 *
 * Kural (KARAR 16): M2 notu §9 D1 · D3 · D4 · D5 · D7 · D8 · D9 · D10 ·
 * AI Automation S9 L084 ("kurulmamış şey kurulmuş gibi gösterilmez").
 *
 * Saf test: veritabanı ve Redis yok; katalog dosyaları, kural sabitleri ve
 * iki kaynak dosyanın METNİ (Prisma açan modüller ithal edilmez).
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { DEMO } from '../../src/features/sk-cekirdek/sk.config';
import { QUESTS, STREAK_MILESTONES } from '../../src/features/sk-ilerleme/growth.rules';
import { KEYS_STEPS, leverageOf } from '../../src/features/sk-klavye/keyboard.rules';
import { BUYBACK_RATE, PACK_BY_ID, buybackAmount } from '../../src/features/sk-klavye/packs.rules';
import { GERI_ALIM_PENCERESI_MS } from '../../src/features/sk-paket/paket.rules';

type Sayfa = { baslik: string; nedir: string; nasil?: string[]; prototip?: string; dengeler?: string[] };

const KOK = join(__dirname, '../..');
const ICERIK = join(KOK, 'src/content/sk');
const GRUPLAR = ['forge', 'packs', 'inventory', 'wallet', 'profile', 'streak', 'boards', 'trial', 'quests'];

function oku(dil: 'info' | 'info-tr'): Record<string, Sayfa> {
  const s: Record<string, Sayfa> = {};
  for (const g of GRUPLAR) {
    const ek = dil === 'info' ? 'icerik.json' : 'icerik.tr.json';
    Object.assign(s, (JSON.parse(readFileSync(join(ICERIK, dil, `${g}.${ek}`), 'utf8')) as { sayfalar: Record<string, Sayfa> }).sayfalar);
  }
  return s;
}
const EN = oku('info');
const TR = oku('info-tr');
const SAYFALAR = Object.keys(EN).sort();

const cizilen = (s: Sayfa) => [s.baslik, s.nedir, ...(s.nasil ?? []), ...(s.prototip ? [s.prototip] : []), ...(s.dengeler ?? [])];
const metin = (s: Sayfa) => cizilen(s).join('\n');

// ── M1 ────────────────────────────────────────────────────────────────────
describe('M1 — yapılmamış anlatılmaz (D8), prototip iddiası yok', () => {
  it('kapsam: 9 grup, 49 sayfa, TR iskeleti aynı', () => {
    // 47 (S2-f) + `forge.trial` (S2-b, ayrı dalda doğdu; birleşimde bu kapsama girdi)
    // + `packs.openings` (S2-k: "Your openings" packs.gift'ten taşındı, packs.gift hediye paketine döndü)
    expect(SAYFALAR).toHaveLength(49);
    expect(SAYFALAR).toContain('forge.trial');
    expect(SAYFALAR).toContain('packs.openings');
    expect(Object.keys(TR).sort()).toEqual(SAYFALAR);
  });
  const EN_YASAK: [RegExp, string][] = [
    [/\bKEYS\b|\bin key\b|\bkey (listings|from)\b/, 'KEYS / key'],
    [/\bNFTs?\b|Metaplex|\bmint(ed|s)?\b/i, 'NFT / basım'],
    [/\bSOL\b|Solana|\bKora\b|\brent\b/, 'SOL / zincir ücreti / kira'],
    [/\blanes?\b|cutoff/i, 'kulvar / kesim'],
    [/\binvites?\b|\bgift packs?\b|\bgift pack\b|\bfree pack\b/i, 'davet / hediye paketi'],
    [/\bcouncil\b|\bvot(e|es|ing)\b|governance/i, 'konsey / oy'],
    [/marketplace|Magic Eden|Tensor|treasury|airdrop/i, 'pazar yeri / hazine'],
    [/\bM3\b|Phase 3|coming soon|content update/i, '"M3" / "yakında"'],
    [/\b(this|your) browser\b|\bpresenter\b|\bprototype\b/i, 'prototip iddiası'],
    [/\(in-game\)|in-game (values?|amounts?|prices?|odds|balances?|numbering|items in this)/i, 'prototip "in-game" etiketi'],
    [/\bAsk the AI\b/i, 'SK·AI rehberi (kurulmadı)'],
  ];
  const TR_YASAK: [RegExp, string][] = [
    [/\bKEYS\b|\bkey (cinsinden|olarak)\b/, 'KEYS / key'],
    [/\bNFT|Metaplex|\bbasım/i, 'NFT / basım'],
    [/\bSOL\b|Solana|\bKora\b|\bkira\b/, 'SOL / kira'],
    [/kulvar|kesim/i, 'kulvar / kesim'],
    [/davet|hediye paket|bedava paket/i, 'davet / hediye paketi'],
    [/konsey|oylama|\boy\b|yönetişim/i, 'konsey / oy'],
    [/pazar yeri|Magic Eden|Tensor|hazine/i, 'pazar yeri / hazine'],
    [/\bM3\b|Faz 3|yakında|içerik güncellemesi/i, '"M3" / "yakında"'],
    [/tarayıcı|sunum modu|prototip/i, 'prototip iddiası'],
    [/\(oyun içi\)|oyun içi (değer|miktar|fiyat|ihtimal|bakiye|numara)/i, 'prototip "oyun içi" etiketi'],
    [/yapay zekâya sor|AI'a sor/i, 'SK·AI rehberi (kurulmadı)'],
  ];
  // Dalga 3 (2026-09-29): S3-A kesim motoru `sk`de — dört `boards.*` sayfasını artık
  // kesimi KURAN dilim yazar (dogruluk.mjs S3-A bloğu; ölçü `sk-kesim-vektorler.test.ts`
  // "boards ⓘ": kesim, KEYS havuzu ve NFT yalnız kurulu ya da "Design, not in the game yet:"
  // işaretli). D8'in "kurulmamış anlatılmaz" yasağı bu üç ad için o sayfalarda kalkar;
  // öteki yasaklar (M3/yakında, prototip iddiası, SOL, davet, konsey…) aynen sürer.
  // S5-ⓘ (2026-10-02, orkestra W5-ekonomi): `wallet.keys` yeniden KEYS'i anlatır — KEYS defteri
  // (`SkWallet.keyUnits`) ve onu basan tek yol olan kesim M3'te KURULDU; yalnız bu iki ad açılır.
  const KESIM_SAYFASI: Record<string, string[]> = {
    'wallet.keys': ['KEYS / key', 'kulvar / kesim'],
    // Blok 361 (KARAR 115 S1): cüzdan geçmişi kesim ödülünü (`SK_CUTOFF_REWARD`, kurulu) satır olarak gösterir.
    'wallet.activity': ['kulvar / kesim'],
    'boards.periods': ['KEYS / key', 'kulvar / kesim'],
    'boards.play': ['KEYS / key', 'NFT / basım', 'kulvar / kesim'],
    'boards.records': ['kulvar / kesim'],
    'boards.unrewarded': ['kulvar / kesim'],
  };
  // S2-k (2026-10-02): KEYS defteri (M3 S3-A) kurulu ve Quantum Reforge + paketler KEYS'i
  // GERÇEKTEN düşüyor (`sk-forge-keys.test.ts`); hediye paketi sunucuda. D8'in "kurulmamış"
  // gerekçesi bu sayfalarda ve YALNIZ adı geçen yasaklar için kalkar; NFT, SOL, konsey, hazine,
  // "yakında" yasakları aynen sürer.
  const S2K_SAYFASI: Record<string, string[]> = {
    'forge.recipe': ['KEYS / key'],
    'forge.keys': ['KEYS / key', 'kulvar / kesim'],
    'packs.odds': ['KEYS / key'],
    'packs.buyback': ['KEYS / key', 'davet / hediye paketi'],
    'packs.currency': ['KEYS / key'],
    'packs.gift': ['davet / hediye paketi'],
    'packs.openings': ['davet / hediye paketi'],
    'inventory.cosmetics': ['davet / hediye paketi'],
  };
  const muaf = (k: string, ad: string) => (KESIM_SAYFASI[k] ?? []).includes(ad) || (S2K_SAYFASI[k] ?? []).includes(ad);
  it.each(SAYFALAR)('%s · EN', (k) => {
    expect(EN_YASAK.filter(([re, ad]) => !muaf(k, ad) && re.test(metin(EN[k]))).map(([, ad]) => ad)).toEqual([]);
  });
  it.each(SAYFALAR)('%s · TR', (k) => {
    expect(TR_YASAK.filter(([re, ad]) => !muaf(k, ad) && re.test(metin(TR[k]))).map(([, ad]) => ad)).toEqual([]);
  });
  it('S2-k muafiyeti yalnız KEYS/hediye paketini KURAN sayfalar, KEYS cümlesi gerçek kaynağı söyler', () => {
    const adlar = new Set(EN_YASAK.map(([, ad]) => ad));
    expect(Object.values(S2K_SAYFASI).flat().every((ad) => adlar.has(ad))).toBe(true);
    expect(Object.keys(S2K_SAYFASI).every((k) => SAYFALAR.includes(k))).toBe(true);
    // KEYS'in tek kaynağı (h.42) ve "satın alınamaz" — EN + TR.
    expect(EN['forge.keys'].prototip).toMatch(/KEYS come only from ranking rewards at the cutoff; they can't be bought/);
    expect(TR['forge.keys'].prototip).toMatch(/KEYS yalnız kesimdeki sıralama ödüllerinden gelir; satın alınamaz/);
    // Şirket stoku / zincir anlatımı çizilmez (urun'da kalır).
    for (const k of Object.keys(S2K_SAYFASI)) expect(metin(EN[k])).not.toMatch(/for-sale stock|on-chain|network fee|Kora/i);
  });
  it('kesim muafiyeti yalnız S3-A sayfaları ve yalnız adı geçen yasaklar', () => {
    expect(Object.keys(KESIM_SAYFASI).every((k) => SAYFALAR.includes(k) && (k.startsWith('boards.') || k === 'wallet.keys' || k === 'wallet.activity'))).toBe(true); // 361: geçmiş kesim satırını gösterir
    const adlar = new Set(EN_YASAK.map(([, ad]) => ad));
    expect(Object.values(KESIM_SAYFASI).flat().every((ad) => adlar.has(ad))).toBe(true);
    for (const k of Object.keys(KESIM_SAYFASI)) expect(metin(EN[k])).toMatch(/Design, not in the game yet:|cutoff/);
  });
});

// ── M2 ────────────────────────────────────────────────────────────────────
describe('M2 — oyuncuya "Forge" denmez (T18, D1)', () => {
  // `reforge` serbest (\b önünde "re" varken "forge" kelime sınırında başlamaz).
  const FORGE = /\bforg(e|es|ed|ing)\b/i;
  it.each(SAYFALAR)('%s · EN+TR', (k) => {
    expect(cizilen(EN[k]).filter((s) => FORGE.test(s))).toEqual([]);
    expect(cizilen(TR[k]).filter((s) => FORGE.test(s))).toEqual([]);
  });
  it('vakum: dedektör "Forge" görür, "reforge"u görmez', () => {
    expect(FORGE.test('Forge recipe')).toBe(true);
    expect(FORGE.test('your first forge')).toBe(true);
    expect(FORGE.test('Reforge recipe · Quantum Reforge · reforged')).toBe(false);
  });
});

// ── M3 ────────────────────────────────────────────────────────────────────
describe('M3 — iki motor, Boost farkı koddan (h.29)', () => {
  const ch = readFileSync(join(KOK, 'src/features/refinement/refinement.service.ts'), 'utf8');
  const artis = Number(ch.match(/BOOST_CHANCE_PER_SCROLL = (\d+)/)?.[1]);
  const tavan = Number(ch.match(/MAX_BOOST_SCROLLS = (\d+)/)?.[1]);
  it('CH sabitleri okundu', () => {
    expect(artis).toBe(5);
    expect(tavan).toBe(5);
  });
  it.each(['forge.boost', 'forge.chance'])('%s: klavyede %%100, öteki eşyada +puan / tavan (EN+TR)', (k) => {
    const en = metin(EN[k]);
    const tr = metin(TR[k]);
    expect(en).toMatch(/100%/);
    expect(en).toContain(`adds ${artis} points, up to ${tavan}`);
    expect(tr).toMatch(/%100/);
    expect(tr).toContain(`${artis} puan ekler, en çok ${tavan}`);
  });
  it('forge.dice: zar yalnız klavye/Master ve paket; öteki eşya kullanmaz', () => {
    expect(EN['forge.dice'].prototip).toMatch(/other items' reforge doesn't use them/);
    // Blok 426 (KARAR 123 S2): cins isim «reforge» ek almaz → «reforge işlemi».
    expect(TR['forge.dice'].prototip).toMatch(/öteki eşyaların reforge işlemi kullanmaz/);
  });
});

// ── M4 ────────────────────────────────────────────────────────────────────
describe('M4 — EN ↔ TR aynı sayılar', () => {
  // TR: 1.280 ↔ 1,280 · 0,25 ↔ 0.25 · %90 ↔ 90% · "1." sıra eki.
  const sayilar = (s: string, tr: boolean) =>
    (s.match(/\d+(?:[.,]\d+)*/g) ?? [])
      .map((n) => (tr ? n.replace(/\.(?=\d{3}\b)/g, '').replace(',', '.') : n.replace(/,(?=\d{3}\b)/g, '')))
      .sort();
  it.each(SAYFALAR)('%s', (k) => {
    const en = cizilen(EN[k]);
    const tr = cizilen(TR[k]);
    expect(tr).toHaveLength(en.length);
    en.forEach((s, i) => expect([k, i, sayilar(tr[i], true)]).toEqual([k, i, sayilar(s, false)]));
  });
});

// ── M5 ────────────────────────────────────────────────────────────────────
describe('M5 — packs.currency: oyun içi para, mağaza paketleri ayrı', () => {
  it('EN', () => {
    const m = metin(EN['packs.currency']);
    expect(EN['packs.currency'].nedir).toMatch(/in-game currency: gold, H2O or KEYS/); // S2-k: KEYS sütunu
    expect(m).toMatch(/aren't the Store's packs/);
    expect(m).toMatch(/real money through the App Store/);
    // KARAR 55: KEYS sütunu koşullu — katalog `keys`i yalnız `keysKazanilir()` doğruyken taşır.
    expect(m).toContain('Packs show the KEYS column only while a ranking that pays KEYS is open.');
    expect(readFileSync(join(KOK, 'src/features/sk-paket/paket.rules.ts'), 'utf8')).toMatch(/export function katalogParalari\(keysAcik: boolean\)/);
  });
  it('TR', () => {
    const m = metin(TR['packs.currency']);
    expect(TR['packs.currency'].nedir).toMatch(/oyun içi parayla açılır: gold, H2O ya da KEYS/);
    expect(m).toMatch(/mağazanın paketleri değil/);
    expect(m).toContain('Paketler KEYS sütununu yalnız KEYS ödeyen bir sıralama açıkken gösterir.');
  });
});

// ── M6 ────────────────────────────────────────────────────────────────────
describe('M6 — kaynak izi TSV: değer koddan, parça sayfada', () => {
  const seed = readFileSync(join(KOK, 'src/seed/streak-milestones.seed.ts'), 'utf8');
  const road = (kod: string) => Number(seed.match(new RegExp(`day: (\\d+), code: '${kod}'`))?.[1]);
  const ch = readFileSync(join(KOK, 'src/features/refinement/refinement.service.ts'), 'utf8');
  const golds = QUESTS.map((q) => q.gold);
  const KOD: Record<string, () => string | number> = {
    'forge.goldBase': () => DEMO.forge.goldBase,
    'forge.usdBase': () => DEMO.forge.usdBase,
    'forge.growth': () => DEMO.forge.growth,
    'forge.chanceBps.standard': () => DEMO.forge.chanceBps.standard,
    'forge.chanceBps.paragon': () => DEMO.forge.chanceBps.paragon,
    'forge.chanceBps.ancient': () => DEMO.forge.chanceBps.ancient,
    'forge.chanceBps.legendary': () => DEMO.forge.chanceBps.legendary,
    'forge.chanceBps.ancient-legendary': () => DEMO.forge.chanceBps['ancient-legendary'],
    'forge.chanceBps.primal': () => DEMO.forge.chanceBps.primal,
    'forge.transformChanceBps': () => DEMO.forge.transformChanceBps,
    'forge.seedRotateEvery': () => DEMO.forge.seedRotateEvery,
    'ch.boostPerScroll': () => Number(ch.match(/BOOST_CHANCE_PER_SCROLL = (\d+)/)?.[1]),
    'ch.maxBoostScrolls': () => Number(ch.match(/MAX_BOOST_SCROLLS = (\d+)/)?.[1]),
    'leverage.standard+1': () => leverageOf('standard', 1),
    'packs.buybackRate': () => BUYBACK_RATE,
    'packs.scroll.gold': () => PACK_BY_ID.scroll.price.gold,
    'packs.scroll.h2o': () => PACK_BY_ID.scroll.price.h2o,
    'packs.cosmetic.gold': () => PACK_BY_ID.cosmetic.price.gold,
    'packs.cosmetic.h2o': () => PACK_BY_ID.cosmetic.price.h2o,
    'packs.fee.gold': () => PACK_BY_ID.scroll.chainFee.gold,
    'packs.fee.h2o': () => PACK_BY_ID.scroll.chainFee.h2o,
    'packs.buyback.scroll.gold': () => buybackAmount(PACK_BY_ID.scroll, 'gold'),
    'packs.buyback.cosmetic.gold': () => buybackAmount(PACK_BY_ID.cosmetic, 'gold'),
    // S2-k — KEYS sütunu, hediye paketi, KEYS eğrisi.
    'packs.scroll.keys': () => PACK_BY_ID.scroll.price.keys,
    'packs.cosmetic.keys': () => PACK_BY_ID.cosmetic.price.keys,
    'packs.fee.keys': () => PACK_BY_ID.scroll.chainFee.keys,
    'packs.buyback.scroll.keys': () => buybackAmount(PACK_BY_ID.scroll, 'keys'),
    'packs.buyback.cosmetic.keys': () => buybackAmount(PACK_BY_ID.cosmetic, 'keys'),
    'packs.giftValueGold': () => DEMO.packs.giftPackValueGold,
    'packs.buybackWindowSec': () => GERI_ALIM_PENCERESI_MS / 1000,
    'forge.keysSteps': () => KEYS_STEPS,
    'forge.targetDaysToPal': () => DEMO.forge.targetDaysToPal,
    'forge.topTwoDailyKeys': () => DEMO.forge.topTwoDailyKeys,
    'streak.baseGold': () => DEMO.streak.baseGold,
    'streak.stepGold': () => DEMO.streak.stepGold,
    'streak.capGold': () => DEMO.streak.capGold,
    'streak.milestones': () => STREAK_MILESTONES.map((m) => m.day).join(','),
    'streak.road.quarter': () => road('ROAD_QUARTER'),
    'streak.road.rankOne': () => road('ROAD_RANK_ONE'),
    'quests.count': () => QUESTS.length,
    'quests.goldMin': () => Math.min(...golds),
    'quests.goldMax': () => Math.max(...golds),
    'trial.unlockMinutes': () => DEMO.trial.unlocks.map((u) => u.atMs / 60_000).join(','),
    'trial.durationMin': () => DEMO.trial.durationMs / 60_000,
    'trial.replayMin': () => DEMO.trial.replayMs / 60_000,
  };
  const satirlar = readFileSync(join(KOK, 'tools/kaynak-izi/m2-sabitler.tsv'), 'utf8')
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => l.split('\t'));
  it('her satır 6 sütun, her anahtar ölçülür, ölçülmeyen anahtar yok', () => {
    for (const s of satirlar) expect([s[0], s.length]).toEqual([s[0], 6]);
    expect(satirlar.map((s) => s[0]).sort()).toEqual(Object.keys(KOD).sort());
  });
  it.each(satirlar.map((s) => [s[0], s[1], s[4], s[5]]))('%s = %s → %s', (anahtar, deger, sayfa, parca) => {
    expect(String(KOD[anahtar]())).toBe(deger);
    expect(EN[sayfa]).toBeDefined();
    expect(metin(EN[sayfa])).toContain(parca);
  });
});

// ── M7 ────────────────────────────────────────────────────────────────────
describe('M7 — H2O biçimi · replay · rehber · claim', () => {
  it('H2O iki ondalık (D10)', () => {
    expect(metin(EN['wallet.page'])).toMatch(/H2O, shown with two decimals/);
    // S5-ⓘ (2026-10-02): `wallet.keys` yeniden KEYS'i anlatır; "1,25 H2O" cümlesi `bar.h2o`ya
    // taşındı (ölçü `m4-bilgi-dogrulugu` B5).
    expect(metin(EN['wallet.keys'])).not.toMatch(/H2O/);
  });
  it('trial replay: günde bir, tek klavye (§4.4) · 30 dk sonunda kor, satır kalır (§2.9)', () => {
    const en = metin(EN['trial.path']);
    expect(en).toMatch(/Once a day, one trial keyboard can come back for five minutes/);
    expect(en).toMatch(/turn to embers; their rows stay in your inventory/);
    expect(metin(EN['trial.unlock'])).toMatch(/lends one back for five minutes, once a day/);
  });
  it('rehber: en çok 3 adım, tek sıradaki (D7)', () => {
    expect(EN['trial.path'].nedir).toMatch(/three at a time with one marked next/);
    expect(TR['trial.path'].nedir).toMatch(/üçer üçer ve biri sıradaki/);
  });
  it('TRIAL KEYBOARD ↔ Quantum Reforge denemesi ayrı (G7 · D6)', () => {
    expect(metin(EN['trial.unlock'])).toMatch(/isn't the Quantum Reforge trial/);
    expect(metin(TR['trial.unlock'])).toMatch(/Quantum Reforge denemesi değildir/);
  });
  it('seri gold: claim, otomatik değil (D3)', () => {
    expect(EN['streak.gold'].prototip).toMatch(/isn't paid automatically/);
    expect(TR['streak.gold'].prototip).toMatch(/kendiliğinden ödenmez/);
  });
});
