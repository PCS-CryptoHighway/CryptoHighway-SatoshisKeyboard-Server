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
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { SEFER_SLOTLARI, SEFER_METINLERI, SEFER_COGUL } from '../../src/features/sefer/sefer.icerik';
import { YUZEY_METINLERI } from '../../src/content/ciplak-zincir/ciplak-zincir.yuzey';
import { METINLER as AV_METINLER, SLOTLAR as AV_SLOTLAR } from '../../src/content/av-defteri/av-defteri.icerik';
import { CINS_AD, cinsAd } from '../../src/core/i18n/content-hydrate';
import { engelMetni } from '../../src/features/sk-forge/engel.rules';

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
  // Blok 534-d3 · Onay 163 DÜZELT: P05 defter satırı mum sayısı (`delayC`, P05-T030:647).
  'train:p05.mum': 'p1',
  // R3 kapanış ZAYIF #1 (Onay 193 EN): ders kartı süresi, sayı tur (p2); P04'te 1 → «1 ROUND».
  'train:kart.sure': 'p2',
  // P06 kapanış Z1 (TR + EN Onay 196): parçalı kalıbın kart süresi, aralık başına anahtar; sayı parça (p1).
  'train:kart.yayma.1m': 'p1',
  'train:kart.yayma.1h': 'p1',
  'train:kart.yayma.4h': 'p1',
  'train:kart.yayma.1d': 'p1',
  // S-P14-2c (K7; Onay 229 ONAY, TR one = other): P14 kart adım sayısı (p1) — P06 `kart.yayma` biçimi, «STEP / ADIM».
  'train:kart.adim.1m': 'p1',
  'train:kart.adim.1h': 'p1',
  'train:kart.adim.1d': 'p1',
  // S-P14-2d (548 eki; Onay 236 ONAY, TR one = other): P14 dolum defteri sayacı — adım sayısı (p1).
  'train:p14.defter.sayac': 'p1',
  // KUYRUK (Onay 200, yalnız EN tekil): Events başlığı açık piyasa sayısı; «1 OPEN MARKETS» → «1 OPEN MARKET».
  'events:acikSayisi': 'p1',
  // S-P09-1 (Onay 210, TR one = other): P09 kart okuma sayısı · SPACE kalan mum · cümle eşiği (p1 sayı).
  'train:kart.okuma': 'p1',
  'train:p09.cumleSonra': 'p1',
  'train:p09.kilit.SPACE': 'p1',
  // S-P04k (Onay 218, TR one = other): P04 kartı en çok bölge sayısı (p2).
  'train:kart.bolge': 'p2',
  // S-P10-1 (Onay 220 bekliyor, TR one = other): P10 kart tahmin sayısı (p1).
  'train:kart.tahmin': 'p1',
  // P10 KUYRUK K10 (546; EN one yeni bayt yalnız «guess», TR one = other onaylı bayt): boş karnenin ölçülen tahmin eşiği (p1).
  'train:p10.karne.bos': 'p1',
  // S-P11-1 (Onay 223 ONAY, TR one = other): P11 kart tur sayısı (p1) · kalan tur (p1).
  'train:kart.mumSecimi': 'p1',
  'train:p11.kalan': 'p1',
  // S-P12-1 (Onay 226 ONAY, TR one = other): P12 ayna tur sayısı (p1) · kalan tur (p1).
  'train:p12.turSayisi': 'p1',
  'train:p12.kalan': 'p1',
  // S-P12-2 (orkestra 11-07, TR one = other): P12 cümle 2 «n hâlâ izleniyor» (p1) — Onay 232 ONAY.
  'train:p12.cumle.izleniyor': 'p1',
  // S-P16-1n (Onay 242 ONAY, TR one = other): P16 kart itki sayısı (p1) — «6 IMPULSES · 3 COINS · 15M».
  'train:kart.itki': 'p1',
  // S-P18-1 (Onay 243 ONAY, TR one = other): P18 kart pencere sayısı «n WINDOWS · 3 COINS · 15M» (p1) · nöbet sayacı (p1).
  'train:p18.kart.sefer': 'p1',
  'train:p18.sayac': 'p1',
};

