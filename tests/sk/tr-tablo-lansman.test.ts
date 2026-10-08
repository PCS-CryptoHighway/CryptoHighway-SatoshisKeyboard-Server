/**
 * TR TABLO + LANSMAN NÖBETİ — Türkçe yüzeyde leaderboard "liderlik tablosu /
 * tablo", launch "lansman / piyasaya sür-" (DERSLER KARAR 59 n + 59 h ·
 * Server, 2026-10-08 `sk-tr-tablo-launch`)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * KARAR 59 (n): leaderboard **liderlik tablosu**; EN'in sıralama anlamındaki
 * kısa "board"u **tablo**. iOS bu rolü `sk-tr-terim-buyuk`ta (44f81dba,
 * `tr_tablo_adi_guard`) kendi tablolarında düzeltti ve `sk.*` + ⓘ + defter
 * aynalarını Server'a bıraktı: TR'de "ARCADE TAHTASI · BUGÜN", çip/çekmece
 * "LEADERBOARDS", Terminal "Tahtada görünmek için…", defterlerde "Bu tahtada
 * henüz yoksun", "aylık tahtayı adınla kapat", "Sıralama tahtasını açar".
 * Oyun alanı (BTC Fall kutusu) **tahta** kalır; canlı panel **pano**;
 * "sıralama" yalnız rank/standings.
 * KARAR 59 (h): launch adı **lansman**, fiili **piyasaya sür-**; launch
 * anlamında "çıkış / çıkar- / çıktı / torba" 0. `sk-tr-batarya` (Blok 55)
 * beş satırı kaçırdı: B4 deseni "TOKEN ÇIKAR"ı görmedi (JS `/i` noktasız ı ile
 * I'yı katlamaz) ve "çıkan / çıktı / Çıkışı yapılmış / Çıkardığın" desende yoktu.
 * Bu nöbet karşılaştırmayı `toLocaleLowerCase('tr')` ile yapar.
 *
 *  T1 BOARD — EN değeri board/leaderboard diyen her TR eşinde tahta · kurul ·
 *     leaderboard yok. Yüzeyler: i18n `en/*.json` ↔ `tr/*.json` (anahtar),
 *     ⓘ `info/*.json` ↔ `info-tr/*.json` (anahtar), defter modülleri
 *     (`DEFTERLER`; aynı nesnede `en`/`tr` · `enMetin`/`trMetin` · `adEN`/`adTR`
 *     · `xEN`/`xTR` eşleri, ya da `en: {…}` / `tr: {…}` alt nesneleri).
 *  T2 LEADERBOARD ≠ SIRALAMA — EN "leaderboard" diyen eşin TR'si "sıralama"
 *     ile anmaz (KARAR 59 n; iOS T2'nin aynası).
 *  T3 LANSMAN — EN launch(ed/es/ing) diyen eşin TR'sinde çıkar- · çıkış ·
 *     çıktı · çıkan · torba yok.
 *  T4 WEB SİTESİ — `site.route.ts` TR sayfa metninde "tahta" yok (EN/TR eşi
 *     ayrı ağaçta; sitede oyun alanı anlamı yok).
 *  T5 ÇAPA — karar sözleri kendi yerinde: `arcade.tahta` "ARCADE TABLOSU ·
 *     BUGÜN", `cip/cekmece.leaderboards` "LİDERLİK TABLOLARI", m3
 *     `piyasa.manip.lansmanaGit` "BİR TOKEN PİYASAYA SÜR".
 *  T7 PANO = CANLI PANEL — EN board eşinin TR'si "pano" diyorsa EN canlı
 *     paneldir (SIGNAL BOARD); sıralama tabloları (çekmece BOARDS) "pano"
 *     demez (KARAR 59 n, Server `sk-manip-efsane` 2026-10-08; RN 77 · web 78
 *     aynı düzeltmeyi yaptı).
 *  T6 VAKUM + İSTİSNA CANLI — taranan eş sayıları tabanın altına düşmez (ölçüm
 *     10-08: 24 defter modülü · 112 EN board eşi · 48 EN launch eşi); her
 *     istisna hâlâ var ve EN'i hâlâ board diyor (ölü satır kırmızı).
 *
 * İstisna yalnız KARAR harfiyle ve adıyla (`ISTISNA`); sessiz istisna yok.
 * Anahtar adı (`arcade.tahta`, `terminal.tahta.*`, `TAHTADA_DEGILSIN`) DEĞER
 * değil → bakılmaz; kod adı değişmez.
 *
 * Sınır (ölçülemeyen): yorumlar, iç not alanları (`kanal`, `rol`, `neden`,
 * `kanit` …) ve EN eşi olmayan TR-yalnız dizeler T1–T3'e girmez.
 * `daily-challenge.config.ts` EN'i üst alanda, TR'si `tr` alt nesnesinde
 * tutar ve bu modülde taranmaz: oradaki "tahta" günün hedef+kese düzenidir,
 * sıralama değil (iOS `daily.ch.subtitle` istisnasının aynası, 59 n kapsamı
 * dışı). `content-translation.seed.ts` ITM_009 "Tahtadan item siler" oyun
 * alanıdır (seed modülü import edilmez — yan etkili).
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const KOK = join(__dirname, '../..');
const SRC = join(KOK, 'src');
const SK = join(SRC, 'content/sk');

const EN_BOARD = /\b(?:score)?boards?\b|leaderboards?/i;
const EN_LIDER = /leaderboard/i;
const EN_LAUNCH = /\blaunch(?:ed|es|ing)?\b/i;
const TR_BOARD_YASAK = /tahta|kurul(?:u|un|a|da)?(?![a-zçğıöşü])|leaderboard/;
const TR_SIRALAMA = /sıralama/;
const TR_LAUNCH_YASAK = /çıkar|çıkış|çıktı|çıkan|torba/;

/** (yüzey, anahtar) → KARAR. Eklemek karardır. */
const ISTISNA: Record<string, string> = {
  'info:btcfall.icerik.json:sayfalar.btcfall.page.dengeler.0':
    '59 n — oyun alanı (BTC Fall kutusu) tahta kalır',
  'info:btcfall.icerik.json:sayfalar.btcfall.score.prototip':
    '59 n — oyun alanı (BTC Fall kutusu) tahta kalır',
};

