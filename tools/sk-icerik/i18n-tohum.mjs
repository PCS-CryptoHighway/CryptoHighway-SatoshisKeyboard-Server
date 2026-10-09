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
 *   TR ONAYSIZ (Blok 104, 2026-10-08, DERSLER KARAR 81): iOS'ta TR'si VAR ama
 *   onayı olmayan anahtar (yazan onaylamaz — KARAR 23 dil kapısı) `bekleyen`e
 *   GİRMEZ (bekleyen = "TR yok"; A5 onu iOS TR'de de arar). TR satırı TR
 *   dosyasına yazılır (tüketici TR gösterir, iOS = Server bayt bayt), onay
 *   durumu AYRI defterde durur: manifest › `i18n.onaysiz.tr` = [`grup:anahtar`].
 *   Bu liste iOS'tan TÜREMEZ: betik onu mevcut manifestten TAŞIR ve denetler
 *   (her girdi EN'de ve TR'de olmalı, bekleyen'le kesişmemeli; bayat girdi
 *   hata — sessizce budanmaz). Onay = okuyan oturumun satırı listeden çıkarması.
 *
 * ═══ ÇOĞUL (Blok 166, 2026-10-09) ═══════════════════════════════════════
 *   iOS `.strings` tekil/çoğul ayıramaz ("1 relics"). Sayı taşıyan anahtar
 *   katalogda i18next v4 çifti olarak durur: `K_one` + `K_other`, çıplak K
 *   YOK. Liste manifest › `i18n.cogul` = {"grup:K": "pN"} (pN = sayıyı söyleyen
 *   yer tutucu; tüketici `t(K, { pN: n, count: n })`). `cogul` iOS'tan TÜREMEZ:
 *   betik onu mevcut manifestten TAŞIR ve denetler (her girdi için diskte EN
 *   ve TR'de `K_one` + `K_other` var, K yok, `{{pN}}` iki biçimde de geçer;
 *   bayat girdi hata). Tohumda iOS `sk.<grup>.K` → `K_other` (aynı yer tutucu
 *   çevirimi; yerTutucu girdisi `grup:K_other`); `K_one` iOS'ta YOK, Server'da
 *   doğar: diskten alınır, yerTutucu listesi `_other`ınkiyle aynıdır (dizedeki
 *   `{{pN}}` sırası aynı olmalı, değilse hata). iOS'ta K hiç yoksa
 *   "ölçülemedi" hatası (sessiz geçiş yok). Server'da doğan grupta (`train`)
 *   çift sıradan disk anahtarıdır; girdi yine `cogul`da durur ve denetlenir.
 *   Ayna (iOS) yönü: `.strings` K = `_other`, stringsdict one/other.
 *
 * ═══ SERVER'DA DOĞAN GRUPLAR (TS-3, 2026-10-02) ═════════════════════════
 *   `SERVER_DOGUMLU` gruplarının metni iOS'ta değil BURADA doğar (yön baştan
 *   Server → iOS; ör. `train` — TRAIN-MIMARI-NOTU §3.10). Betik onları iOS'tan
 *   OKUMAZ (iOS'a aynalandıktan sonra `sk.train.*` satırları iOS'ta da durur;
 *   tohum onları yok sayar), diskteki EN/TR dosyasını kaynak alır, silmez,
 *   yeniden yazmaz; yalnız manifeste sayar. Yer tutucu `{{pN}}` → iOS özgünü
 *   üretilir: dizede tek yer tutucu varsa `%@`, birden çoksa `%N$@` (sıra
 *   dizedeki görünüşe göre — TR'de sıra değişebilir). TR eksikse uydurulmaz:
 *   hata (Server'da doğan grup bekleyen listesine düşmez; iki dil birlikte doğar).
 *   Manifest › `i18n.serverDogumlu` listesi bu grupları söyler (ayna testi
 *   iOS sayımından onları ayırır).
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
/** Metni Server'da doğan gruplar (yukarıdaki bölüm). */
const SERVER_DOGUMLU = ['train'];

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

/** `{{pN}}` görünüş sırası (yerTutucu listesi bu sırayla eşlenir). */
const pSirasi = (v) => [...v.matchAll(/\{\{p(\d+)\}\}/g)].map((m) => m[1]).join(',');

/** `i18n.cogul` mevcut manifestten taşınır (iOS'tan türemez) ve diske karşı denetlenir; bayat girdi hatadır. */
function cogulDefteri() {
  const mevcut = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')).i18n?.cogul : undefined;
  const defter = mevcut && typeof mevcut === 'object' && !Array.isArray(mevcut) ? mevcut : {};
  const disk = {}; // dil → grup → içerik
  const oku = (dil, grup) => {
    const yol = join(CIKTI, dil, `${grup}.json`);
    return ((disk[dil] ??= {})[grup] ??= existsSync(yol) ? JSON.parse(readFileSync(yol, 'utf8')) : {});
  };
  for (const [girdi, p] of Object.entries(defter)) {
    const i = girdi.indexOf(':');
    if (i <= 0) throw new Error(`cogul: \`grup:anahtar\` değil: ${JSON.stringify(girdi)}`);
    if (!/^p\d+$/.test(p)) throw new Error(`cogul: ${girdi} sayı yer tutucusu \`pN\` değil: ${JSON.stringify(p)}`);
    const [grup, anahtar] = [girdi.slice(0, i), girdi.slice(i + 1)];
    for (const dil of DILLER) {
      const d = oku(dil, grup);
      if (anahtar in d) throw new Error(`cogul: ${dil}/${girdi} çıplak anahtar diskte duruyor (yalnız _one/_other olur)`);
      for (const ek of ['_one', '_other']) {
        const v = d[`${anahtar}${ek}`];
        if (typeof v !== 'string') throw new Error(`cogul: ${dil}/${girdi}${ek} diskte yok (bayat defter)`);
        if (!v.includes(`{{${p}}}`)) throw new Error(`cogul: ${dil}/${girdi}${ek} sayı yer tutucusu {{${p}}} geçmiyor`);
      }
      if (pSirasi(d[`${anahtar}_one`]) !== pSirasi(d[`${anahtar}_other`])) {
        throw new Error(`cogul: ${dil}/${girdi} _one ile _other yer tutucu sırası farklı (özgün liste ortak)`);
      }
    }
  }
  return { defter, disk };
}

function cikar() {
  const cogul = cogulDefteri();
  const katalog = {}; // dil → grup → {anahtar: değer}
  const yerTutucu = {}; // "grup:anahtar" → {en: [...], tr: [...]}
  const sayilar = {};
  const anahtarlar = {}; // dil → Set("grup:anahtar") — iOS adıyla (çoğulda K)
  const cogulBir = { en: 0, tr: 0 }; // iOS gruplarında Server'da doğan `_one` sayısı
  for (const dil of DILLER) {
    katalog[dil] = {};
    const gorulen = new Set();
    anahtarlar[dil] = new Set();
    for (const [tam, deger] of oku(dil)) {
      if (gorulen.has(tam)) throw new Error(`${dil}: yinelenen anahtar ${tam}`);
      const [, grup, ...geri] = tam.split('.');
      if (SERVER_DOGUMLU.includes(grup)) continue; // ayna kopyası; kaynak Server
      gorulen.add(tam);
      if (!geri.length) throw new Error(`${dil}: grupsuz anahtar ${tam}`);
      const anahtar = geri.join('.');
      if (/_(one|other)$/.test(anahtar) && `${grup}:${anahtar.replace(/_(one|other)$/, '')}` in cogul.defter) {
        throw new Error(`${dil}: iOS ${tam} çoğul eki taşıyor — iOS'ta yalnız K durur (stringsdict ayna işidir)`);
      }
      const { yeni, ozgun } = yerTutucuya(deger);
      if (`${grup}:${anahtar}` in cogul.defter) {
        // ÇOĞUL: iOS K → `K_other`; `K_one` Server'da doğar (diskten), özgün liste ortak.
        const bir = cogul.disk[dil][grup][`${anahtar}_one`];
        if (ozgun.length) {
          (yerTutucu[`${grup}:${anahtar}_one`] ??= {})[dil] = ozgun;
          (yerTutucu[`${grup}:${anahtar}_other`] ??= {})[dil] = ozgun;
        }
        if (pSirasi(bir) !== pSirasi(yeni)) throw new Error(`cogul: ${dil}/${grup}:${anahtar}_one yer tutucu sırası iOS K ile farklı`);
        (katalog[dil][grup] ??= {})[`${anahtar}_one`] = bir;
        katalog[dil][grup][`${anahtar}_other`] = yeni;
        cogulBir[dil]++;
      } else {
        if (ozgun.length) (yerTutucu[`${grup}:${anahtar}`] ??= {})[dil] = ozgun;
        (katalog[dil][grup] ??= {})[anahtar] = yeni;
      }
      anahtarlar[dil].add(`${grup}:${anahtar}`);
    }
    // iOS'tan tohumlanan grupta ilanlı çoğulun K'si iOS'ta yoksa: sessiz geçiş yok.
    for (const girdi of Object.keys(cogul.defter)) {
      const grup = girdi.slice(0, girdi.indexOf(':'));
      if (!SERVER_DOGUMLU.includes(grup) && !anahtarlar[dil].has(girdi)) {
        throw new Error(`ölçülemedi: cogul ${girdi} iOS ${dil} \`.strings\`te yok (sk.${girdi.replace(':', '.')})`);
      }
    }
    sayilar[dil] = gorulen.size + cogulBir[dil];
  }
  // EN kaynaktır: TR'de olup EN'de olmayan anahtar kusurdur (uydurma ya da yetim).
  const yetim = [...anahtarlar.tr].filter((k) => !anahtarlar.en.has(k));
  if (yetim.length) throw new Error(`tr: EN karşılığı olmayan ${yetim.length} anahtar: ${yetim.slice(0, 5).join(', ')}`);
  // TR'de karşılığı olmayan anahtar uydurulmaz: bekleyen listesine girer.
  const bekleyen = [...anahtarlar.en].filter((k) => !anahtarlar.tr.has(k));
  // TR grup dosyası EN'in grup sırasını izler (EN'de olup TR'de hiç olmayan grup boş dosya olarak yazılır).
  katalog.tr = Object.fromEntries(Object.keys(katalog.en).map((g) => [g, katalog.tr[g] ?? {}]));
  serverGruplariniEkle(katalog, yerTutucu, sayilar);
  const onaysiz = onaysizDefteri(katalog, bekleyen);
  return { katalog, yerTutucu, sayilar, bekleyen, onaysiz, cogul: cogul.defter };
}

/** `i18n.onaysiz.tr` mevcut manifestten taşınır (iOS'tan türemez) ve denetlenir; bayat girdi hatadır. */
function onaysizDefteri(katalog, bekleyen) {
  const mevcut = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')).i18n?.onaysiz?.tr : undefined;
  const liste = Array.isArray(mevcut) ? mevcut : [];
  const bekleyenKume = new Set(bekleyen);
  const gorulen = new Set();
  for (const girdi of liste) {
    const i = typeof girdi === 'string' ? girdi.indexOf(':') : -1;
    if (i <= 0) throw new Error(`onaysiz.tr: \`grup:anahtar\` değil: ${JSON.stringify(girdi)}`);
    const [grup, anahtar] = [girdi.slice(0, i), girdi.slice(i + 1)];
    if (gorulen.has(girdi)) throw new Error(`onaysiz.tr: yinelenen girdi ${girdi}`);
    gorulen.add(girdi);
    if (!(anahtar in (katalog.en[grup] ?? {}))) throw new Error(`onaysiz.tr: EN'de olmayan anahtar ${girdi} (bayat defter)`);
    if (!(anahtar in (katalog.tr[grup] ?? {}))) throw new Error(`onaysiz.tr: TR'si olmayan anahtar ${girdi} — onaysız ≠ bekleyen (TR yok)`);
    if (bekleyenKume.has(girdi)) throw new Error(`onaysiz.tr: ${girdi} bekleyen'de de var — iki defter kesişemez`);
  }
  return liste;
}

/** `{{pN}}` → iOS özgün belirteç listesi (dizedeki görünüş sırası). */
function iosOzgunu(deger) {
  const sira = [...deger.matchAll(/\{\{p(\d+)\}\}/g)].map((m) => Number(m[1]));
  if (!sira.length) return null;
  return new Set(sira).size === 1 && sira.length === 1 ? ['%@'] : sira.map((n) => `%${n}$@`);
}

/** Server'da doğan grupları diskten okuyup kataloğa ekler (kaynak = disk; iOS değil). */
function serverGruplariniEkle(katalog, yerTutucu, sayilar) {
  for (const grup of SERVER_DOGUMLU) {
    const dosya = {};
    for (const dil of DILLER) {
      const yol = join(CIKTI, dil, `${grup}.json`);
      if (!existsSync(yol)) throw new Error(`${dil}/${grup}.json yok: Server'da doğan grup iki dilde birlikte doğar`);
      dosya[dil] = JSON.parse(readFileSync(yol, 'utf8'));
    }
    const enK = Object.keys(dosya.en);
    const trK = new Set(Object.keys(dosya.tr));
    const eksik = enK.filter((k) => !trK.has(k));
    const fazla = [...trK].filter((k) => !(k in dosya.en));
    if (eksik.length || fazla.length) {
      throw new Error(`${grup}: EN/TR anahtar kümesi farklı (TR eksik ${eksik.slice(0, 3)} · TR fazla ${fazla.slice(0, 3)}) — uydurulmaz`);
    }
    for (const dil of DILLER) {
      katalog[dil][grup] = dosya[dil];
      sayilar[dil] += enK.length;
      for (const [k, v] of Object.entries(dosya[dil])) {
        const ozgun = iosOzgunu(v);
        if (ozgun) (yerTutucu[`${grup}:${k}`] ??= {})[dil] = ozgun;
      }
    }
  }
}

function manifestI18n({ katalog, yerTutucu, sayilar, bekleyen, onaysiz, cogul }) {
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
      onaysiz: 'TR\'si var ama onayı yok (yazan onaylamaz, KARAR 23/81): TR dosyasında durur, tüketici TR gösterir; `onaysiz.tr` defteri iOS\'tan türemez, tohum taşır; onay = okuyanın satırı listeden çıkarması; bekleyen ile kesişmez',
      cogul:
        "i18next v4 çoğul (Blok 166): `K_one` + `K_other`, çıplak K yok; `cogul` = {\"grup:K\": \"pN\"} sayıyı söyleyen yer tutucu, tüketici t(K, { pN: n, count: n }) çağırır. iOS karşılığı: `.strings` K = `_other`, stringsdict one/other — ayna yazar. `_one` iOS'tan tohumlanmaz, Server'da doğar (tohum diskten taşır). TR one = other (Türkçede sayıdan sonra ad tekil); TR `_one` yeni satırdır → `onaysiz.tr`, TR `_other` okunmuş eski TR ile bayt bayt aynı → deftere girmez",
    },
    diller: DILLER,
    serverDogumlu: SERVER_DOGUMLU,
    anahtar: sayilar.en,
    grup: Object.fromEntries(gruplar.map((g) => [g, Object.keys(katalog.en[g]).length])),
    bekleyen: { tr: bekleyen },
    onaysiz: { tr: onaysiz },
    cogul,
    yerTutucu,
  };
}

