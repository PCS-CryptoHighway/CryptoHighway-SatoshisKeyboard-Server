/**
 * SK TR DİLİMİ · Blok 166 (2026-10-09; KARAR 57, 81, 52)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kuyruktan gelen dört aynı-rol bulgusu (iOS 150/155/156/161 raporları):
 *
 *   Y  "slot" (eşyanın/hedefin oturduğu yer) TR oyuncu metninde **yuva**.
 *      Plan §0.3 + Blok 140 onayı "Crypto yuvası"nı kanon yaptı (I2–I18);
 *      Sefer üç yuvası, Çıplak Zincir notu ve Av Defteri hak tanımı aynı rol.
 *      Solana "slot"u (blok zamanı, `kaynak-izi`) başka roldür, kalır.
 *      Y1 tarama: TR i18n + ⓘ TR + içerik modüllerinin TR alanlarında "slot" 0
 *      Y2 sabit: Sefer yuva adları ve iki cümle bayt bayt
 */
import fs from 'fs';
import path from 'path';
import { SEFER_SLOTLARI, SEFER_METINLERI, SEFER_COGUL } from '../../src/features/sefer/sefer.icerik';
import { YUZEY_METINLERI } from '../../src/content/ciplak-zincir/ciplak-zincir.yuzey';
import { METINLER as AV_METINLER, SLOTLAR as AV_SLOTLAR } from '../../src/content/av-defteri/av-defteri.icerik';
import { CINS_AD, cinsAd } from '../../src/core/i18n/content-hydrate';

const KOK = path.resolve(__dirname, '../..');
const SK = path.join(KOK, 'src/content/sk');