/** T7: EN board ↔ TR "pano" eşi, canlı panel olduğu için (yüzey → KARAR). Eklemek karardır. */
const PANO_ISTISNA: Record<string, string> = {
  'defter:content/av-defteri/av-defteri.icerik.ts.METINLER.4.§Metin':
    '59 n — Av Defteri panosu hedef mesafelerini canlı gösterir (canlı panel), sıralama değil',
};

/** EN/TR eşi taşıyan defter modülleri (src'ye göre; içerik dizinleri bütünüyle). */
const DEFTER_DIZINLERI = ['content'];
const DEFTER_DOSYALARI = [
  'features/user/item/kanit-raflari.katalog.ts',
  'features/user/item/kanal-haritasi.ts',
  'features/items/kunye/kunye.katalog.ts',
  'features/showcase/seyirci/seyirci.icerik.ts',
];

type Es = { yuzey: string; en: string; tr: string };

function trKucuk(s: string): string {
  return s.toLocaleLowerCase('tr');
}

function jsonDegerleri(o: unknown, on = '', cik: Record<string, string> = {}): Record<string, string> {
  if (typeof o === 'string') cik[on] = o;
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) jsonDegerleri(v, on ? `${on}.${k}` : k, cik);
  return cik;
}

function jsonEsleri(enDizin: string, trDizin: string, etiket: string, trAd: (f: string) => string): Es[] {
  const es: Es[] = [];
  for (const f of readdirSync(enDizin).filter((x) => x.endsWith('.json') && x !== 'index.json')) {
    const trYol = join(trDizin, trAd(f));
    let tr: Record<string, string>;
    try {
      tr = jsonDegerleri(JSON.parse(readFileSync(trYol, 'utf-8')));
    } catch {
      continue;
    }
    const en = jsonDegerleri(JSON.parse(readFileSync(join(enDizin, f), 'utf-8')));
    for (const [k, v] of Object.entries(en)) if (k in tr) es.push({ yuzey: `${etiket}:${f}:${k}`, en: v, tr: tr[k] });
  }
  return es;
}

