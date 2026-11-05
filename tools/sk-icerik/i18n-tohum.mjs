/**
 * SK I18N EVİ — manifest üreteci + iOS aynası ölçümü (yön: Server → iOS)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * YÖN (EL-KITABI «i18n yönü», 2026-11-05 · DENETIM-TR-ONAY-215 · P09 KUYRUK K16):
 * her `sk.*` metni (train, m3 dahil) ÖNCE BU KATALOGDA doğar; iOS
 * `tools/sk-bilgi/ayna.py --i18n` ile buradan çeker (`ayna.py:38`,
 * `sk_i18n_ayna_guard` E kuralı). Bu betik katalog dosyalarına (`<dil>/<grup>.json`)
 * HİÇ YAZMAZ ve HİÇ SİLMEZ; yalnız manifesti (`index.json › i18n`) diskten üretir.
 * iOS'u yalnız `--denetle`de ve yalnız ÖLÇMEK için okur.
 *
 * Tarihçe: betik 2026-09-28'de iOS `sk.*` satırlarını buraya tohumlamak için
 * yazıldı (244 → 862 → 1444 anahtar; son tohum iOS 9dd01596, manifest
 * `tohumIzi`). O yazım yolu iOS'un eski baytıyla Server'ı ezebiliyordu (Onay 215
 * m3 «1SA» → «1S», m3 `durum.sinirli` silinirdi) — 2026-11-05'te kaldırıldı.
 * Eski `SERVER_DOGUMLU = ['train']` listesi o tohumun atlama listesiydi, yön
 * kuralı değil; artık her grup Server'da doğar, liste yok.
 *
 * Kullanım:
 *   node tools/sk-icerik/i18n-tohum.mjs                  # manifesti diskten yazar (katalog dosyasına dokunmaz)
 *   node tools/sk-icerik/i18n-tohum.mjs --denetle        # yazmaz: manifest farkı + iOS aynası ölçümü
 *   node tools/sk-icerik/i18n-tohum.mjs --denetle --ref origin/sk   # iOS'u o commit'ten okur (git show)
 *   Ortam: CHW_IOS_KOK (iOS deposu) · CHW_IOS_REF (= --ref)
 *
 * ═══ BİÇİM (i18next, compatibilityJSON v4) ═══════════════════════════════
 *   src/content/sk/i18n/{en,tr}/<grup>.json   grup = `sk.<grup>.…` anahtarının 2. parçası
 *   Dosyanın içi DÜZ: `sk.<grup>.` ön eki atılır, kalan nokta anahtarın
 *   parçasıdır (`cip.json` → {"lfa": …, "lfa.equipment": …}). İç içe (nested)
 *   JSON OLAMAZ (önek çakışması). Tüketici `keySeparator: false` kullanır.
 *   Yer tutucu `{{pN}}`; iOS özgün belirteci manifest › `i18n.yerTutucu`da.
 *   Defter TAŞINIR ve DENETLENİR: her girdinin anahtarı katalogda var, listenin
 *   uzunluğu değerdeki `{{pN}}` sayısına eşit (bayat/eksik girdi hata, sessiz
 *   budama yok). Yeni anahtarın girdisi üretilir: tek yer tutucu `%@`, birden
 *   çoksa `%N$@` (dizedeki görünüş sırası — TR'de sıra değişebilir).
 *   Yüzde: yerTutucu listesindeki anahtarda JSON `%` ↔ iOS `%%`; yer tutucusuz
 *   dizede `%` aynen ("TRAIL %"). Ayna geri çevirir.
 *   TR BEKLEYEN: EN JSON'da olup TR JSON'da olmayan anahtar (TR uydurulmaz);
 *   manifest › `i18n.bekleyen.tr` (tüketici EN gösterir). TR'de olup EN'de
 *   olmayan anahtar hatadır (yetim).
 *   TR ONAYSIZ (Blok 104, KARAR 81): TR'si VAR, onayı YOK (yazan onaylamaz).
 *   Defter `i18n.onaysiz.tr` = [`grup:anahtar`] mevcut manifestten TAŞINIR ve
 *   denetlenir (EN'de ve TR'de var, bekleyen'le kesişmez; bayat girdi hata).
 *   Onay = okuyan oturumun satırı listeden çıkarması.
 *
 * ═══ ÇOĞUL (Blok 166) ═══════════════════════════════════════════════════
 *   Sayı taşıyan anahtar i18next v4 çifti: `K_one` + `K_other`, çıplak K YOK.
 *   Defter `i18n.cogul` = {"grup:K": "pN"} taşınır ve denetlenir (EN ve TR'de
 *   `K_one` + `K_other` var, K yok, `{{pN}}` ikisinde de geçer, yer tutucu sırası
 *   aynı). iOS karşılığı: `.strings` K = `_other`, stringsdict one/other — ayna yazar.
 *
 * ═══ iOS AYNASI ÖLÇÜMÜ (`--denetle`) ════════════════════════════════════
 *   iOS `AYNA.json › i18n.kaynakOzet` her Server dosyasının aynalandığı andaki
 *   sha256'sını taşır. Dosya dosya:
 *     · ÖZET = bugünkü Server dosyası → ayna GÜNCEL: o dosyanın her anahtarı iOS
 *       `.strings`te bayt bayt (Server → iOS çevirimi ve ters çözüm, ayna.py'nin
 *       kuralı) ve iOS'ta o grupta Server'da olmayan `sk.*` YOK. Sapma = İHLAL
 *       (iOS'ta elle değişen satır ya da iOS'ta doğan metin).
 *     · ÖZET ≠ → ayna GERİDE (Server önce indi ya da iOS başka Server sürümünü
 *       aynaladı): kusur DEĞİL, `bekleyen` raporunda dosya ve anahtar sayısıyla
 *       yazılır; iOS tarafı aynayı tazeler (ayna.py --i18n).
 *     · iOS'ta Server'da hiç olmayan grup ve ayna kaydı da yok → İHLAL.
 *   Çıkış: 0 = manifest fark 0 ve ihlal 0 · 1 = fark/ihlal · iOS okunamazsa
 *   "ölçülemedi" (çıkış 2; temiz SAYILMAZ).
 *
 * ⚠ iOS deposu SALT OKUNUR: yazılmaz.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
const IOS_AYNA = 'CryptoHighway/SK/Bilgi/icerik/AYNA.json';
const EV = join(KOK, 'src/content/sk/i18n');
const MANIFEST = join(KOK, 'src/content/sk/index.json');
const DILLER = ['en', 'tr'];

// `"sk.grup.anahtar" = "değer";` — değer kaçışlı tırnak taşıyabilir.
const SATIR = /^\s*"(sk\.[^"]+)"\s*=\s*"((?:[^"\\]|\\.)*)"\s*;\s*$/;
// Apple format belirteçleri: %@ %d %ld %lld %u %f %.2f %N$@ …
const BELIRTEC = /%(?:(\d+)\$)?(?:[-+0#]*\d*(?:\.\d+)?)(?:hh|h|ll|l|q|z|t|j)?[@dDiuUxXoOfeEgGcCsSp]/g;

class Olculemedi extends Error {}

const git = (...a) => execFileSync('git', ['-C', IOS_KOK, ...a], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
const sha = (metin) => createHash('sha256').update(metin, 'utf8').digest('hex');
const jsonOku = (yol) => JSON.parse(readFileSync(yol, 'utf8'));

/** iOS `.strings` ham değeri → metin (kaçış çözümü). ayna.py ters çözümünün kaynağı. */
function coz(ham) {
  return ham.replace(/\\(["\\nt])/g, (_, c) => ({ n: '\n', t: '\t' })[c] ?? c);
}

/** iOS değeri → `{{pN}}` + özgün belirteç listesi. ayna.py ters çözümünün kaynağı. */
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

/** JSON değeri → iOS `.strings` ham değeri (ayna.py `iosa` ile aynı kural; test A4 `iosaGeri`). */
function iosa(deger, ozgun) {
  let v = deger;
  if (ozgun?.length) {
    v = v.replace(/%/g, '%%');
    let i = 0;
    v = v.replace(/\{\{p\d+\}\}/g, () => ozgun[i++] ?? '\u0000');
    if (i !== ozgun.length || v.includes('\u0000')) return null;
  }
  return v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
}

/** `{{pN}}` görünüş sırası. */
const pSirasi = (v) => [...v.matchAll(/\{\{p(\d+)\}\}/g)].map((m) => m[1]);

/** `{{pN}}` → iOS özgün belirteç listesi (yeni anahtar için). */
function iosOzgunu(deger) {
  const sira = pSirasi(deger).map(Number);
  if (!sira.length) return null;
  return sira.length === 1 ? ['%@'] : sira.map((n) => `%${n}$@`);
}

// ─── Server evi (kaynak) ───────────────────────────────────────────────

/** Disk kataloğu: grup sırası mevcut manifestin sırasıdır, yeni grup alfabetik sona eklenir. */
function diskKatalogu(eski) {
  const dosyalar = Object.fromEntries(
    DILLER.map((d) => {
      if (!existsSync(join(EV, d))) throw new Error(`${d}/ klasörü yok: ${join(EV, d)}`);
      return [d, readdirSync(join(EV, d)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))];
    }),
  );
  const enKume = new Set(dosyalar.en);
  const trFazla = dosyalar.tr.filter((g) => !enKume.has(g));
  if (trFazla.length) throw new Error(`tr/ grup dosyası EN'de yok (yetim): ${trFazla.join(', ')}`);
  const eskiSira = Object.keys(eski.grup ?? {});
  const bayat = eskiSira.filter((g) => !enKume.has(g));
  if (bayat.length) throw new Error(`manifest grup diskte yok (bayat): ${bayat.join(', ')} — grup silinmez (eksiltme yasak)`);
  const gruplar = [...eskiSira, ...dosyalar.en.filter((g) => !eskiSira.includes(g)).sort()];
  const katalog = { en: {}, tr: {} };
  for (const g of gruplar) {
    katalog.en[g] = jsonOku(join(EV, 'en', `${g}.json`));
    const trYol = join(EV, 'tr', `${g}.json`);
    katalog.tr[g] = existsSync(trYol) ? jsonOku(trYol) : null;
  }
  for (const d of DILLER)
    for (const [g, ic] of Object.entries(katalog[d]))
      for (const [k, v] of Object.entries(ic ?? {})) if (typeof v !== 'string') throw new Error(`${d}/${g}.json › ${k}: değer metin değil`);
  return { gruplar, katalog };
}

/** `i18n.cogul` taşınır ve diske karşı denetlenir; bayat girdi hatadır. */
function cogulDefteri(eski, katalog) {
  const defter = eski.cogul && typeof eski.cogul === 'object' && !Array.isArray(eski.cogul) ? eski.cogul : {};
  for (const [girdi, p] of Object.entries(defter)) {
    const i = girdi.indexOf(':');
    if (i <= 0) throw new Error(`cogul: \`grup:anahtar\` değil: ${JSON.stringify(girdi)}`);
    if (!/^p\d+$/.test(p)) throw new Error(`cogul: ${girdi} sayı yer tutucusu \`pN\` değil: ${JSON.stringify(p)}`);
    const [grup, anahtar] = [girdi.slice(0, i), girdi.slice(i + 1)];
    for (const dil of DILLER) {
      const d = katalog[dil][grup] ?? {};
      if (anahtar in d) throw new Error(`cogul: ${dil}/${girdi} çıplak anahtar diskte duruyor (yalnız _one/_other olur)`);
      for (const ek of ['_one', '_other']) {
        const v = d[`${anahtar}${ek}`];
        if (typeof v !== 'string') throw new Error(`cogul: ${dil}/${girdi}${ek} diskte yok (bayat defter)`);
        if (!v.includes(`{{${p}}}`)) throw new Error(`cogul: ${dil}/${girdi}${ek} sayı yer tutucusu {{${p}}} geçmiyor`);
      }
      if (pSirasi(d[`${anahtar}_one`]).join() !== pSirasi(d[`${anahtar}_other`]).join()) {
        throw new Error(`cogul: ${dil}/${girdi} _one ile _other yer tutucu sırası farklı (özgün liste ortak)`);
      }
    }
  }
  for (const dil of DILLER)
    for (const [g, d] of Object.entries(katalog[dil]))
      for (const k of Object.keys(d ?? {})) {
        const m = k.match(/^(.*)_(one|other)$/);
        if (m && !(`${g}:${m[1]}` in defter)) throw new Error(`cogul: ${dil}/${g}:${k} çoğul eki taşıyor ama \`cogul\`da ilanlı değil`);
      }
  return defter;
}

/** `i18n.yerTutucu` taşınır + denetlenir; yeni anahtara üretilir. Sıra: mevcut defter, sonra katalog sırasıyla yeniler. */
function yerTutucuDefteri(eski, gruplar, katalog) {
  const defter = eski.yerTutucu && typeof eski.yerTutucu === 'object' ? eski.yerTutucu : {};
  const yeni = {};
  const deger = (dil, gk) => {
    const i = gk.indexOf(':');
    return katalog[dil][gk.slice(0, i)]?.[gk.slice(i + 1)];
  };
  for (const [gk, diller] of Object.entries(defter)) {
    for (const [dil, liste] of Object.entries(diller ?? {})) {
      const v = deger(dil, gk);
      if (v === undefined) throw new Error(`yerTutucu: ${dil}/${gk} katalogda yok (bayat defter)`);
      if (!Array.isArray(liste) || liste.length !== pSirasi(v).length) {
        throw new Error(`yerTutucu: ${dil}/${gk} liste ${JSON.stringify(liste)} ≠ değerdeki ${pSirasi(v).length} {{pN}}`);
      }
      if (v.includes('%%')) throw new Error(`yerTutucu: ${dil}/${gk} biçim dizesinde \`%%\` (JSON'da yüzde tektir; ayna iOS'ta %% yazar)`);
      (yeni[gk] ??= {})[dil] = liste;
    }
  }
  for (const dil of DILLER)
    for (const g of gruplar)
      for (const [k, v] of Object.entries(katalog[dil][g] ?? {})) {
        const oz = iosOzgunu(v);
        if (oz && !yeni[`${g}:${k}`]?.[dil]) (yeni[`${g}:${k}`] ??= {})[dil] = oz;
      }
  return yeni;
}

/** `i18n.onaysiz.tr` taşınır ve denetlenir; bayat girdi hatadır. */
function onaysizDefteri(eski, katalog, bekleyen) {
  const liste = Array.isArray(eski.onaysiz?.tr) ? eski.onaysiz.tr : [];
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

/** Server evi → manifest `i18n` bölümü (yalnız diskten + taşınan defterlerden). */
function manifestUret(eski) {
  const { gruplar, katalog } = diskKatalogu(eski);
  const bekleyen = [];
  for (const g of gruplar) {
    const tr = katalog.tr[g] ?? {};
    const yetim = Object.keys(tr).filter((k) => !(k in katalog.en[g]));
    if (yetim.length) throw new Error(`tr/${g}.json: EN karşılığı olmayan ${yetim.length} anahtar: ${yetim.slice(0, 5).join(', ')}`);
    for (const k of Object.keys(katalog.en[g])) if (!(k in tr)) bekleyen.push(`${g}:${k}`);
  }
  const cogul = cogulDefteri(eski, katalog);
  const yerTutucu = yerTutucuDefteri(eski, gruplar, katalog);
  const onaysiz = onaysizDefteri(eski, katalog, bekleyen);
  const grup = Object.fromEntries(gruplar.map((g) => [g, Object.keys(katalog.en[g]).length]));
  const i18n = {
    uretim: 'tools/sk-icerik/i18n-tohum.mjs',
    nobet: 'tools/nobet/sk_i18n_parite_guard.py',
    kaynak: 'Server src/content/sk/i18n/{en,tr}/<grup>.json (metnin evi; her sk.* burada doğar)',
    ...(eski.tohumIzi ? { tohumIzi: eski.tohumIzi } : {}),
    yon: 'Server → iOS (ayna.py --i18n) · sk-core · RN; iOS → Server tohumu kapandı (EL-KITABI «i18n yönü», 2026-11-05)',
    bicim: {
      kutuphane: 'i18next',
      compatibilityJSON: 'v4',
      yol: 'src/content/sk/i18n/<dil>/<grup>.json',
      namespace: 'grup = `sk.<grup>.…` anahtarının 2. parçası',
      anahtar: 'düz; `sk.<grup>.` ön eki atılır; keySeparator: false (iç içe olamaz: önek çakışması)',
      yerTutucu: '{{pN}} ↔ iOS özgün belirteci (aşağıda; yeni anahtarda tek ise %@, çok ise %N$@)',
      yuzde: 'yerTutucu listesindeki anahtarlarda iOS `%%` ↔ JSON `%`; yer tutucusuz dizede `%` aynen',
      bekleyen: 'EN JSON\'da olup TR JSON\'da olmayan anahtar: TR uydurulmaz; `bekleyen.tr` listesinde durur (tüketici EN gösterir)',
      onaysiz: 'TR\'si var ama onayı yok (yazan onaylamaz, KARAR 23/81): TR dosyasında durur, tüketici TR gösterir; `onaysiz.tr` defteri elle yönetilir, üreteç taşır ve denetler; onay = okuyanın satırı listeden çıkarması; bekleyen ile kesişmez',
      cogul:
        "i18next v4 çoğul (Blok 166): `K_one` + `K_other`, çıplak K yok; `cogul` = {\"grup:K\": \"pN\"} sayıyı söyleyen yer tutucu, tüketici t(K, { pN: n, count: n }) çağırır. iOS karşılığı: `.strings` K = `_other`, stringsdict one/other — ayna yazar. TR one = other (Türkçede sayıdan sonra ad tekil)",
    },
    diller: DILLER,
    anahtar: Object.values(grup).reduce((t, n) => t + n, 0),
    grup,
    bekleyen: { tr: bekleyen },
    onaysiz: { tr: onaysiz },
    cogul,
    yerTutucu,
  };
  return { i18n, gruplar, katalog };
}

// ─── iOS aynası (yalnız ölçüm) ──────────────────────────────────────────

function iosOku(goreli) {
  if (IOS_REF) {
    try {
      return git('show', `${IOS_REF}:${goreli}`);
    } catch {
      throw new Olculemedi(`ölçülemedi: ${IOS_KOK} içinde ${IOS_REF}:${goreli} okunamadı`);
    }
  }
  const yol = join(IOS_KOK, goreli);
  if (!existsSync(yol)) throw new Olculemedi(`ölçülemedi: ${yol} yok (CHW_IOS_KOK?)`);
  return readFileSync(yol, 'utf8');
}

/** iOS `sk.*` → Map(tam anahtar → HAM değer). */
function iosStrings(dil) {
  const metin = iosOku(`${IOS_YER}/${dil}.lproj/Localizable.strings`);
  const m = new Map();
  let kaba = 0;
  for (const s of metin.split('\n')) {
    if (/^\s*"sk\./.test(s)) kaba++;
    const e = s.match(SATIR);
    if (!e) continue;
    if (m.has(e[1])) throw new Olculemedi(`ölçülemedi: iOS ${dil} yinelenen anahtar ${e[1]}`);
    m.set(e[1], e[2]);
  }
  if (kaba !== m.size) throw new Olculemedi(`ölçülemedi: iOS ${dil} ${kaba} "sk." satırı var, ${m.size} ayrıştırıldı`);
  return m;
}

/** Server dosyası ↔ iOS `.strings` — güncel dosyada bayt bayt; gerideyse rapor. */
function iosAynasi({ i18n, gruplar, katalog }) {
  let kayit;
  try {
    kayit = JSON.parse(iosOku(IOS_AYNA)).i18n?.kaynakOzet;
  } catch (e) {
    if (e instanceof Olculemedi) throw e;
    throw new Olculemedi(`ölçülemedi: iOS ${IOS_AYNA} › i18n.kaynakOzet okunamadı (${e.message})`);
  }
  if (!kayit || typeof kayit !== 'object') throw new Olculemedi(`ölçülemedi: iOS ${IOS_AYNA} › i18n.kaynakOzet yok`);
  const guncel = [];
  const geride = {}; // "dil/grup.json" → farklı anahtar sayısı (iOS ↔ Server)
  const ihlal = [];
  for (const dil of DILLER) {
    const ios = iosStrings(dil);
    const iosGrup = new Map(); // grup → [tam]
    for (const tam of ios.keys()) {
      const [, g, ...geri] = tam.split('.');
      if (!geri.length) ihlal.push(`${dil}: grupsuz iOS anahtarı ${tam}`);
      else (iosGrup.get(g) ?? iosGrup.set(g, []).get(g)).push(tam);
    }
    for (const g of new Set([...gruplar, ...iosGrup.keys()])) {
      const dosya = `${dil}/${g}.json`;
      const yol = join(EV, dosya);
      const server = katalog[dil][g];
      const iosAnahtar = iosGrup.get(g) ?? [];
      if (!server) {
        // Server'da bu dilde dosya yok (TR bekleyen grup ya da iOS'ta doğan grup).
        if (!iosAnahtar.length) continue;
        if (kayit[dosya]) geride[dosya] = iosAnahtar.length;
        else ihlal.push(`${dosya}: iOS'ta ${iosAnahtar.length} sk.${g}.* var, Server'da dosya ve ayna kaydı yok (iOS'ta doğan metin)`);
        continue;
      }
      // Server anahtarı → iOS anahtarı: çoğulda K_one/K_other iOS'ta K (stringsdict ayna işidir).
      const bekle = new Map();
      for (const [k, v] of Object.entries(server)) {
        const m = k.match(/^(.*)_(one|other)$/);
        if (m && `${g}:${m[1]}` in i18n.cogul) {
          if (m[2] === 'other') bekle.set(`sk.${g}.${m[1]}`, [v, `${g}:${k}`]);
        } else bekle.set(`sk.${g}.${k}`, [v, `${g}:${k}`]);
      }
      const farkli = [];
      for (const [tam, [v, gk]] of bekle) {
        const ham = ios.get(tam);
        const oz = i18n.yerTutucu[gk]?.[dil];
        if (ham === undefined) farkli.push(`${tam}: iOS'ta yok`);
        else if (iosa(v, oz) !== ham) farkli.push(`${tam}: «${iosa(v, oz)}» ≠ «${ham}»`);
        else if (oz && (() => { const r = yerTutucuya(coz(ham)); return r.yeni !== v || r.ozgun.join('\u0001') !== oz.join('\u0001'); })()) {
          farkli.push(`${tam}: ters çözüm Server değerini vermiyor`);
        }
      }
      for (const tam of iosAnahtar) if (!bekle.has(tam)) farkli.push(`${tam}: iOS'ta var, Server'da yok`);
      // Bekleyen = "TR yok": iOS TR'de satırı varsa TR Server'dan düşmüş demektir (eksiltme) — ayna durumundan bağımsız ihlal.
      if (dil === 'tr') {
        for (const gk of i18n.bekleyen.tr.filter((x) => x.startsWith(`${g}:`))) {
          const tam = `sk.${g}.${gk.slice(g.length + 1).replace(/_other$/, '')}`;
          if (ios.has(tam)) ihlal.push(`${dosya} bekleyen ${gk}: iOS TR'de satırı var (TR Server'dan düşmüş)`);
        }
      }
      if (kayit[dosya] === sha(readFileSync(yol, 'utf8'))) {
        guncel.push(dosya);
        for (const f of farkli) ihlal.push(`${dosya} (ayna güncel) ${f}`);
      } else if (farkli.length) {
        geride[dosya] = farkli.length;
      } else {
        guncel.push(dosya); // özet eski ama bayt aynı (ör. yalnız biçim): aynalı sayılır
      }
    }
  }
  return { guncel: guncel.length, geride, ihlal };
}

// Manifest kıyası: alan sırası değil içerik.
const icerik = (m) => JSON.stringify(m);

function main() {
  const denetle = process.argv.includes('--denetle');
  const manifest = existsSync(MANIFEST) ? jsonOku(MANIFEST) : {};
  const eski = { ...(manifest.i18n ?? {}) };
  // Geçiş: eski `kaynakIzi` (son iOS tohumu) tarihçe olarak `tohumIzi`ne taşınır; bir daha güncellenmez.
  if (!eski.tohumIzi && eski.kaynakIzi) eski.tohumIzi = eski.kaynakIzi;
  const uretim = manifestUret(eski);
  const { i18n } = uretim;

  if (denetle) {
    const fark = icerik(manifest.i18n ?? {}) === icerik(i18n) ? 0 : 1;
    if (fark) console.error('  ≠ index.json › i18n diskten üretilenle aynı değil (sayılar / yerTutucu / bekleyen / onaysiz / cogul / metin) — `node tools/sk-icerik/i18n-tohum.mjs` yazar');
    let ios;
    try {
      ios = iosAynasi(uretim);
    } catch (e) {
      if (!(e instanceof Olculemedi)) throw e;
      console.error(`  ${e.message}`);
      process.stdout.write(JSON.stringify({ kaynak: 'Server', ios: 'ölçülemedi', fark }) + '\n');
      process.exit(2);
    }
    for (const h of ios.ihlal.slice(0, 20)) console.error(`  ✗ ${h}`);
    process.stdout.write(
      JSON.stringify({
        kaynak: 'Server',
        anahtar: i18n.anahtar,
        grup: Object.keys(i18n.grup).length,
        bekleyen: { tr: i18n.bekleyen.tr.length },
        onaysiz: { tr: i18n.onaysiz.tr.length },
        fark,
        ios: { ref: IOS_REF ?? 'çalışma ağacı', guncel: ios.guncel, geride: ios.geride, ihlal: ios.ihlal.length },
      }) + '\n',
    );
    process.exit(fark === 0 && ios.ihlal.length === 0 ? 0 : 1);
  }

  // YAZIM: yalnız manifest. Katalog dosyalarına (<dil>/<grup>.json) yazılmaz, silinmez.
  manifest.i18n = i18n;
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + '\n');
  console.log(
    `✅ i18n manifesti (kaynak Server): EN ${i18n.anahtar} anahtar · ${Object.keys(i18n.grup).length} grup · ` +
      `yer tutuculu ${Object.keys(i18n.yerTutucu).length} · TR bekleyen ${i18n.bekleyen.tr.length} · TR onaysız ${i18n.onaysiz.tr.length}`,
  );
}

main();
