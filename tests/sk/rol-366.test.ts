/**
 * ÜÇ ROL SÖZÜ · Server Blok 366 (orkestra; `DENETIM-TR-ONAY-63-IOS-2026-10-16.md` §D D-3 · D-4 · D-9)
 *
 * K · Kasa'nın oyuncuya görünen adı (D-9; DERSLER KARAR 22 d "ad yapılan işi söyler" + KARAR 57 K1 tek ad)
 *   Ölçüm (Blok 366): Server'da Kasa'yı oyuncuya ADLANDIRAN metin 0. `KASA_ADI 'Vault'` yalnız telin
 *   `counterparty` değeridir: iOS onu ekrana basmaz (`SKCoinsGovdesi.swift` "alanı ekrana basılmaz; ad tek
 *   yerde: `coin.kasa.ad`"), web `parseDeskTrade` 'Vault' dışını REDDEDER (`src/api/coins.ts`, 642364c) ve
 *   web nöbeti `web6-sunucu` fikstürü 'Vault' taşır. Yani değer bir KOD ADIdır (route `/coins/vault` gibi);
 *   değiştirmek web'in her Kasa satırını düşürürdü. Oyuncuya görünen ad istemcilerde: iOS 8041f2a3 ve web
 *   642364c "Live price desk" / «Canlı fiyat masası».
 *   K1 tel sözleşmesi: `KASA_ADI` = 'Vault' ve görünüm `counterparty: KASA_ADI` taşır (kod adı değişmez)
 *   K2 Server'ın oyuncu metin kataloglarında (ⓘ EN/TR + i18n EN/TR) "vault"/«kasa» yalnız BAŞKA rollerde:
 *      Efsane NFT'sinin Solana kasa programı (`legend.*`), Mantra kasası (`overlay.mantra`), "house-priced"
 *      (`manip.copies`). Coin masasını anan yeni bir satır bu listeye girmez → kırmızı: ad «Canlı fiyat
 *      masası» / "Live price desk" (KARAR 22 d) olur ya da başka rolse listeye rolüyle yazılır.
 *   K3 `KASA_ADI`nın belge yorumu rolü doğru söyler: tel değeri, oyuncu adı değil; kanon sözü anar.
 *
 * Q · QUEST_REWARD'ın köken etiketi (D-3; DERSLER KARAR 65 c)
 *   Ölçüm: `quest.service.ts` `claimQuest` = Activity'deki ÜÇ günlük görev şeridi (`GET /quests/home`, iOS
 *   `activity.quest.dailyOps` "DAILY QUESTS" / «GÜNLÜK GÖREVLER»), Daily Operation (DailyChallenge, ayrı servis)
 *   DEĞİL. Etiket `UserItem.sourceLabel`e yazılır, envanter kökeninde OLDUĞU GİBİ basılır (iOS SicilDetaySheet,
 *   RN SicilDetayPerdesi). «Günün görevi» tekil "günün tek görevi" okunur = Daily Op'un eski TR adı (KARAR 65 b
 *   «Günlük Görev» → Günlük Operasyon). Doğru ad şeridin adı: **Günlük Görevler** (KARAR 65 c).
 *   Aynı rol: kanal haritası `QUEST_REWARD` kartı (ad + satır, EN/TR; iOS/web/RN cüzdan etiketi "Daily Quests
 *   reward" / «Günlük Görevler ödülü» ile aynı aile) ve mühür defterinin `bugunkuEtiket` aynası.
 *   Q1 `claimQuest` `acquisitionLabel: 'Günlük Görevler'`; «Günün görevi» 0
 *   Q2 mühür defteri `EARNED_QUEST.bugunkuEtiket` = 'Günlük Görevler'
 *   Q3 kanal kartı `QUEST_REWARD`: EN "Daily Quests Reward" · "Paid out when one of your Daily Quests closes." ·
 *      TR «Günlük Görevler Ödülü» · «Günlük Görevlerinden biri kapandığında ödenir.»
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');
const kaynak = (p: string) => fs.readFileSync(path.join(KOK, p), 'utf8');

/** JSON ağacının bütün dize yaprakları: [yol, değer]. */
function yapraklar(o: unknown, yol = ''): Array<[string, string]> {
  if (typeof o === 'string') return [[yol, o]];
  if (Array.isArray(o)) return o.flatMap((v, i) => yapraklar(v, `${yol}[${i}]`));
  if (o && typeof o === 'object')
    return Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => yapraklar(v, yol ? `${yol}.${k}` : k));
  return [];
}