function tsDosyalari(dizin: string, cik: string[] = []): string[] {
  for (const ad of readdirSync(dizin)) {
    const yol = join(dizin, ad);
    if (statSync(yol).isDirectory()) tsDosyalari(yol, cik);
    else if (ad.endsWith('.ts') && !ad.endsWith('.d.ts') && !ad.endsWith('.test.ts')) cik.push(yol);
  }
  return cik;
}

/** `en`/`tr`, `enMetin`/`trMetin`, `adEN`/`adTR`, `loreEN`/`loreTR` → ortak kök. */
function esAnahtari(k: string): [string, 'en' | 'tr'] | null {
  const m = /^(.*?)(en|EN|En|tr|TR|Tr)(Metin)?$/.exec(k);
  if (!m) return null;
  return [`${m[1]}§${m[3] ?? ''}`, m[2].toLowerCase() as 'en' | 'tr'];
}

function nesneEsleri(o: unknown, yol: string, cik: Es[], gorulen: Set<unknown>): void {
  if (!o || typeof o !== 'object' || gorulen.has(o)) return;
  gorulen.add(o);
  const kayit = o as Record<string, unknown>;
  const ciftler: Record<string, { en?: string; tr?: string }> = {};
  for (const [k, v] of Object.entries(kayit)) {
    if (typeof v === 'string') {
      const e = esAnahtari(k);
      if (e) (ciftler[e[0]] ??= {})[e[1]] = v;
    } else nesneEsleri(v, `${yol}.${k}`, cik, gorulen);
  }
  for (const [k, c] of Object.entries(ciftler)) {
    if (c.en !== undefined && c.tr !== undefined) cik.push({ yuzey: `${yol}.${k}`, en: c.en, tr: c.tr });
  }
  // `en: { ad, satir }` / `tr: { ad, satir }` alt nesneleri
  const en = kayit.en;
  const tr = kayit.tr;
  if (en && tr && typeof en === 'object' && typeof tr === 'object') {
    for (const [k, v] of Object.entries(en as Record<string, unknown>)) {
      const t = (tr as Record<string, unknown>)[k];
      if (typeof v === 'string' && typeof t === 'string') cik.push({ yuzey: `${yol}.en|tr.${k}`, en: v, tr: t });
    }
  }
}

function defterEsleri(): { es: Es[]; modul: number } {
  const dosyalar = [
    ...DEFTER_DIZINLERI.flatMap((d) => tsDosyalari(join(SRC, d))),
    ...DEFTER_DOSYALARI.map((f) => join(SRC, f)),
  ];
  const es: Es[] = [];
  const gorulen = new Set<unknown>();
  for (const y of dosyalar) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require(y);
    nesneEsleri(m, `defter:${relative(SRC, y)}`, es, gorulen);
  }
  return { es, modul: dosyalar.length };
}

function tumEsler(): Es[] {
  return [
    ...jsonEsleri(join(SK, 'i18n/en'), join(SK, 'i18n/tr'), 'i18n', (f) => f),
    ...jsonEsleri(join(SK, 'info'), join(SK, 'info-tr'), 'info', (f) => f.replace(/\.icerik\.json$/, '.icerik.tr.json')),
    ...defterEsleri().es,
  ];
}

function ihlaller(es: Es[], sina: (e: Es) => string | null): string[] {
  const cik: string[] = [];
  for (const e of es) {
    if (e.yuzey in ISTISNA) continue;
    const sebep = sina(e);
    if (sebep) cik.push(`${e.yuzey} [${sebep}] EN "${e.en.slice(0, 60)}" → TR "${e.tr.slice(0, 90)}"`);
  }
  return cik;
}

