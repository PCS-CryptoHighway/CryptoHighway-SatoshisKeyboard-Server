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
 *
 * P · keeper = koruyucu (D-4; DERSLER KARAR 59 g: `sozluk.keeper` ve ⓘ `overlay.throne` dahil; "sahibi" yalnız owner)
 *   Ölçüm (EN "keeper" taşıyan her ⓘ/i18n satırının TR eşi): 3 sapma — ⓘ `overlay.throne.nedir` «Keeper
 *   numarası» · `overlay.throne.nasil[0]` «Keeper kalkanını» · i18n `ajan:sozluk.keeper` «sahibinin kalkanının».
 *   Kanon söz ⓘ `legend.keeper` «Koruyucu numarası» · `legend.*` «Koruyucunun kalkanı». EN değişmez.
 *   P1 `overlay.throne` TR nedir · nasil[0] bayt bayt; EN aynen
 *   P2 `ajan:sozluk.keeper` TR bayt bayt; EN aynen
 *   P3 rol: EN'i "keeper" diyen her ⓘ/i18n satırının TR'si «koruyucu» der; TR'de «Keeper» ve «sahib-» 0
 *   P4 yazan onaylamaz (KARAR 81); onay 66 (`DENETIM-TR-ONAY-66-SERVER-2026-10-16.md`, başka göz): `nedir` + `ajan:sozluk.keeper`
 *      ONAY → defterden çıktı; `nasil[0]` §B-1 DÜZELT («Bugün oyun sunucusu, talebi…», özneden sonra virgül) → ⓘ defterde
 *      yalnız o, mühür `b041d6dab5b2`; onay 68 (`DENETIM-TR-ONAY-68-SERVER-2026-10-16.md`, başka göz) §B-1 baytı ONAY →
 *      ⓘ defteri de boş (ters kural: onaylı satır deftere geri yazılırsa P4 + 6 çivi kırmızı); i18n defteri boş
 */
import fs from 'fs';
import path from 'path';
import { SOZ_374_I18N_ONAYSIZ, SOZ_374_INFO_ONAYSIZ } from './soz-374.defter';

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

