/**
 * SK I18N TOHUMU — iOS `sk.*` arayüz metinleri → Server i18n evi (bir kez)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * ANDROID-MIMARI-NOTU §3.2 · §9 D1 (KARAR 16): SK arayüz metinlerinin evi
 * Server'dır; iOS `.strings`, `@ch/sk-core` ve RN bu evin AYNASI/KOPYASIdır.
 * Metin bugün iOS'ta doğuyor (2026-09-28: 244 `sk.*` anahtar; 2026-09-30
 * yeniden tohum: 862, 24 grup). Bu betik onları buraya çıkarır; sonra yön tersine döner (Server → iOS,
 * `IOS/tools/sk-bilgi/ayna.py --i18n`, iş I-A1). ⓘ sayfalarının kalıbı
 * (`cikar.mjs` → `ayna.py`) aynıdır.
 *
 * Kullanım:
 *   node tools/sk-icerik/i18n-tohum.mjs                     # kataloğu yazar
 *   node tools/sk-icerik/i18n-tohum.mjs --denetle           # yazmaz; iOS ile farkı söyler
 *   node tools/sk-icerik/i18n-tohum.mjs --ref origin/sk     # iOS'u çalışma ağacından değil,
 *                                                           # o commit'ten okur (git show; iOS'a dokunmaz)
 *   Ortam: CHW_IOS_KOK (iOS deposu) · CHW_IOS_REF (= --ref)
 *
 * ═══ BİÇİM (i18next, compatibilityJSON v4) ═══════════════════════════════
 *   src/content/sk/i18n/{en,tr}/<grup>.json   grup = iOS anahtarının 2. parçası
 *   Dosyanın içi DÜZ: `sk.<grup>.` ön eki atılır, kalan nokta anahtarın
 *   parçasıdır (`cip.json` → {"lfa": …, "lfa.equipment": …}). İç içe (nested)
 *   JSON OLAMAZ: 14 anahtar, başka bir anahtarın öneki (`sk.cip.lfa` ile
 *   `sk.cip.lfa.equipment`). Tüketici `keySeparator: false` kullanır.
 *   Yer tutucu: iOS `%@` · `%N$@` · `%d` … → `{{pN}}`; özgün iOS biçimi
 *   `src/content/sk/index.json` › `i18n.yerTutucu`da, ayna geri çevirir.
 *   Yüzde: biçim dizesinde (yer tutuculu) iOS `%%` → `%` (i18next'te kaçış
 *   yok; `%%` ekrana iki yüzde basardı). Ayna geri çevirir: yerTutucu
 *   listesindeki anahtarlarda her düz `%` → `%%`. Yer tutucusuz dizede `%`
 *   olduğu gibi kalır ("TRAIL %"), iOS onu `String(format:)`a vermez.
 *   TR BEKLEYEN: iOS TR'de karşılığı OLMAYAN anahtar TR dosyasına YAZILMAZ,
 *   uydurulmaz; manifest › `i18n.bekleyen.tr` listesine girer (tüketici EN
 *   gösterir). Nöbet I2 yalnız bu listedekileri eksik kabul eder.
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
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const IOS_KOK = process.env.CHW_IOS_KOK ?? resolve(KOK, '../IOS');
const REF_ARG = process.argv.find((a) => a.startsWith('--ref'));
const IOS_REF =
  (REF_ARG?.includes('=') ? REF_ARG.split('=')[1] : REF_ARG && process.argv[process.argv.indexOf(REF_ARG) + 1]) ||
  process.env.CHW_IOS_REF ||
  null;
const IOS_YER = 'CryptoHighway/Localization';
const CIKTI = join(KOK, 'src/content/sk/i18n');
const MANIFEST = join(KOK, 'src/content/sk/index.json');
const DILLER = ['en', 'tr'];

// `"sk.grup.anahtar" = "değer";` — değer kaçışlı tırnak taşıyabilir.
const SATIR = /^\s*"(sk\.[^"]+)"\s*=\s*"((?:[^"\\]|\\.)*)"\s*;\s*$/;
// Apple format belirteçleri: %@ %d %ld %lld %u %f %.2f %N$@ …
const BELIRTEC = /%(?:(\d+)\$)?(?:[-+0#]*\d*(?:\.\d+)?)(?:hh|h|ll|l|q|z|t|j)?[@dDiuUxXoOfeEgGcCsSp]/g;

const git = (...a) => execFileSync('git', ['-C', IOS_KOK, ...a], { encoding: 'utf8', maxBuffer: 64 << 20 });

function coz(ham) {
  return ham.replace(/\\(["\\nt])/g, (_, c) => ({ n: '\n', t: '\t' })[c] ?? c);
}

function oku(dil) {
  const goreli = `${IOS_YER}/${dil}.lproj/Localizable.strings`;
  let metin;
  if (IOS_REF) {
    try {
      metin = git('show', `${IOS_REF}:${goreli}`);
    } catch {
      throw new Error(`ölçülemedi: ${IOS_KOK} içinde ${IOS_REF}:${goreli} okunamadı`);
    }
  } else {
    const yol = join(IOS_KOK, goreli);
    if (!existsSync(yol)) throw new Error(`ölçülemedi: ${yol} yok (CHW_IOS_KOK?)`);
    metin = readFileSync(yol, 'utf8');
  }
  const kayit = [];
  for (const satir of metin.split('\n')) {
    const m = satir.match(SATIR);
    if (m) kayit.push([m[1], coz(m[2])]);
  }
  // `sk.` ile başlayan her anahtar satırı yakalandı mı? (biçim bozuksa sessiz kayıp olmasın)
  const kaba = metin.split('\n').filter((s) => /^\s*"sk\./.test(s)).length;
  if (kaba !== kayit.length) throw new Error(`${dil}: ${kaba} "sk." satırı var, ${kayit.length} ayrıştırıldı`);
  return kayit;
}

function yerTutucuya(deger) {
  const ozgun = [];
  let sira = 0;
  // `%%` önce tüketilir: `%%d` bir `%d` belirteci DEĞİLDİR.
  const yeni = deger.replace(new RegExp(`%%|${BELIRTEC.source}`, 'g'), (tam, konum) => {
    if (tam === '%%') return '\u0000';
    ozgun.push(tam);
    const n = konum ? Number(konum) : ++sira;
    return `{{p${n}}}`;
  });
  // Biçim dizesinde `%%` → `%`; yer tutucusuz dizede iOS onu olduğu gibi gösterir.
  return { yeni: yeni.replace(/\u0000/g, ozgun.length ? '%' : '%%'), ozgun };
}

function kaynakIzi() {
  const g = (...a) => git(...a).trim();
  try {
    if (IOS_REF) return { commit: g('rev-parse', `${IOS_REF}^{commit}`), dal: IOS_REF, kirli: false };
    const kirli = g('status', '--porcelain', '--', ...DILLER.map((d) => `${IOS_YER}/${d}.lproj/Localizable.strings`));
    return { commit: g('rev-parse', 'HEAD'), dal: g('rev-parse', '--abbrev-ref', 'HEAD'), kirli: kirli !== '' };
  } catch {
    return { commit: 'ölçülemedi', dal: 'ölçülemedi', kirli: null };
  }
}

function cikar() {
  const katalog = {}; // dil → grup → {anahtar: değer}
  const yerTutucu = {}; // "grup:anahtar" → {en: [...], tr: [...]}
  const sayilar = {};
  const anahtarlar = {}; // dil → Set("grup:anahtar")
  for (const dil of DILLER) {
    katalog[dil] = {};
    const gorulen = new Set();
    anahtarlar[dil] = new Set();
    for (const [tam, deger] of oku(dil)) {
      if (gorulen.has(tam)) throw new Error(`${dil}: yinelenen anahtar ${tam}`);
      gorulen.add(tam);
      const [, grup, ...geri] = tam.split('.');
      if (!geri.length) throw new Error(`${dil}: grupsuz anahtar ${tam}`);
      const anahtar = geri.join('.');
      const { yeni, ozgun } = yerTutucuya(deger);
      if (ozgun.length) (yerTutucu[`${grup}:${anahtar}`] ??= {})[dil] = ozgun;
      (katalog[dil][grup] ??= {})[anahtar] = yeni;
      anahtarlar[dil].add(`${grup}:${anahtar}`);
    }
    sayilar[dil] = gorulen.size;
  }
  // EN kaynaktır: TR'de olup EN'de olmayan anahtar kusurdur (uydurma ya da yetim).
  const yetim = [...anahtarlar.tr].filter((k) => !anahtarlar.en.has(k));
  if (yetim.length) throw new Error(`tr: EN karşılığı olmayan ${yetim.length} anahtar: ${yetim.slice(0, 5).join(', ')}`);
  // TR'de karşılığı olmayan anahtar uydurulmaz: bekleyen listesine girer.
  const bekleyen = [...anahtarlar.en].filter((k) => !anahtarlar.tr.has(k));
  // TR grup dosyası EN'in grup sırasını izler (EN'de olup TR'de hiç olmayan grup boş dosya olarak yazılır).
  katalog.tr = Object.fromEntries(Object.keys(katalog.en).map((g) => [g, katalog.tr[g] ?? {}]));
  return { katalog, yerTutucu, sayilar, bekleyen };
}

function manifestI18n({ katalog, yerTutucu, sayilar, bekleyen }) {
  const gruplar = Object.keys(katalog.en);
  return {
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
      yuzde: 'yerTutucu listesindeki anahtarlarda iOS `%%` ↔ JSON `%`; yer tutucusuz dizede `%` aynen',
      bekleyen: 'iOS TR karşılığı yoksa TR dosyasına yazılmaz; `bekleyen.tr` listesinde durur (tüketici EN gösterir)',
    },
    diller: DILLER,
    anahtar: sayilar.en,
    grup: Object.fromEntries(gruplar.map((g) => [g, Object.keys(katalog.en[g]).length])),
    bekleyen: { tr: bekleyen },
    yerTutucu,
  };
}

// Denetimde kaynak izi (commit, tarih) içerik değildir: iOS ilerler, `sk.*` aynı kalabilir.
const icerik = (m) => JSON.stringify({ ...m, kaynakIzi: undefined });

function main() {
  const denetle = process.argv.includes('--denetle');
  const cikti = cikar();
  const { katalog, yerTutucu, sayilar, bekleyen } = cikti;
  const gruplar = Object.keys(katalog.en);
  const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};
  const yeniI18n = manifestI18n(cikti);

  if (denetle) {
    // Fark = dosya düzeyinde; ayrıntı anahtar düzeyinde (eksik/fazla/değişen) yazılır.
    let fark = 0;
    const anahtarFarki = { eksik: 0, fazla: 0, degisen: 0 };
    for (const dil of DILLER) {
      const beklenen = new Set(gruplar.map((g) => `${g}.json`));
      const diskteki = existsSync(join(CIKTI, dil)) ? readdirSync(join(CIKTI, dil)).filter((f) => f.endsWith('.json')) : [];
      for (const f of diskteki.filter((f) => !beklenen.has(f))) {
        console.error(`  ≠ ${dil}/${f} (iOS'ta bu grup yok — bayat dosya)`);
        fark++;
      }
      for (const [grup, anahtarlar] of Object.entries(katalog[dil])) {
        const yol = join(CIKTI, dil, `${grup}.json`);
        const diskte = existsSync(yol) ? readFileSync(yol, 'utf8') : '';
        if (diskte !== JSON.stringify(anahtarlar, null, 1) + '\n') {
          let eski = {};
          try { eski = JSON.parse(diskte); } catch { /* yok ya da bozuk: hepsi eksik */ }
          const eksik = Object.keys(anahtarlar).filter((k) => !(k in eski));
          const fazla = Object.keys(eski).filter((k) => !(k in anahtarlar));
          const degisen = Object.keys(anahtarlar).filter((k) => k in eski && eski[k] !== anahtarlar[k]);
          anahtarFarki.eksik += eksik.length;
          anahtarFarki.fazla += fazla.length;
          anahtarFarki.degisen += degisen.length;
          console.error(`  ≠ ${dil}/${grup}.json (iOS ile aynı değil: eksik ${eksik.length} · fazla ${fazla.length} · değişen ${degisen.length}${degisen.length ? ` — ${degisen.slice(0, 3).join(', ')}` : ''})`);
          fark++;
        }
      }
    }
    if (icerik(manifest.i18n ?? {}) !== icerik(yeniI18n)) {
      console.error('  ≠ index.json › i18n (sayılar / yerTutucu / bekleyen iOS ile aynı değil)');
      fark++;
    }
    process.stdout.write(
      JSON.stringify({ kaynak: IOS_REF ?? 'çalışma ağacı', anahtar: sayilar, grup: gruplar.length, bekleyen: { tr: bekleyen.length }, fark, anahtarFarki }) + '\n',
    );
    process.exit(fark === 0 ? 0 : 1);
  }

  for (const dil of DILLER) {
    mkdirSync(join(CIKTI, dil), { recursive: true });
    // iOS'ta artık olmayan grup dosyası bayat kalmasın (katalog iOS'un birebir görüntüsü).
    for (const f of readdirSync(join(CIKTI, dil)).filter((f) => f.endsWith('.json') && !(f.slice(0, -5) in katalog[dil]))) {
      unlinkSync(join(CIKTI, dil, f));
    }
    for (const [grup, anahtarlar] of Object.entries(katalog[dil])) {
      writeFileSync(join(CIKTI, dil, `${grup}.json`), JSON.stringify(anahtarlar, null, 1) + '\n');
    }
  }

  manifest.i18n = yeniI18n;
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + '\n');
  console.log(
    `✅ i18n tohumu (${IOS_REF ?? 'çalışma ağacı'}): EN ${sayilar.en} · TR ${sayilar.tr} anahtar · ${gruplar.length} grup · ` +
      `yer tutuculu ${Object.keys(yerTutucu).length} · TR bekleyen ${bekleyen.length}`,
  );
}

main();
