/**
 * SK MARKA SÖZLÜĞÜ — ⓘ metninde üçüncü taraf ürün adı ve "prototype" yok
 * ══════════════════════════════════════════════════════════════════════════
 *
 * KARAR 22 (DERSLER.md): ürün yüzeyinde üçüncü taraf ürün adı yok; her rolün
 * işini söyleyen TEK adı var, EN + TR tek sözlükte. KARAR 24: "prototype"
 * sözcüğü üründe kalmaz. Web ikizi aynı işi `CryptoHighwayApp`
 * `src/i18n/{en,tr}/brands.json` + `surface-map.json` ile yapıyor; rol
 * kelimeleri oradan BİREBİR alındı ki bir rol web'de ve iOS'ta aynı okunsun.
 *
 * TEK SÖZLÜK, TEK YER: `src/content/sk/marka/sozluk.json`
 *   roller    — rol → kelime (en · tr)
 *   kurallar  — [desen, yerine] dil başına, sırayla; `{rol}` = o dilin rol kelimesi
 *   kararRef  — kararRef'teki belge başlıkları (ürün adı + "prototype" içermeyen başlık)
 *   koru      — KARAR 22 (c) istisnaları: `<sayfa>.<alan>[.i]` başına TAM ifade + nedeni
 *               (veri kaynağı · gerçek sayının kaynağı · lisans/hukuk). Kural korunan
 *               ifadeye dokunamaz; ifade metinden kaybolursa istisna BAYAT sayılır.
 *
 * ⚠ BÜYÜK/KÜÇÜK HARF DUYARLI. Web tablosu `i` bayrağıyla koşuyor; burada
 *   koşmaz: TR'de "kora döner" (kor = ateş) bir ürün adı değil. Marka adları
 *   özel addır, büyük harfle yazılır.
 *
 * ⚠ SÖZLÜK KELİME değiştirir, DAVRANIŞI değil. `urun` satırı (İ3) da buradan
 *   geçer: satırın anlattığı karar aynı kalır, yalnız ürün adı rol adına döner
 *   (KARAR 22 (a) "ⓘ gövdeleri"). Başka hiçbir şey `urun`a dokunmaz.
 *
 * Kullanım:
 *   node tools/sk-icerik/marka.mjs            # TR + elle yazılmış EN dosyalarını sözlükten geçirir
 *   node tools/sk-icerik/marka.mjs --denetle  # yazmaz; değişecek alan + sızıntı + bayat istisna
 * EN'in üretilen grupları `cikar.mjs` içinde aynı işlevden geçer (`katalogMarkala`).
 * Nöbet: `tools/nobet/sk_marka_guard.py` (bağımsız tarar).
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BURASI = dirname(fileURLToPath(import.meta.url));
const ICERIK = resolve(BURASI, '../../src/content/sk');
export const SOZLUK_YOLU = join(ICERIK, 'marka/sozluk.json');
const S = JSON.parse(readFileSync(SOZLUK_YOLU, 'utf8'));

export const MARKA = new RegExp(S.markaDeseni, 'u');
export const PROTOTIP = new RegExp(S.prototipDeseni, 'iu');
/** Çizilen metin alanları; `kararRef` ayrı tabloyla geçer. */
export const ALANLAR = ['baslik', 'nedir', 'nasil', 'prototip', 'dengeler', 'urun'];

const derle = (liste) => liste.map(([p, to]) => ({ re: new RegExp(p, 'gu'), to }));
const KURAL = { en: derle(S.kurallar.en), tr: derle(S.kurallar.tr) };
const KARAR_REF = derle(S.kararRef);
const ON_SUZGEC = new RegExp(`${S.markaDeseni}|${S.prototipDeseni}|mcp\\.jup`, 'iu');
const CUMLE_SONU = /[.!?]["”’)]?\s+$/u;

function genislet(sablon, dil) {
  return sablon.replace(/\{([\w.]+)\}/g, (_, rol) => {
    const k = S.roller[dil][rol];
    if (k == null) throw new Error(`marka sözlüğü: roller.${dil}.${rol} yok`);
    return k;
  });
}

function bicimle(eslesen, once, metin, dil) {
  if (metin === '') return metin;
  if (/\p{L}{2}/u.test(eslesen) && eslesen === eslesen.toLocaleUpperCase(dil)) return metin.toLocaleUpperCase(dil);
  if (once === '' || CUMLE_SONU.test(once)) return metin.charAt(0).toLocaleUpperCase(dil) + metin.slice(1);
  return metin;
}

function uygula(deger, kurallar, dil, koru) {
  if (!ON_SUZGEC.test(deger)) return deger;
  let t = deger;
  koru.forEach((ifade, i) => { t = t.split(ifade).join(`\u0000${i}\u0000`); });
  for (const { re, to } of kurallar) {
    re.lastIndex = 0;
    t = t.replace(re, (m, ...r) => {
      const ofset = r[r.length - 2];
      const butun = r[r.length - 1];
      return bicimle(m, butun.slice(0, ofset), genislet(to, dil), dil);
    });
  }
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => koru[Number(i)]);
}