describe('Blok 166 · C — çoğul', () => {
  const man = JSON.parse(fs.readFileSync(path.join(SK, 'index.json'), 'utf8')).i18n;

  it('C1 manifest cogul = 33 anahtar + sayı yer tutucusu; bicim.cogul açıklaması', () => {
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
      ['train:p05.mum', { p1: 1, count: 1 }, '1 candle'],
      ['train:p05.mum', { p1: 0, count: 0 }, '0 candles'],
      ['train:kart.sure', { p1: 96, p2: 1, count: 1 }, '96 CANDLES · 1 ROUND'],
      ['train:kart.sure', { p1: 60, p2: 30, count: 30 }, '60 CANDLES · 30 ROUNDS'],
      ['train:kart.yayma.1m', { p1: 1, count: 1 }, '1 MINUTE · 1 SLICE A MINUTE'],
      ['train:kart.yayma.1m', { p1: 4, count: 4 }, '4 MINUTES · 1 SLICE A MINUTE'],
      ['train:kart.yayma.1h', { p1: 1, count: 1 }, '1 HOUR · 1 SLICE AN HOUR'],
      ['train:kart.yayma.1h', { p1: 10, count: 10 }, '10 HOURS · 1 SLICE AN HOUR'],
      ['train:kart.yayma.4h', { p1: 1, count: 1 }, '1 SLICE · 1 EVERY 4 HOURS'],
      ['train:kart.yayma.4h', { p1: 14, count: 14 }, '14 SLICES · 1 EVERY 4 HOURS'],
      ['train:kart.yayma.1d', { p1: 1, count: 1 }, '1 DAY · 1 SLICE A DAY'],
      ['train:kart.yayma.1d', { p1: 7, count: 7 }, '7 DAYS · 1 SLICE A DAY'],
      ['train:kart.adim.1d', { p1: 1, count: 1 }, '1 DAY · 1 STEP A DAY'],
      ['train:kart.adim.1d', { p1: 30, count: 30 }, '30 DAYS · 1 STEP A DAY'],
      ['events:acikSayisi', { p1: 1, count: 1 }, '1 OPEN MARKET'],
      ['events:acikSayisi', { p1: 12, count: 12 }, '12 OPEN MARKETS'],
      ['train:p10.karne.bos', { p1: 1, count: 1 }, 'No round finished yet. Rewards come after 1 measured guess.'],
      ['train:p10.karne.bos', { p1: 5, count: 5 }, 'No round finished yet. Rewards come after 5 measured guesses.'],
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
      ['ors:adalet.tutuyor', { p1: 1, p2: 1, count: 1 }, '1 / 1 açıklanan atış tutuyor ✓'],
      ['ors:adalet.tutmuyor', { p1: 2, p2: 3, count: 3 }, '2 / 3 açıklanan atış tutuyor ✗'],
      ['ors:merdiven.seviye', { p1: 1, count: 1 }, '1 seviye'],
      ['train:p02.olcum', { p1: 1, p2: 0, p3: 1, count: 1 }, '1 işlemde açılır · şu an 0/1'],
      ['train:p02.olcum', { p1: 5, p2: 2, p3: 5, count: 5 }, '5 işlemde açılır · şu an 2/5'],
      ['train:p05.mum', { p1: 1, count: 1 }, '1 mum'],
      ['train:p05.mum', { p1: 0, count: 0 }, '0 mum'],
      ['train:kart.sure', { p1: 96, p2: 1, count: 1 }, '96 MUM · 1 TUR'],
      ['train:kart.sure', { p1: 60, p2: 30, count: 30 }, '60 MUM · 30 TUR'],
      ['train:kart.yayma.1m', { p1: 1, count: 1 }, '1 DAKİKA · DAKİKADA 1 PARÇA'],
      ['train:kart.yayma.1m', { p1: 4, count: 4 }, '4 DAKİKA · DAKİKADA 1 PARÇA'],
      ['train:kart.yayma.1h', { p1: 10, count: 10 }, '10 SAAT · SAATTE 1 PARÇA'],
      ['train:kart.yayma.4h', { p1: 14, count: 14 }, '14 PARÇA · 4 SAATTE 1'],
      ['train:kart.yayma.1d', { p1: 1, count: 1 }, '1 GÜN · GÜNDE 1 PARÇA'],
      ['train:kart.yayma.1d', { p1: 7, count: 7 }, '7 GÜN · GÜNDE 1 PARÇA'],
      ['train:kart.adim.1d', { p1: 30, count: 30 }, '30 GÜN · GÜNDE 1 ADIM'],
      ['events:acikSayisi', { p1: 1, count: 1 }, '1 AÇIK PİYASA'],
      ['events:acikSayisi', { p1: 12, count: 12 }, '12 AÇIK PİYASA'],
      ['train:p10.karne.bos', { p1: 1, count: 1 }, 'Henüz biten tur yok. Ödül 1 ölçülen tahminden sonra gelir.'],
      ['train:p10.karne.bos', { p1: 5, count: 5 }, 'Henüz biten tur yok. Ödül 5 ölçülen tahminden sonra gelir.'],
    ];
    expect(tablo.map(([k, o]) => t('tr', k, o))).toEqual(tablo.map(([, , b]) => b));
  });

  it('onay 200: Events açık piyasa sayısı EN tekil satırı (events:acikSayisi_one «OPEN MARKET») onaylı baytta (sha256[:12]); TR tek biçim', () => {
    const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
    expect(sha(katalog('en', 'events')['acikSayisi_one']!)).toBe('8cd6b252dfef');
    expect(katalog('tr', 'events')['acikSayisi_one']).toBe(katalog('tr', 'events')['acikSayisi_other']);
  });

  it('C4 TR `_one` satırları Blok 204 okudu (§E 8/8 ONAY), Blok 206 defterden çıkardı; `_other` hiç defterde değil', () => {
    // 166'da yazanın satırıydı (KARAR 81) → defterdeydi; taze okuma `DENETIM-TR-ONAY-4-2026-10-12` §E.
    // Blok 506 (KUYRUK 4): ORS tutuyor/tutmuyor TR'si yeni baytta («açıklanan atış»); onay 152 (7/7) satırları defterden
    // çıkardı → B506 adlı istisnası kaldırıldı (`ors-soz-506` D1 onaylı bayt mührü).
    // Blok 534-d3: `train:p05.mum` yeni doğdu (Onay 163 EN DÜZELT); `_one` + `_other` TR'si yeni bayttı → Onay 164'e kadar
    // defterdeydi (adlı istisna). Blok 534-d4: Onay 164 6/6 ONAY → satırlar defterden çıktı, istisna kalktı.
    // P06 kapanış Z1: `train:kart.yayma.*` TR'si yeni bayttı → Onay 196'ya kadar defterdeydi (adlı istisna). Onay 196 8/8 ONAY
    // → satırlar defterden çıktı, istisna kalktı.
    // S-P10-1: `train:kart.tahmin` yeni doğdu; `_one` + `_other` TR'si Onay 220'ye kadar defterdeydi (adlı istisna). Onay 220
    // ONAY → satırlar defterden çıktı, istisna kalktı.
    // S-P11-1: `train:kart.mumSecimi` + `train:p11.kalan` yeni doğdu; `_one` + `_other` TR'si Onay 223'e kadar defterdeydi (adlı
    // istisna). Onay 223 ONAY → satırlar defterden çıktı, istisna kalktı.
    // S-P12-1: `train:p12.turSayisi` + `train:p12.kalan` yeni doğdu; `_one` + `_other` TR'si Onay 226'ya kadar defterdeydi (adlı
    // istisna). Onay 226 ONAY → satırlar defterden çıktı, istisna kalktı.
    // S-P12-2: `train:p12.cumle.izleniyor` yeni doğdu; `_one` + `_other` TR'si Onay 232'ye kadar defterdeydi (adlı istisna).
    // Onay 232 ONAY → satırlar defterden çıktı, istisna kalktı.
    // S-P18-1: `train:p18.kart.sefer` + `train:p18.sayac` yeni doğdu; `_one` + `_other` TR'si Onay 243'e kadar defterdeydi (adlı
    // istisna). Onay 243 ONAY → satırlar defterden çıktı, istisna kalktı.
    const d: string[] = man.onaysiz.tr;
    const okunmus = Object.keys(COGUL_BEKLENEN);
    expect(okunmus.map((gk) => `${gk}_one`).filter((b) => d.includes(b))).toEqual([]);
    expect(okunmus.map((gk) => `${gk}_other`).filter((b) => d.includes(b))).toEqual([]);
  });

  it('C6 Blok 166 (TR onay okuması 3 §C3 R1) secici.trial\'ı okudu → defterden çıktı; defterde yalnız yazılmamış/okunmamış satır', () => {
    const d: string[] = man.onaysiz.tr;
    expect(d).not.toContain('ors:secici.trial');
    expect(katalog('tr', 'ors')['secici.trial']).toBe('Deneme · reforge edilemez');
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

/**
 * D  KARAR 89 (Denetim Blok 168 `DENETIM-TR-ONAY-3-2026-10-09.md` §D (c) + §G G-1):
 *    «"Fiyat kımıldamadı" rolünün TR sözü "düz"; "Başa baş" yalnız break-even
 *    rolünde» (DERSLER.md KARAR 89); ⓘ "yatay dahil" → "düz dahil". Kapsamı
 *    düz-sonuç rolüdür. "Yatay" yalnız **yönsüz piyasa** rolünde kalır: ajan
 *    eğilimi (SIDEWAYS) + P09 rejimi (RANGE) — Onay 212 §C KARAR 16. G-1: ek
 *    kesmesi kanonu düz ' (gold'u); satır cümle başı → büyük harf.
 *    EN değişmez ("flat included" · "Connect your account…"); §D (d) "Nothing
 *    burns and no real money moves." açıklama cümlesi olarak kalır.
 */
describe('Blok 166 · D — KARAR 89', () => {
  const sayfa = (dil: 'info' | 'info-tr', d: string) =>
    JSON.parse(fs.readFileSync(path.join(SK, dil, d), 'utf8')).sayfalar as Record<string, { nasil: string[] }>;
  it('D1 strike.offer TR "düz dahil" + "Gold\'u…"; EN aynen', () => {
    const tr = sayfa('info-tr', 'strike.icerik.tr.json')['strike.offer'].nasil;
    const en = sayfa('info', 'strike.icerik.json')['strike.offer'].nasil;
    expect(tr[3]).toBe(
      // Blok 426 (KARAR 123 S2): strike → vuruş; «düz dahil» korunur.
      'İlk vuruşun kazanırsan +50 gold, kazanmazsan +25 gold öder, düz dahil; sonraki vuruşlar ödemez. Hiçbir şey yanmaz, gerçek para hareket etmez.',
    );
    expect(tr[4]).toBe("Gold'u her cihazda tutmak için hesabını Apple ya da Google ile bağla.");
    expect(en[3]).toBe(
      'Your first strike pays +50 gold for a win and +25 gold otherwise, flat included; later strikes pay none. Nothing burns and no real money moves.',
    );
    expect(en[4]).toBe('Connect your account with Apple or Google to keep the gold on every device.');
  });
  it('D2 aynı rol taraması: TR i18n + ⓘ TR\'de "yatay" yalnız yönsüz piyasa rolünde (ajan eğilimi + P09 rejimi); düz-sonuçta 0', () => {
    // Ölçülen (Blok 166): 3 eğilim geçişi. Onay 212 §C (KARAR 16): P09 YATAY = yönsüz piyasa (RANGE), aynı rol → 7 anahtar.
    const YONSUZ_PIYASA = new Set([
      'i18n/tr/ajan.json.egilim.yatay',
      'info-tr/agent.icerik.tr.json.sayfalar.agent.reading.nasil[0]',
      'info-tr/agent.icerik.tr.json.sayfalar.agent.reading.nasil[1]',
      'i18n/tr/train.json.p09.ipucu',
      'i18n/tr/train.json.p09.karar.YATAY',
      'i18n/tr/train.json.p09.durum.range',
      'i18n/tr/train.json.p09.isabet.yatay',
      'i18n/tr/train.json.p09.kuralOzet',
      'i18n/tr/train.json.p09.olay.range.dogru',
      'i18n/tr/train.json.p09.olay.range.yanlis',
      // X32 (2026-11-07): P09 ders ⓘ sayfası (pilot ⓘ sheet'i) — aynı P09 rejim rolü (TREND / YATAY = RANGE).
      'info-tr/train.icerik.tr.json.sayfalar.train.ders.p09.baslik',
      'info-tr/train.icerik.tr.json.sayfalar.train.ders.p09.nedir',
      'info-tr/train.icerik.tr.json.sayfalar.train.ders.p09.nasil[1]',
      'info-tr/train.icerik.tr.json.sayfalar.train.ders.p09.nasil[3]',
      'info-tr/train.icerik.tr.json.sayfalar.train.ders.p09.nasil[4]',
      // X77 (2026-11-09): P18 ders ⓘ sayfası — fiyat «yatay» = P18 okuma rolü (p18.json «0,3 birimin altında fiyat yataydır»).
      'info-tr/train.icerik.tr.json.sayfalar.train.ders.p18.nasil[2]',
      'info-tr/train.icerik.tr.json.sayfalar.train.ders.p18.nasil[3]',
      // S-P18-1 (orkestra 11-07 «(a) olur»): P18 bant satırı «flat / yatay» = fiyat yön almadı (yönsüz fiyat) — P09 YATAY ile aynı rol.
      'i18n/tr/train.json.p18.bant',
    ]);
    // §C ii'nin TEK adlı istisnası (genel gevşetme yok): P18 fiyat bandında EN «flat» = hareketsiz fiyat, düz-sonuç değil (pilot
    // P18-T095:755 baytı, Onay 139). Başka her «flat → yatay» satırı kırmızı kalır. C-P18 ⓘ satırı (pilot :367) i18n/info-tr'ye
    // girerse yalnız ADIYLA buraya eklenir. P18 TR Onay okumasında işaretli.
    // X77 (2026-11-09): C-P18 ⓘ satırları (pilot :367-368) adıyla girdi; aynı rol, Onay okumasında işaretli.
    const FLAT_ADLI_ISTISNA = new Set([
      'i18n/tr/train.json.p18.bant',
      'info-tr/train.icerik.tr.json.sayfalar.train.ders.p18.nasil[2]',
      'info-tr/train.icerik.tr.json.sayfalar.train.ders.p18.nasil[3]',
    ]);
    const aday = [
      ...jsonDizeleri(path.join(SK, 'i18n/tr')).map(([y, s]) => [`i18n/tr/${y}`, s] as [string, string]),
      ...jsonDizeleri(path.join(SK, 'info-tr')).map(([y, s]) => [`info-tr/${y}`, s] as [string, string]),
    ];
    const yatay = aday.filter(([, s]) => /yatay/i.test(s)).map(([y]) => y);
    expect(yatay.filter((y) => !YONSUZ_PIYASA.has(y))).toEqual([]);
    // Kalıcı kural (Onay 212 §C ii): EN eşi «flat» olan ya da `strike.*` sayfasındaki TR'de «yatay» 0 (düz-sonuç rolü).
    const en = new Map<string, string>([
      ...jsonDizeleri(path.join(SK, 'i18n/en')).map(([y, s]) => [`i18n/tr/${y}`, s] as [string, string]),
      ...jsonDizeleri(path.join(SK, 'info')).map(([y, s]) => [`info-tr/${y.replace(/^([^.]+)\.icerik\.json/, '$1.icerik.tr.json')}`, s] as [string, string]),
    ]);
    expect(yatay.filter((y) => !en.has(y))).toEqual([]); // vakum: her «yatay» satırının EN eşi bulundu
    expect(yatay.filter((y) => (/\bflat\b/i.test(en.get(y)!) && !FLAT_ADLI_ISTISNA.has(y)) || /^info-tr\/strike\./.test(y) || /\.strike\./.test(y))).toEqual([]);
    expect(aday.filter(([, s]) => /düz dahil/.test(s)).map(([y]) => y)).toEqual([
      'info-tr/strike.icerik.tr.json.sayfalar.strike.offer.nasil[3]',
    ]);
  });
  it('D3 G-1: TR i18n + ⓘ TR\'de kıvrık "gold’" 0 (kanon düz \')', () => {
    const aday = [...jsonDizeleri(path.join(SK, 'i18n/tr')), ...jsonDizeleri(path.join(SK, 'info-tr'))];
    expect(aday.filter(([, s]) => /gold’/i.test(s)).map(([y]) => y)).toEqual([]);
  });
});

/**
 * J  KARAR 90 (Denetim Blok 168 §F; KARAR 22 a · c · d): ⓘ gövdesinde (çizilen
 *    alanlar: baslik · nedir · nasil · prototip) üçüncü tarafın adı yok —
 *    karşılaştırma sayısı kalır, ad rol adına döner (swap yönlendiricisi ·
 *    zincir üstü kaldıraçlı borsa · tahmin piyasası); adın evi KAYNAK İZİ
 *    kaydıdır (`kaynak-izi/kayit.json`, değişmez). KARAR 22 (c) `dataSource`
 *    istisnası yalnız build'in gerçekten okuduğu canlı kaynak için (bugün
 *    Binance; Jupiter okunmuyor). Varlık adı JUP kalır. `urun` (SOR-J ayrı
 *    ölçüm) ve `dengeler` (lisans metni, Reader) bu kararın DIŞINDA.
 *    EN kesmesi 166'da kataloğun kanonu kıvrık ’ idi; Blok 206 (KARAR 91) iki dilde
 *    düz ' yaptı — satırlar düz ' ile kilitli.
 */
/** Blok 166 ölçümü: `marka/sozluk.json › koru` silinmeden ÖNCE bu dokuz yerde
 *  korunan adlar ("Jupiter", "Jupiter Perps", "Jupiter Predict") — hepsi
 *  "Jupiter" kökünü taşır; marka deseninin geri kalanı (Phantom · MetaMask ·
 *  Reown · Kora · WalletConnect) çizilen alanda zaten korunmuyordu. */
const KORU_ONCESI_AD = /\b(Jupiter|Phantom|MetaMask|Reown|Kora|WalletConnect)\b/;
const CIZILEN = ['baslik', 'nedir', 'nasil', 'prototip'] as const;
/** J1–J9: [dosya kökü, sayfa, alan, indis | null, EN, TR] (§F tablo · KARAR 90). */
const J_SATIRLARI: ReadonlyArray<readonly [string, string, string, number | null, string, string]> = [
  ['transparency', 'transparency.referral', 'nasil', 1,
    "The game's referral fee is between 50 and 255 basis points; the swap router keeps 20% of it.",
    "Oyunun yönlendirme ücreti 50 ile 255 baz puan arasıdır; swap yönlendiricisi bunun %20'sini tutar."],
  ['arcade', 'arcade.pool', 'nasil', 4,
    // Blok 206 (TR onay 4 §F F1): tek bir piyasanın ücreti.
    'No fee comes out of winnings (a real prediction market takes 1%; this game takes none).',
    'Kazançtan ücret kesilmez (gerçek bir tahmin piyasası %1 alır; bu oyun almaz).'],
  ['vote', 'vote.weight', 'nasil', 1,
    'KEYS locked for the vote add one to one and come back when it ends, like staked JUP.',
    'Oy için kilitlenen KEYS bire bir eklenir ve bitince döner, stake edilen JUP gibi.'],
  ['vote', 'vote.company', 'nasil', 0,
    "On one large on-chain exchange, team wallets' voting power broke trust and paused voting.",
    'Büyük bir zincir üstü borsada takım cüzdanlarının oy gücü güveni kırdı ve oylamayı durdurdu.'],
  ['vote', 'vote.markets', 'nasil', 0,
    // Blok 206 (TR onay 4 §F F13): okunmayan fiyat kaynağının adı yok (KARAR 90).
    "A price from an on-chain price oracle, verified on the swap router's token list, above the organic score bar, and enough volume and pool depth.",
    "Zincir üstü bir fiyat oracle'ından fiyat, swap yönlendiricisinin token listesinde doğrulanmış, organik skor çıtasının üstünde, yeterli hacim ve havuz derinliği."],
  ['vote', 'vote.markets', 'nasil', 1,
    "Organic score is the swap router's 0–100 score that filters out bot and copy trades, keeping bot-inflated tokens out.",
    'Organik skor, swap yönlendiricisinin bot ve kopya işlemlerini süzen 0–100 skorudur; botla şişirilmiş token dışarıda kalır.'],
  ['token', 'token.card', 'nasil', 1,
    "Top holders' share, organic buyers, organic score (0–100, bot trades filtered) and swap-router verification.",
    'En büyük sahiplerin payı, organik alıcılar, organik skor (0–100, bot işlemleri süzülür) ve swap yönlendiricisi doğrulaması.'],
  ['terminal', 'terminal.leverage', 'nasil', 6,
    "Primal Ancient Legendary 250x (an on-chain perps exchange's cap)",
    'Primal Ancient Legendary 250x (zincir üstü kaldıraçlı borsanın tavanı)'],
  ['events', 'events.page', 'nedir', null,
    'Crypto line events inside the Arcade: will BTC, ETH or SOL finish above a line? Sports and economics events from a prediction market are a design, not in the game yet.',
    "Arcade'in içinde kripto çizgi olayları: BTC, ETH ya da SOL bir çizginin üstünde mi kapanacak? Bir tahmin piyasasının spor ve ekonomi olayları tasarım, henüz oyunda değil."],
];

describe('Blok 166 · J — KARAR 90', () => {
  type Sayfa = Record<string, unknown>;
  const sayfalar = (dil: 'info' | 'info-tr'): Array<[string, string, Sayfa]> =>
    fs
      .readdirSync(path.join(SK, dil))
      .filter((f) => /\.icerik(\.tr)?\.json$/.test(f))
      .flatMap((f) =>
        Object.entries(JSON.parse(fs.readFileSync(path.join(SK, dil, f), 'utf8')).sayfalar as Record<string, Sayfa>).map(
          ([k, s]) => [f, k, s] as [string, string, Sayfa],
        ),
      );

  it('J1 her ⓘ sayfası EN + TR çizilen alanda (baslik · nedir · nasil · prototip) üçüncü taraf adı 0', () => {
    const ihlal: string[] = [];
    let dize = 0;
    for (const dil of ['info', 'info-tr'] as const)
      for (const [f, k, s] of sayfalar(dil))
        for (const a of CIZILEN) {
          const v = s[a];
          if (v == null) continue;
          (Array.isArray(v) ? v : [v]).forEach((x, i) => {
            dize++;
            const m = typeof x === 'string' ? x.match(KORU_ONCESI_AD) : null;
            if (m) ihlal.push(`${dil}/${f} ${k}.${a}${Array.isArray(v) ? `.${i}` : ''} → ${m[0]}`);
          });
        }
    expect(dize).toBeGreaterThan(3000);
    expect(ihlal).toEqual([]);
  });

  it('J2 J1–J9 yeni metin EN + TR bayt bayt', () => {
    const al = (dil: 'info' | 'info-tr', kok: string, k: string, a: string, i: number | null) => {
      const d = JSON.parse(fs.readFileSync(path.join(SK, dil, dil === 'info' ? `${kok}.icerik.json` : `${kok}.icerik.tr.json`), 'utf8'));
      const v = d.sayfalar[k][a];
      return i == null ? v : v[i];
    };
    const sapan = J_SATIRLARI.flatMap(([kok, k, a, i, en, tr]) => [
      ...(al('info', kok, k, a, i) === en ? [] : [`EN ${k}.${a}.${i}: «${al('info', kok, k, a, i)}»`]),
      ...(al('info-tr', kok, k, a, i) === tr ? [] : [`TR ${k}.${a}.${i}: «${al('info-tr', kok, k, a, i)}»`]),
    ]);
    expect(J_SATIRLARI).toHaveLength(9);
    expect(sapan).toEqual([]);
  });

  it('J3 marka sözlüğü: dokuz yerin koru girdisi EN + TR yok; roller.predictionMarket EN + TR', () => {
    const s = JSON.parse(fs.readFileSync(path.join(SK, 'marka/sozluk.json'), 'utf8'));
    const yerler = J_SATIRLARI.map(([, k, a, i]) => (i == null ? `${k}.${a}` : `${k}.${a}.${i}`));
    expect(yerler.filter((y) => y in s.koru.en || y in s.koru.tr)).toEqual([]);
    expect([s.roller.en.predictionMarket, s.roller.tr.predictionMarket]).toEqual(['prediction market', 'tahmin piyasası']);
    // Dışarıda kalanlar (KARAR 90 kapsamı dışı): urun (SOR-J) + dengeler (lisans) istisnaları durur.
    expect(Object.keys(s.koru.en).filter((y) => !/\.(urun|dengeler\.\d+)$/.test(y))).toEqual([]);
    expect(Object.keys(s.koru.tr).filter((y) => !/\.(urun|dengeler\.\d+)$/.test(y))).toEqual([]);
  });
});

/**
 * G  G-6 (Denetim Blok 168 §G G-6 · Blok 140 Not-3): EN "can't be reforged"
 *    rolü (deneme/kayıp klavye reforge edilemez) tek kesme taşır — Server kanonu
 *    düz ' (Blok 146: `engel.rules.ts` ↔ `ors.json` bayt bayt). `ors` EN
 *    grubunda kıvrık ’ 0 (ölçüm Blok 166: düz 12 · kıvrık 0); aynı rol başka
 *    EN i18n grubunda da düz. Web'in kendi `forge` grubu (kıvrık) web aynasıdır,
 *    Server değeri değişmez → iOS aynası etkilenmez.
 */
describe('Blok 166 · G — G-6 EN kesme birliği', () => {
  it('G1 ors EN kıvrık kesme 0; "can\'t be reforged" rolü her EN i18n + engelMetni\'nde düz \'', () => {
    const ors = katalog('en', 'ors');
    expect(Object.entries(ors).filter(([, v]) => v.includes('’')).map(([k]) => k)).toEqual([]);
    const gruplar = fs.readdirSync(path.join(SK, 'i18n/en')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
    const rol = gruplar.flatMap((g) =>
      Object.entries(katalog('en', g))
        .filter(([, v]) => /can[’']t be reforged/i.test(v))
        .map(([k, v]) => [`${g}:${k}`, v] as const),
    );
    expect(rol.map(([b]) => b).sort()).toEqual(['ors:engel.kayip', 'ors:engel.trial', 'ors:secici.kayipnosuz', 'ors:secici.trial']);
    expect(rol.filter(([, v]) => v.includes('’'))).toEqual([]);
    expect(ors['secici.trial']).toBe("Trial · can't be reforged");
    expect([engelMetni({ kod: 'TRIAL' }).en, engelMetni({ kod: 'LEGEND_LOST' }).en].filter((v) => v.includes('’'))).toEqual([]);
  });
});