describe('Blok 366 P · keeper = koruyucu (KARAR 59 g; overlay.throne + sozluk.keeper)', () => {
  const ovEn = JSON.parse(fs.readFileSync(path.join(SK, 'info/overlay.icerik.json'), 'utf8')).sayfalar['overlay.throne'];
  const ovTr = JSON.parse(fs.readFileSync(path.join(SK, 'info-tr/overlay.icerik.tr.json'), 'utf8')).sayfalar['overlay.throne'];
  const ajan = (d: 'en' | 'tr') => JSON.parse(fs.readFileSync(path.join(SK, `i18n/${d}/ajan.json`), 'utf8'));

  test('P1 overlay.throne TR koruyucu; EN aynen', () => {
    expect(ovTr.nedir).toBe(
      "Tasarım, henüz oyunda değil: Satoshi's Keyboard el değiştirir: taht sinematiği, kalkan yayı ve yeni koruyucu numarası.",
    );
    expect(ovTr.nasil).toEqual(['Bugün oyun sunucusu, talebi ve koruyucunun kalkanını kaydeder.']);
    expect(ovEn.nedir).toBe(
      "Design, not in the game yet: Satoshi's Keyboard changes hands: the throne cinematic, the shield arc and the new Keeper number.",
    );
    expect(ovEn.nasil).toEqual(["Today the game server records the claim and the Keeper's shield."]);
  });

  test('P2 ajan:sozluk.keeper TR koruyucunun; EN aynen', () => {
    expect(ajan('tr')['sozluk.keeper']).toBe(
      "Tek bir Satoshi's Keyboard vardır. Bir Primal Ancient Legendary ve 21.000.000 key karşılığında, koruyucunun kalkanının indiği bir gün el değiştirir.",
    );
    expect(ajan('en')['sozluk.keeper']).toBe(
      "There is one Satoshi's Keyboard. It changes hands for a Primal Ancient Legendary and 21,000,000 key, on a day its keeper's shield is down.",
    );
  });

  test('P3 EN keeper → TR koruyucu; TR katalogda «Keeper» ve «sahib-» keeper rolünde 0', () => {
    const ihlal: string[] = [];
    const cift: Array<[string, string, string]> = [];
    for (const f of fs.readdirSync(path.join(SK, 'info')).filter((x) => x.endsWith('.icerik.json'))) {
      const g = f.replace('.icerik.json', '');
      const trYol = path.join(SK, 'info-tr', `${g}.icerik.tr.json`);
      if (!fs.existsSync(trYol)) continue;
      const en = new Map(yapraklar(JSON.parse(fs.readFileSync(path.join(SK, 'info', f), 'utf8')).sayfalar));
      const tr = new Map(yapraklar(JSON.parse(fs.readFileSync(trYol, 'utf8')).sayfalar));
      for (const [y, v] of en) if (tr.has(y)) cift.push([`info ${g} ${y}`, v, tr.get(y)!]);
    }
    for (const f of fs.readdirSync(path.join(SK, 'i18n/en')).filter((x) => x.endsWith('.json'))) {
      const en = JSON.parse(fs.readFileSync(path.join(SK, 'i18n/en', f), 'utf8')) as Record<string, string>;
      const trYol = path.join(SK, 'i18n/tr', f);
      const tr = fs.existsSync(trYol) ? (JSON.parse(fs.readFileSync(trYol, 'utf8')) as Record<string, string>) : {};
      for (const [k, v] of Object.entries(en)) if (k in tr) cift.push([`i18n ${f} ${k}`, v, tr[k]]);
    }
    const keeperli = cift.filter(([, en]) => /keeper/i.test(en));
    for (const [ad, , tr] of keeperli) {
      if (!/koruyucu/i.test(tr) || /Keeper/.test(tr) || /sahib/i.test(tr)) ihlal.push(`${ad}: ${tr}`);
    }
    for (const [ad, , tr] of cift) if (/\bKeeper\b/.test(tr)) ihlal.push(`${ad}: ${tr}`);
    expect([...new Set(ihlal)]).toEqual([]);
    // Vakum çapası: EN'i keeper diyen eşli satır sayısı (ⓘ + i18n).
    expect(keeperli.length).toBeGreaterThanOrEqual(10);
  });

  test('P4 onay 66 + 68: üç satır ONAY → iki defter boş (ters kural); mühürler onaylı bayt', () => {
    const defter = JSON.parse(fs.readFileSync(path.join(SK, 'info-tr-onay.json'), 'utf8'));
    expect(defter.onaysiz.tr).not.toContain('overlay:overlay.throne.nasil[0]');
    expect(defter.onaysiz.tr).not.toContain('overlay:overlay.throne.nedir');
    // Blok 372 (KARAR 58 b + 57) ⓘ `wallet.activity` nasil[0] «reforge bedelleri» → «Quantum Reforge vuruşları» yazdı;
    // yazan onaylamaz (KARAR 81 c); onay 72 (`DENETIM-TR-ONAY-72-SERVER-2026-10-16.md` §A #1, başka göz) ONAY → defter yine boş
    // (onaylı bayt + mühür `soz-372` W1 · W3; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(defter.onaysiz.tr).not.toContain('wallet:wallet.activity.nasil[0]');
    // Blok 372 (KARAR 116 f) ⓘ `ch.activity.lfa.nasil[4]` «Doktrin relikleri» → «Doktrin hattından relic» yazdı;
    // yazan onaylamaz (KARAR 81 c); onay 73 (`DENETIM-TR-ONAY-73-SERVER-2026-10-22.md` §A #1, başka göz) ONAY → defter yine boş
    // (onaylı bayt `soz-372` R5; ters kural: satır deftere geri yazılırsa kırmızı)
    expect(defter.onaysiz.tr).not.toContain('ch:ch.activity.lfa.nasil[4]');
    // Blok 374 (KARAR 118 a · d + onay 73 §D-1) 20 ⓘ alanı yazdı; onay 76 (başka göz) 21/21 ONAY → defterde değil
    // (ters kural `soz-374` L1 + mutasyon M16). Blok 374 devamı (KARAR 118 d kalanı) 6 ⓘ alanı yazdı; onay 77 5 ONAY +
    // 1 DÜZELT; KARAR 59 e 12 ⓘ + 2 i18n yazdı → defterde ortak liste `soz-374.defter.ts` (`soz-374` L3 · L4; onay 79 okur)
    expect(defter.onaysiz.tr).toEqual(SOZ_374_INFO_ONAYSIZ);
    expect(defter.muhur.tr['overlay:overlay.throne.nasil[0]']).toBe('b041d6dab5b2');
    expect(defter.muhur.tr['overlay:overlay.throne.nedir']).toBe('c9fd6a97fb5a');
    const manifest = JSON.parse(fs.readFileSync(path.join(SK, 'index.json'), 'utf8'));
    // Blok 374 (KARAR 118 a) i18n `ajan:sozluk.leverage` «ekipmandır» → «teçhizattır» yazdı; onay 76 ONAY → defter yine boş (`soz-374` L2); KARAR 59 e 2 anahtar yazdı → ortak liste (`soz-374` L4; onay 79)
    expect(manifest.i18n.onaysiz.tr).toEqual(SOZ_374_I18N_ONAYSIZ);
  });
});