/** Bir JSON dizinindeki bütün dize değerleri (dosya › yol). */
function jsonDizeleri(dizin: string): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const yuru = (v: unknown, yer: string) => {
    if (typeof v === 'string') out.push([yer, v]);
    else if (Array.isArray(v)) v.forEach((x, i) => yuru(x, `${yer}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) yuru(x, `${yer}.${k}`);
  };
  for (const f of fs.readdirSync(dizin).filter((f) => f.endsWith('.json'))) {
    yuru(JSON.parse(fs.readFileSync(path.join(dizin, f), 'utf8')), f);
  }
  return out;
}

/** Bir nesne ağacında TR alanları: `tr` · `…Tr` · `…TR` · `trMetin`. */
function trAlanlari(v: unknown, yer = ''): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  if (Array.isArray(v)) v.forEach((x, i) => out.push(...trAlanlari(x, `${yer}[${i}]`)));
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (typeof x === 'string' && /^(tr|trMetin)$|Tr$|TR$/.test(k)) out.push([`${yer}.${k}`, x]);
      else out.push(...trAlanlari(x, `${yer}.${k}`));
    }
  }
  return out;
}

const SLOT = /slot/i;

describe('Blok 166 · Y — TR "slot" → yuva', () => {
  it('Y1 TR i18n + ⓘ TR + Sefer/Çıplak Zincir/Av Defteri TR alanlarında "slot" 0', () => {
    const aday: Array<[string, string]> = [
      ...jsonDizeleri(path.join(SK, 'i18n/tr')).map(([y, s]) => [`i18n/tr/${y}`, s] as [string, string]),
      ...jsonDizeleri(path.join(SK, 'info-tr'))
        // `inventory.slots` bir sayfa ANAHTARIDIR (metin değil); değer taranır.
        .map(([y, s]) => [`info-tr/${y}`, s] as [string, string]),
      ...trAlanlari(SEFER_SLOTLARI, 'SEFER_SLOTLARI'),
      ...trAlanlari(SEFER_METINLERI, 'SEFER_METINLERI'),
      ...trAlanlari(YUZEY_METINLERI, 'ciplak.YUZEY_METINLERI'),
      ...trAlanlari(AV_METINLER, 'av.METINLER'),
      ...trAlanlari(AV_SLOTLAR, 'av.SLOTLAR'),
    ];
    expect(aday.length).toBeGreaterThan(500);
    expect(aday.filter(([, s]) => SLOT.test(s))).toEqual([]);
  });

  it('Y2 Sefer yuva adları + iki cümle', () => {
    expect(SEFER_SLOTLARI.map((s) => s.tr)).toEqual(['BİRİNCİ YUVA', 'İKİNCİ YUVA', 'ÜÇÜNCÜ YUVA']);
    expect(SEFER_SLOTLARI.map((s) => s.en)).toEqual(['FIRST SLOT', 'SECOND SLOT', 'THIRD SLOT']);
    expect(YUZEY_METINLERI.find((m) => m.kimlik === 'notaDogrulama')?.tr).toBe(
      'Sunucu zaten gördüğünden okur: üç yuva ve rozet pasifi. Beyan edecek bir şey yok.',
    );
    const hak = AV_METINLER.find((m) => m.kimlik === 'hak-tanimi') as unknown as { trMetin: string };
    expect(hak.trMetin.startsWith('Boş bir yuvaya koyduğun ilk hedef bedelsizdir.')).toBe(true);
  });
});

/**
 * Q  ⓘ terminal: deneme klavyesinin döndüğü yer ve tüketilen klavye malzemesi
 *    ekranın adıyla anılır (KARAR 57 f; `paket.blurb.scroll` emsali "Quantum
 *    Reforge materials"). EN + TR aynı rol, 4 satır.
 */
describe('Blok 166 · Q — ⓘ terminal "forge" → Quantum Reforge', () => {
  const sayfa = (dil: 'info' | 'info-tr', d: string) =>
    JSON.parse(fs.readFileSync(path.join(SK, dil, d), 'utf8')).sayfalar as Record<string, { nasil: string[] }>;
  const EN = sayfa('info', 'terminal.icerik.json');
  const TR = sayfa('info-tr', 'terminal.icerik.tr.json');
  it('Q1 terminal.equip deneme dönüşü', () => {
    expect(EN['terminal.equip'].nasil[3]).toBe(
      'Trial keyboards are marked trial: Fun only, and they go back to the Quantum Reforge when the trial ends.',
    );
    expect(TR['terminal.equip'].nasil[3]).toBe(
      "Deneme klavyeleri deneme diye işaretlidir: yalnız Fun'da kullanılır ve deneme bitince Quantum Reforge'a döner.",
    );
  });
  it('Q2 terminal.battery malzeme', () => {
    expect(EN['terminal.battery'].nasil).toContain('Batteries on a keyboard used up as Quantum Reforge material are lost with it.');
    expect(TR['terminal.battery'].nasil).toContain('Quantum Reforge malzemesi olarak tüketilen klavyedeki bataryalar onunla gider.');
  });
});

/**
 * K  Classic katalog eşyası "Keyboard" (Standard klavye; iOS envanteri
 *    `formatItemName` ile "+9 Keyboard" basıyordu) TR'de **Klavye** (KARAR 57 d:
 *    eşya TR klavye). [K] yasası (adlar çevrilmez) özel adlar için kalır
 *    (Blok 128 ayrımı: Spear of Dawn, RefineMaster, Satoshi's Keyboard <Kademe>);
 *    istisna yalnız cins ad haritasıdır ve kodda yaşar (DB yazması yok).
 *    Uç kanıtı `tests/i18n/content-hydrate.test.ts` "Blok 166 cins ad".
 */

describe('Blok 166 · K — katalog cins adı TR klavye', () => {
  it('K1 harita dar: yalnız Classic KEYBOARD', () => {
    expect(CINS_AD).toEqual({ KEYBOARD: { tr: 'Klavye' } });
  });
  it('K2 tr/tr-TR → Klavye; en/boş → kaynak; başka kod → kaynak', () => {
    expect(cinsAd('KEYBOARD', 'Keyboard', 'tr')).toBe('Klavye');
    expect(cinsAd('KEYBOARD', 'Keyboard', 'tr-TR')).toBe('Klavye');
    expect(cinsAd('KEYBOARD', 'Keyboard', 'en')).toBe('Keyboard');
    expect(cinsAd('KEYBOARD', 'Keyboard', undefined)).toBe('Keyboard');
    expect(cinsAd('ITM_011', 'Spear of Dawn', 'tr')).toBe('Spear of Dawn');
    expect(cinsAd('SK_KEYBOARD', "Satoshi's Keyboard Standard +9", 'tr')).toBe("Satoshi's Keyboard Standard +9");
    expect(cinsAd(null, 'Keyboard', 'tr')).toBe('Keyboard');
  });
});

/**
 * C  Çoğul (iOS Blok 156 SERVER işi): 8 `sk.*` anahtarında EN tekil yoktu
 *    ("1 relics" kusuru). Katalog i18next v4 `_one/_other` taşır; manifest ›
 *    `i18n.cogul` sayıyı hangi `{{pN}}`nin söylediğini yazar; tüketici
 *    `t(k, { pN: n, count: n })` çağırır. TR: Türkçede sayıdan sonra ad tekildir
 *    → TR one = other, bayt bayt eski TR (okunmuş cümle; yeni `_one` satırı
 *    yine de yazanın onayı değildir → `onaysiz.tr` defterinde, KARAR 81).
 *    Sefer içerik modülü (ham sözlük, `/sefer/durum` › `katalog.metinler`)
 *    aynı kuralı `…Bir…` alanlarıyla taşır; mevcut alanlar `other` biçimidir.
 *
 *    ⚠ `i18next` bu depoda kurulu DEĞİL (node_modules/i18next yok): çözüm
 *    i18next v4'ün kuralıyla elle yapılır — `Intl.PluralRules(dil).select(count)`
 *    → `K_<kategori>`, sonra `{{pN}}` yerleştirme.
 */
const katalog = (dil: 'en' | 'tr', g: string): Record<string, string> =>
  JSON.parse(fs.readFileSync(path.join(SK, 'i18n', dil, `${g}.json`), 'utf8'));
/** i18next v4 çoğul çözümü (compatibilityJSON v4, keySeparator false, nsSeparator ':'). */
function t(dil: 'en' | 'tr', gk: string, ops: Record<string, number>): string {
  const [g, k] = [gk.slice(0, gk.indexOf(':')), gk.slice(gk.indexOf(':') + 1)];
  const d = katalog(dil, g);
  const kat = new Intl.PluralRules(dil).select(ops.count);
  const deger = d[`${k}_${kat}`] ?? d[`${k}_other`] ?? d[k];
  if (deger === undefined) return gk; // i18next eksik anahtarda adı basar
  return deger.replace(/\{\{(\w+)\}\}/g, (_, p: string) => String(ops[p]));
}
const COGUL_BEKLENEN: Record<string, string> = {
  'arcade:tahta.oyuncu': 'p1',
  'arcade:tahta.tur': 'p1',
  'boards:puan': 'p1',
  'ors:adalet.atis': 'p1',
  'ors:adalet.tutuyor': 'p2',
  'ors:adalet.tutmuyor': 'p2',
  'ors:merdiven.seviye': 'p1',
  'train:p02.olcum': 'p1',
};

describe('Blok 166 · C — çoğul', () => {
  const man = JSON.parse(fs.readFileSync(path.join(SK, 'index.json'), 'utf8')).i18n;

  it('C1 manifest cogul = 8 anahtar + sayı yer tutucusu; bicim.cogul açıklaması', () => {
    expect(man.cogul).toEqual(COGUL_BEKLENEN);
    expect(man.bicim.cogul).toMatch(/_one/);
    expect(man.bicim.cogul).toMatch(/stringsdict/);
  });

  it('C2 EN tekil/çoğul (count = ilan edilen pN)', () => {
    const tablo: Array<[string, Record<string, number>, string]> = [
      ['arcade:tahta.oyuncu', { p1: 1, count: 1 }, '1 player today'],
      ['arcade:tahta.oyuncu', { p1: 5, count: 5 }, '5 players today'],
      ['arcade:tahta.tur', { p1: 1, count: 1 }, '1 round'],
      ['arcade:tahta.tur', { p1: 3, count: 3 }, '3 rounds'],
      ['boards:puan', { p1: 1, count: 1 }, '1 pt'],
      ['boards:puan', { p1: 0, count: 0 }, '0 pts'],
      ['ors:adalet.atis', { p1: 1, count: 1 }, '1 roll'],
      ['ors:adalet.atis', { p1: 12, count: 12 }, '12 rolls'],
      ['ors:adalet.tutuyor', { p1: 1, p2: 1, count: 1 }, '1 of 1 revealed roll matches ✓'],
      ['ors:adalet.tutuyor', { p1: 1, p2: 4, count: 4 }, '1 of 4 revealed rolls match ✓'],
      ['ors:adalet.tutmuyor', { p1: 0, p2: 1, count: 1 }, '0 of 1 revealed roll matches ✗'],
      ['ors:adalet.tutmuyor', { p1: 2, p2: 3, count: 3 }, '2 of 3 revealed rolls match ✗'],
      ['ors:merdiven.seviye', { p1: 1, count: 1 }, '1 level'],
      ['ors:merdiven.seviye', { p1: 7, count: 7 }, '7 levels'],
      ['train:p02.olcum', { p1: 1, p2: 0, p3: 1, count: 1 }, 'Opens after 1 trade · now 0/1'],
      ['train:p02.olcum', { p1: 5, p2: 2, p3: 5, count: 5 }, 'Opens after 5 trades · now 2/5'],
    ];
    expect(tablo.map(([k, o]) => t('en', k, o))).toEqual(tablo.map(([, , b]) => b));
  });

  it('C3 TR: count 1 ve çok aynı tekil ad (eski TR bayt bayt)', () => {
    const tablo: Array<[string, Record<string, number>, string]> = [
      ['arcade:tahta.oyuncu', { p1: 1, count: 1 }, 'bugün 1 oyuncu'],
      ['arcade:tahta.oyuncu', { p1: 5, count: 5 }, 'bugün 5 oyuncu'],
      ['arcade:tahta.tur', { p1: 1, count: 1 }, '1 tur'],
      ['boards:puan', { p1: 1, count: 1 }, '1 puan'],
      ['ors:adalet.atis', { p1: 1, count: 1 }, '1 atış'],
      ['ors:adalet.tutuyor', { p1: 1, p2: 1, count: 1 }, '1 / 1 açık atış tutuyor ✓'],
      ['ors:adalet.tutmuyor', { p1: 2, p2: 3, count: 3 }, '2 / 3 açık atış tutuyor ✗'],
      ['ors:merdiven.seviye', { p1: 1, count: 1 }, '1 seviye'],
      ['train:p02.olcum', { p1: 1, p2: 0, p3: 1, count: 1 }, '1 işlemde açılır · şu an 0/1'],
      ['train:p02.olcum', { p1: 5, p2: 2, p3: 5, count: 5 }, '5 işlemde açılır · şu an 2/5'],
    ];
    expect(tablo.map(([k, o]) => t('tr', k, o))).toEqual(tablo.map(([, , b]) => b));
  });

  it('C4 TR `_one` satırları onaysız defterinde (yazan onaylamaz); `_other` = okunmuş eski TR, defterde değil', () => {
    const d: string[] = man.onaysiz.tr;
    const bir = Object.keys(COGUL_BEKLENEN).map((gk) => `${gk}_one`);
    expect(bir.filter((b) => !d.includes(b))).toEqual([]);
    expect(Object.keys(COGUL_BEKLENEN).map((gk) => `${gk}_other`).filter((b) => d.includes(b))).toEqual([]);
  });

  it('C5 Sefer: Bir (one) alanları; sayıyı söyleyen yer tutucu; TR one = other', () => {
    const M = SEFER_METINLERI as unknown as Record<string, string>;
    expect(SEFER_COGUL).toEqual({ donusAlt: 'saat', kalibrasyonSayac: 'hedef' });
    expect(M.donusAltBirEn).toBe('{saat} hour without it. This is what the absence paid.');
    expect(M.donusAltEn).toBe('{saat} hours without it. This is what the absence paid.');
    expect(M.kalibrasyonSayacBirEn).toBe('{atilan} / {hedef} chain');
    expect(M.kalibrasyonSayacEn).toBe('{atilan} / {hedef} chains');
    for (const [ad, p] of Object.entries(SEFER_COGUL)) {
      expect([ad, M[`${ad}BirTr`]]).toEqual([ad, M[`${ad}Tr`]]);
      expect([ad, M[`${ad}BirEn`] !== M[`${ad}En`], M[`${ad}BirEn`].includes(`{${p}}`)]).toEqual([ad, true, true]);
    }
    // one ⇔ değer === 1 (EN kuralı, Intl ile aynı)
    expect(new Intl.PluralRules('en').select(1)).toBe('one');
    expect(new Intl.PluralRules('en').select(2)).toBe('other');
  });
});
