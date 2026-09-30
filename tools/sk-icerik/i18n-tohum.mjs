/**
 * SK I18N TOHUMU — iOS `sk.*` arayüz metinleri → Server i18n evi (bir kez)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * ANDROID-MIMARI-NOTU §3.2 · §9 D1 (KARAR 16): SK arayüz metinlerinin evi
 * Server'dır; iOS `.strings`, `@ch/sk-core` ve RN bu evin AYNASI/KOPYASIdır.
 * Bugün metin yalnız iOS'ta yaşıyor (244 `sk.*` anahtar, EN+TR). Bu betik
 * onları BİR KEZ buraya çıkarır; sonra yön tersine döner (Server → iOS,
 * `IOS/tools/sk-bilgi/ayna.py --i18n`, iş I-A1). ⓘ sayfalarının kalıbı
 * (`cikar.mjs` → `ayna.py`) aynıdır.
 *
 * Kullanım:
 *   node tools/sk-icerik/i18n-tohum.mjs            # kataloğu yazar
 *   node tools/sk-icerik/i18n-tohum.mjs --denetle  # yazmaz; iOS ile farkı söyler
 *
 * ═══ BİÇİM (i18next, compatibilityJSON v4) ═══════════════════════════════
 *   src/content/sk/i18n/{en,tr}/<grup>.json   grup = iOS anahtarının 2. parçası
 *   Dosyanın içi DÜZ: `sk.<grup>.` ön eki atılır, kalan nokta anahtarın
 *   parçasıdır (`cip.json` → {"lfa": …, "lfa.equipment": …}). İç içe (nested)
 *   JSON OLAMAZ: 14 anahtar, başka bir anahtarın öneki (`sk.cip.lfa` ile
 *   `sk.cip.lfa.equipment`). Tüketici `keySeparator: false` kullanır.
 *   Yer tutucu: iOS `%@` · `%N$@` · `%d` … → `{{pN}}`; özgün iOS biçimi
 *   `src/content/sk/index.json` › `i18n.yerTutucu`da, ayna geri çevirir.
 *   Sıra iOS dosyasındaki sıradır (ayna farkı okunur kalsın).
 *
 * ⚠ KAYNAK SALT OKUNUR: iOS deposuna yazılmaz. Kaynak commit'i ve dosyanın
 *   kirli olup olmadığı manifeste yazılır — "hangi TR'den tohumlandı" sorusu
 *   sonradan cevapsız kalmasın (E-0 birleşince iOS TR'si değişebilir).
 * ⚠ Tohumdan sonra `--denetle` farkı KUSUR DEĞİLDİR: Server'da düzeltilen
 *   metin iOS'a henüz aynalanmamış olabilir. Nöbet bu betik değil,
 *   `tools/nobet/sk_i18n_parite_guard.py`dır.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const IOS_KOK = process.env.CHW_IOS_KOK ?? resolve(KOK, '../IOS');
const IOS_YER = 'CryptoHighway/Localization';
const CIKTI = join(KOK, 'src/content/sk/i18n');
const MANIFEST = join(KOK, 'src/content/sk/index.json');
const DILLER = ['en', 'tr'];

// `"sk.grup.anahtar" = "değer";` — değer kaçışlı tırnak taşıyabilir.
const SATIR = /^\s*"(sk\.[^"]+)"\s*=\s*"((?:[^"\\]|\\.)*)"\s*;\s*$/;
// Apple format belirteçleri: %@ %d %ld %lld %u %f %.2f %N$@ …
const BELIRTEC = /%(?:(\d+)\$)?(?:[-+0#]*\d*(?:\.\d+)?)(?:hh|h|ll|l|q|z|t|j)?[@dDiuUxXoOfeEgGcCsSp]/g;

function coz(ham) {
  return ham.replace(/\\(["\\nt])/g, (_, c) => ({ n: '\n', t: '\t' })[c] ?? c);
}

function oku(dil) {
  const yol = join(IOS_KOK, IOS_YER, `${dil}.lproj/Localizable.strings`);
  if (!existsSync(yol)) throw new Error(`ölçülemedi: ${yol} yok (CHW_IOS_KOK?)`);
  const kayit = [];
  for (const satir of readFileSync(yol, 'utf8').split('\n')) {
    const m = satir.match(SATIR);
    if (m) kayit.push([m[1], coz(m[2])]);
  }
  // `sk.` ile başlayan her anahtar satırı yakalandı mı? (biçim bozuksa sessiz kayıp olmasın)
  const kaba = readFileSync(yol, 'utf8').split('\n').filter((s) => /^\s*"sk\./.test(s)).length;
  if (kaba !== kayit.length) throw new Error(`${dil}: ${kaba} "sk." satırı var, ${kayit.length} ayrıştırıldı`);
  return kayit;
}

function yerTutucuya(deger) {
  const ozgun = [];
  let sira = 0;
  const yeni = deger.replace(BELIRTEC, (tam, konum) => {
    ozgun.push(tam);
    const n = konum ? Number(konum) : ++sira;
    return `{{p${n}}}`;
  });
  return { yeni, ozgun };
}

function kaynakIzi() {
  const git = (...a) => execFileSync('git', ['-C', IOS_KOK, ...a], { encoding: 'utf8' }).trim();
  try {
    const kirli = git('status', '--porcelain', '--', ...DILLER.map((d) => `${IOS_YER}/${d}.lproj/Localizable.strings`));
    return { commit: git('rev-parse', 'HEAD'), dal: git('rev-parse', '--abbrev-ref', 'HEAD'), kirli: kirli !== '' };
  } catch {
    return { commit: 'ölçülemedi', dal: 'ölçülemedi', kirli: null };
  }
}

function cikar() {
  const katalog = {}; // dil → grup → {anahtar: değer}
  const yerTutucu = {}; // "grup:anahtar" → {en: [...], tr: [...]}
  const sayilar = {};
  for (const dil of DILLER) {
    katalog[dil] = {};
    const gorulen = new Set();
    for (const [tam, deger] of oku(dil)) {
      if (gorulen.has(tam)) throw new Error(`${dil}: yinelenen anahtar ${tam}`);
      gorulen.add(tam);
      const [, grup, ...geri] = tam.split('.');
      if (!geri.length) throw new Error(`${dil}: grupsuz anahtar ${tam}`);
      const anahtar = geri.join('.');
      const { yeni, ozgun } = yerTutucuya(deger);
      if (ozgun.length) (yerTutucu[`${grup}:${anahtar}`] ??= {})[dil] = ozgun;
      (katalog[dil][grup] ??= {})[anahtar] = yeni;
    }
    sayilar[dil] = gorulen.size;
  }
  return { katalog, yerTutucu, sayilar };
}

function main() {
  const denetle = process.argv.includes('--denetle');
  const { katalog, yerTutucu, sayilar } = cikar();
  const gruplar = Object.keys(katalog.en);

  if (denetle) {
    let fark = 0;
    for (const dil of DILLER) {
      for (const [grup, anahtarlar] of Object.entries(katalog[dil])) {
        const yol = join(CIKTI, dil, `${grup}.json`);
        const diskte = existsSync(yol) ? readFileSync(yol, 'utf8') : '';
        if (diskte !== JSON.stringify(anahtarlar, null, 1) + '\n') {
          console.error(`  ≠ ${dil}/${grup}.json (iOS ile aynı değil)`);
          fark++;
        }
      }
    }
    process.stdout.write(JSON.stringify({ anahtar: sayilar, grup: gruplar.length, fark }) + '\n');
    process.exit(fark === 0 ? 0 : 1);
  }

  for (const dil of DILLER) {
    mkdirSync(join(CIKTI, dil), { recursive: true });
    for (const [grup, anahtarlar] of Object.entries(katalog[dil])) {
      writeFileSync(join(CIKTI, dil, `${grup}.json`), JSON.stringify(anahtarlar, null, 1) + '\n');
    }
  }

  const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};
  manifest.i18n = {
    uretim: 'tools/sk-icerik/i18n-tohum.mjs',
    nobet: 'tools/nobet/sk_i18n_parite_guard.py',
    kaynak: `IOS/${IOS_YER}/{en,tr}.lproj/Localizable.strings › sk.*`,
    kaynakIzi: { ...kaynakIzi(), tarih: new Date().toISOString().slice(0, 10) },
    yon: 'tohum iOS → Server (bir kez); sonra Server → iOS (I-A1 ayna.py --i18n) · sk-core · RN',
    bicim: {
      kutuphane: 'i18next',
      compatibilityJSON: 'v4',
      yol: 'src/content/sk/i18n/<dil>/<grup>.json',
      namespace: 'grup = iOS anahtarının 2. parçası',
      anahtar: 'düz; `sk.<grup>.` ön eki atılır; keySeparator: false (iç içe olamaz: önek çakışması)',
      yerTutucu: '{{pN}} ← iOS %@ / %N$@ (özgünü aşağıda)',
    },
    diller: DILLER,
    anahtar: sayilar.en,
    grup: Object.fromEntries(gruplar.map((g) => [g, Object.keys(katalog.en[g]).length])),
    yerTutucu,
  };
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + '\n');
  console.log(`✅ i18n tohumu: EN ${sayilar.en} · TR ${sayilar.tr} anahtar · ${gruplar.length} grup · yer tutuculu ${Object.keys(yerTutucu).length}`);
}

main();