// Denetimde kaynak izi (commit, tarih) içerik değildir: iOS ilerler, `sk.*` aynı kalabilir.
const icerik = (m) => JSON.stringify({ ...m, kaynakIzi: undefined });

function main() {
  const denetle = process.argv.includes('--denetle');
  const cikti = cikar();
  const { katalog, yerTutucu, sayilar, bekleyen, onaysiz } = cikti;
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
      console.error('  ≠ index.json › i18n (sayılar / yerTutucu / bekleyen / onaysiz iOS ile aynı değil)');
      fark++;
    }
    process.stdout.write(
      JSON.stringify({ kaynak: IOS_REF ?? 'çalışma ağacı', anahtar: sayilar, grup: gruplar.length, bekleyen: { tr: bekleyen.length }, onaysiz: { tr: onaysiz.length }, fark, anahtarFarki }) + '\n',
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
      if (SERVER_DOGUMLU.includes(grup)) continue; // kaynak dosyanın kendisi; yeniden yazılmaz
      writeFileSync(join(CIKTI, dil, `${grup}.json`), JSON.stringify(anahtarlar, null, 1) + '\n');
    }
  }

  manifest.i18n = yeniI18n;
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + '\n');
  console.log(
    `✅ i18n tohumu (${IOS_REF ?? 'çalışma ağacı'}): EN ${sayilar.en} · TR ${sayilar.tr} anahtar · ${gruplar.length} grup ` +
      `(Server'da doğan: ${SERVER_DOGUMLU.join(', ')}) · ` +
      `yer tutuculu ${Object.keys(yerTutucu).length} · TR bekleyen ${bekleyen.length} · TR onaysız ${onaysiz.length}`,
  );
}

main();