/** `<sayfa>.<alan>[.i]` için korunan ifadeler. */
export const koruOf = (dil, yer) => S.koru[dil]?.[yer]?.izin ?? [];

/** Tek dize sözlükten geçer. */
export const markala = (deger, dil, yer = '') => uygula(deger, KURAL[dil], dil, koruOf(dil, yer));

/** Bir sayfanın bütün alanları, yerinde. Dönen: değişen alan sayısı. */
export function sayfaMarkala(k, s, dil) {
  let n = 0;
  for (const a of ALANLAR) {
    const v = s[a];
    if (v == null) continue;
    if (Array.isArray(v)) {
      const y = v.map((x, i) => markala(x, dil, `${k}.${a}.${i}`));
      if (JSON.stringify(y) !== JSON.stringify(v)) { s[a] = y; n++; }
    } else {
      const y = markala(v, dil, `${k}.${a}`);
      if (y !== v) { s[a] = y; n++; }
    }
  }
  if (typeof s.kararRef === 'string') {
    const y = uygula(s.kararRef, KARAR_REF, 'en', []);
    if (y !== s.kararRef) { s.kararRef = y; n++; }
  }
  return n;
}

/** `{ grup: { id: sayfa } }` kataloğu, yerinde. */
export function katalogMarkala(katalog, dil) {
  let n = 0;
  for (const kayitlar of Object.values(katalog)) for (const [k, s] of Object.entries(kayitlar)) n += sayfaMarkala(k, s, dil);
  return n;
}

/** Sözlükten SONRA hâlâ duran ad (korunan ifadeler düşülerek) + bayat istisnalar. */
export function sizinti(sayfalar, dil) {
  const out = [];
  const gorulen = new Set();
  const bak = (yer, x, koru) => {
    let t = x;
    for (const ifade of koru) {
      if (t.includes(ifade)) gorulen.add(`${yer}\u0001${ifade}`);
      t = t.split(ifade).join(' ');
    }
    const m = t.match(MARKA) ?? t.match(PROTOTIP);
    if (m) out.push(`${yer}: \`${m[0]}\``);
  };
  for (const [k, s] of Object.entries(sayfalar)) {
    for (const a of [...ALANLAR, 'kararRef']) {
      const v = s[a];
      if (v == null) continue;
      (Array.isArray(v) ? v : [v]).forEach((x, i) => {
        const yer = Array.isArray(v) ? `${k}.${a}.${i}` : `${k}.${a}`;
        bak(yer, x, a === 'kararRef' ? [] : koruOf(dil, yer));
      });
    }
  }
  return { out, gorulen };
}

function dosyalar() {
  const d = [];
  for (const [klasor, dil] of [['info', 'en'], ['info-tr', 'tr']]) {
    const yol = join(ICERIK, klasor);
    if (!existsSync(yol)) continue;
    for (const f of readdirSync(yol).filter((f) => /\.icerik(\.tr)?\.json$/.test(f)).sort()) d.push({ yol: join(yol, f), ad: `${klasor}/${f}`, dil });
  }
  return d;
}

function main() {
  const denetle = process.argv.includes('--denetle');
  let degisen = 0;
  const degisenDosya = [];
  const sizan = [];
  const gorulen = { en: new Set(), tr: new Set() };
  for (const { yol, ad, dil } of dosyalar()) {
    const d = JSON.parse(readFileSync(yol, 'utf8'));
    const n = Object.entries(d.sayfalar ?? {}).reduce((t, [k, s]) => t + sayfaMarkala(k, s, dil), 0);
    if (n) {
      degisen += n;
      degisenDosya.push(ad);
      if (!denetle) writeFileSync(yol, JSON.stringify(d, null, 1) + '\n');
    }
    const r = sizinti(d.sayfalar ?? {}, dil);
    sizan.push(...r.out.map((x) => `${dil} ${x}`));
    for (const g of r.gorulen) gorulen[dil].add(g);
  }
  const bayat = [];
  for (const dil of ['en', 'tr'])
    for (const [yer, { izin }] of Object.entries(S.koru[dil] ?? {}))
      for (const ifade of izin) if (!gorulen[dil].has(`${yer}\u0001${ifade}`)) bayat.push(`${dil} ${yer}: “${ifade}”`);
  for (const x of sizan) console.error(`  ✕ sızıntı: ${x}`);
  for (const x of bayat) console.error(`  ✕ bayat istisna: ${x}`);
  if (denetle) for (const x of degisenDosya) console.error(`  ✕ sözlükten geçmemiş: ${x}`);
  const ozet = { degisenAlan: degisen, degisenDosya: degisenDosya.length, sizinti: sizan.length, bayatIstisna: bayat.length, yazildi: !denetle };
  console.log(JSON.stringify(ozet));
  process.exit(sizan.length || bayat.length || (denetle && degisen) ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