describe('TR tablo + lansman — KARAR 59 n + 59 h', () => {
  const es = tumEsler();

  it('T1 EN board/leaderboard eşinin TR değerinde tahta · kurul · leaderboard yok', () => {
    const i = ihlaller(es, (e) => {
      if (!EN_BOARD.test(e.en)) return null;
      const m = TR_BOARD_YASAK.exec(trKucuk(e.tr));
      return m ? m[0] : null;
    });
    expect(i).toEqual([]);
  });

  it('T2 EN leaderboard eşinin TR değeri "sıralama" ile anmaz', () => {
    const i = ihlaller(es, (e) => (EN_LIDER.test(e.en) && TR_SIRALAMA.test(trKucuk(e.tr)) ? 'sıralama' : null));
    expect(i).toEqual([]);
  });

  it('T3 EN launch eşinin TR değerinde çıkar- · çıkış · çıktı · çıkan · torba yok', () => {
    const i = ihlaller(es, (e) => {
      if (!EN_LAUNCH.test(e.en)) return null;
      const m = TR_LAUNCH_YASAK.exec(trKucuk(e.tr));
      return m ? m[0] : null;
    });
    expect(i).toEqual([]);
  });

  it('T4 web sitesi TR metninde "tahta" yok', () => {
    const metin = readFileSync(join(SRC, 'features/app/site.route.ts'), 'utf-8');
    const dize = /(['"`])((?:\\.|(?!\1).)*)\1/g;
    const bulunan: string[] = [];
    metin.split('\n').forEach((satir, n) => {
      const s = satir.trim();
      if (s.startsWith('//') || s.startsWith('*') || s.startsWith('/*')) return;
      for (const m of satir.matchAll(dize)) if (/tahta/.test(trKucuk(m[2]))) bulunan.push(`site.route.ts:${n + 1} ${m[2].slice(0, 90)}`);
    });
    expect(bulunan).toEqual([]);
  });

  it('T5 çapa: karar sözleri kendi yerinde', () => {
    const oku = (f: string) => JSON.parse(readFileSync(join(SK, 'i18n/tr', f), 'utf-8')) as Record<string, string>;
    expect(oku('arcade.json').tahta).toBe('ARCADE TABLOSU · BUGÜN');
    expect(oku('cip.json').leaderboards).toBe('LİDERLİK TABLOLARI');
    expect(oku('cekmece.json').leaderboards).toBe('LİDERLİK TABLOLARI');
    expect(oku('cekmece.json').boards).toBe('TABLOLAR'); // 59 n: çekmece BOARDS = tablolar, pano değil
    expect(oku('m3.json')['piyasa.manip.lansmanaGit']).toBe('BİR TOKEN PİYASAYA SÜR');
  });

  it('T7 EN board eşinin TR değerinde "pano" yalnız canlı panelde (SIGNAL BOARD)', () => {
    const i = ihlaller(es, (e) =>
      EN_BOARD.test(e.en) && /pano/.test(trKucuk(e.tr)) && !/signal board/i.test(e.en) && !(e.yuzey in PANO_ISTISNA) ? 'pano' : null,
    );
    expect(i).toEqual([]);
    const yuzeyler = new Map(es.map((e) => [e.yuzey, e]));
    const olu = Object.keys(PANO_ISTISNA).filter((k) => {
      const e = yuzeyler.get(k);
      return !e || !EN_BOARD.test(e.en) || !/pano/.test(trKucuk(e.tr));
    });
    expect(olu).toEqual([]);
    // vakum: canlı panel eşleri taranıyor (cip + cekmece `signal.board`)
    expect(es.filter((e) => /signal board/i.test(e.en) && /pano/.test(trKucuk(e.tr))).length).toBeGreaterThanOrEqual(2);
  });

  it('T6 vakum: taranan eşler tabanın altına düşmez; istisna tablosu canlı', () => {
    const { modul } = defterEsleri();
    expect(modul).toBeGreaterThanOrEqual(20);
    expect(es.filter((e) => EN_BOARD.test(e.en)).length).toBeGreaterThanOrEqual(100);
    expect(es.filter((e) => EN_LAUNCH.test(e.en)).length).toBeGreaterThanOrEqual(40);
    const yuzeyler = new Map(es.map((e) => [e.yuzey, e]));
    const olu = Object.keys(ISTISNA).filter((k) => {
      const e = yuzeyler.get(k);
      return !e || !EN_BOARD.test(e.en) || !/tahta/.test(trKucuk(e.tr));
    });
    expect(olu).toEqual([]);
  });
});