/** Oyuncu metin katalogları: ⓘ EN + TR ve i18n EN + TR (index.json manifestleri hariç). */
function kataloglar(): Array<{ dosya: string; yol: string; deger: string }> {
  const out: Array<{ dosya: string; yol: string; deger: string }> = [];
  for (const dizin of ['info', 'info-tr', 'i18n/en', 'i18n/tr']) {
    const klasor = path.join(SK, dizin);
    for (const f of fs.readdirSync(klasor).filter((x) => x.endsWith('.json') && x !== 'index.json').sort()) {
      const d = JSON.parse(fs.readFileSync(path.join(klasor, f), 'utf8'));
      for (const [yol, deger] of yapraklar(d)) out.push({ dosya: `${dizin}/${f}`, yol, deger });
    }
  }
  return out;
}

describe('Blok 366 K · Kasa adı: tel değeri Vault, oyuncu adı istemcide «Canlı fiyat masası» (KARAR 22 d)', () => {
  const kasa = kaynak('src/features/marketplace/coin-kasa.ts');

  test('K1 tel sözleşmesi: KASA_ADI = Vault, görünüm counterparty: KASA_ADI', () => {
    expect(kasa).toContain("export const KASA_ADI = 'Vault';");
    expect(kasa).toContain('counterparty: typeof KASA_ADI;');
    const gorunum = kasa.slice(kasa.indexOf('export function kasaIslemiGorunumu('));
    expect(gorunum.slice(0, gorunum.indexOf('\n}\n'))).toContain('counterparty: KASA_ADI,');
  });

  test('K2 katalogda vault/kasa yalnız başka rollerde (NFT kasa programı · Mantra kasası · house-priced)', () => {
    const BASKA_ROL = /^sayfalar\.(legend\.[a-z]+|overlay\.mantra|manip\.copies)\./;
    const isabet = kataloglar().filter((s) => /\bvault\b|\bkasa/i.test(s.deger));
    const disari = isabet.filter((s) => !BASKA_ROL.test(s.yol)).map((s) => `${s.dosya} ${s.yol}: ${s.deger}`);
    expect(disari).toEqual([]);
    // Vakum çapası: bugünkü 10 isabet (EN legend 5 + overlay 1 · TR legend 2 + manip 1 + overlay 1).
    expect(isabet.length).toBe(10);
  });

  test('K3 KASA_ADI belge yorumu: tel değeri, oyuncu adı değil; kanon söz anılır', () => {
    const satirlar = kasa.split('\n');
    const i = satirlar.findIndex((l) => l.startsWith('export const KASA_ADI'));
    const yorum = satirlar.slice(Math.max(0, i - 8), i).join('\n');
    expect(yorum).not.toMatch(/Oyuncuya görünen ad/);
    expect(yorum).toContain('Live price desk');
    expect(yorum).toContain('Canlı fiyat masası');
    expect(yorum).toMatch(/KARAR 22 \(?d\)?/);
  });
});

describe('Blok 366 Q · QUEST_REWARD köken etiketi = şeridin adı «Günlük Görevler» (KARAR 65 c)', () => {
  test('Q1 claimQuest etiketi Günlük Görevler; «Günün görevi» 0', () => {
    const q = kaynak('src/features/quest/quest.service.ts');
    const blok = q.slice(q.indexOf("kind: 'QUEST_REWARD'"));
    expect(blok.slice(0, blok.indexOf('idempotencyKey'))).toContain("acquisitionLabel: 'Günlük Görevler',");
    expect(q).not.toMatch(/'Günün görevi'/);
  });

  test('Q2 mühür defteri EARNED_QUEST bugunkuEtiket = Günlük Görevler', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { MUHUR_KANALLARI } = require('../../src/features/user/item/kazanim-muhru');
    const k = (MUHUR_KANALLARI as Array<{ kanal: string; bugunkuEtiket: string }>).find((x) => x.kanal === 'EARNED_QUEST');
    expect(k?.bugunkuEtiket).toBe('Günlük Görevler');
  });

  test('Q3 kanal kartı QUEST_REWARD EN/TR bayt bayt', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { KANAL_DEFTERI } = require('../../src/features/user/item/kanal-haritasi');
    const k = KANAL_DEFTERI.QUEST_REWARD as { en: { ad: string; satir: string }; tr: { ad: string; satir: string } };
    expect(k.en).toEqual({ ad: 'Daily Quests Reward', satir: 'Paid out when one of your Daily Quests closes.' });
    expect(k.tr).toEqual({ ad: 'Günlük Görevler Ödülü', satir: 'Günlük Görevlerinden biri kapandığında ödenir.' });
  });
});
