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
import { SEFER_SLOTLARI, SEFER_METINLERI } from '../../src/features/sefer/sefer.icerik';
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
