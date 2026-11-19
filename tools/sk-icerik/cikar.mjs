/**
 * SK İÇERİK ÇIKARICISI — 191 bilgi sayfası → tek kaynak EN katalog
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Prototipin bilgi sayfaları (`src/content/info/*.ts`) İngilizce ve KOD İÇİNE
 * gömülü. 2.0'da metin tek kaynaktan gelir (plan arşivi G): sunucuda EN
 * katalog, TR sonra. Bu betik o kataloğu prototipin KENDİ kaynağından üretir.
 *
 * Kullanım:
 *   node tools/sk-icerik/cikar.mjs            # kataloğu yazar
 *   node tools/sk-icerik/cikar.mjs --denetle  # yazmaz, farkı söyler (nöbet)
 *
 * ═══ CANLI DİL SÜPÜRMESİ ═════════════════════════════════════════════════
 * KARAR (Reader 2026-09-19): SIMULATED ailesi bitti; oyun "live data ·
 * virtual $" konuşur. Kurallar M0'ın `build/parts/livedata.js` dosyasında
 * yaşıyor ve oradan BURAYA taşındı (M0 bir depo değil, araç klasörü; sunucu
 * ona bağımlı olamaz). Süpürme: SIMULATED/demo → in-game · para çipleri →
 * VIRTUAL $ · veri kaynağı → IN-GAME · Play/Craft → Fun/Ranked.
 *
 * ⚠ `connects.product` SÜPÜRÜLMEZ. O satırlar ürünün ve zincirin NE YAPACAĞINI
 *   anlatıyor ("Spent KEYS go to the company's for-sale stock, not burned")
 *   ve onları yeniden yazmak bir KARAR vermektir — benim değil. Bu yüzden
 *   olduğu gibi taşınır ve `urunKarari: true` ile İŞARETLENİR. M0'ın kendi
 *   süpürücüsü bu alana da dokunuyordu; burada bilerek dokunulmuyor.
 *
 * ═══ DOĞRULUK DÜZELTMELERİ (2026-09-26) ═══════════════════════════════════
 * Süpürme KELİME değiştirir, DAVRANIŞI değil. 2.0'da kurulan bir modülün
 * kodu prototipten ayrıldıysa (strike: hediye maliyet yok, bot yok, pencere
 * 24 saat), o sayfaların metni `dogruluk.mjs`teki düzeltmelerle koda uyar.
 * Her düzeltme beklenen prototip metnini (`once`) taşır; tutmazsa UYGULANMAZ
 * ve "bayat" sayılır — `--denetle` bunu fark olarak döner (nöbet İ1).
 *
 * ═══ KAPSAM KARARI (2026-10-01) ══════════════════════════════════════════
 * Feragat "BTC, ETH, SOL, JUP and PAXG appear only as live price references"
 * der; prototipin dört `urun` satırı hisse/şirket piyasası anıyordu. Ürün
 * feragate uyar: `kapsam.mjs` YALNIZ o satırları, aynı `once`/`sonra`
 * kuralıyla değiştirir (MAGAZA-2.0 §14.10 R3 · DERSLER KARAR 22). Süpürme ve
 * doğruluk düzeltmesi `urun`a hâlâ dokunmaz.
 *
 * TR DURUMU TEK KAYNAKTAN (#288, 2026-11-19): `info/index.json` › `tr`
 *   (`trAnahtari()`: `pending|kismi|onayli` + onaylı/bekleyen gruplar). Eski
 *   `strings/tr.pending.json` iskeleti (09-19) artık ÜRETİLMEZ — TR yazılıp
 *   onaylandıktan sonra da «TR yok» diyen ikinci bir kopya bayatlıyordu.
 *
 * ═══ EL YAZISI GRUPLAR (2026-09-28) ══════════════════════════════════════
 * Prototipte karşılığı olmayan ⓘ sayfaları (`ch.*`, M1-E §9 D3) aynı klasörde
 * `kaynak: "el — …"` ile durur. Çıkarıcı onları üretmez ve silmez; yalnız
 * denetler (`elYazisiGruplari`) ve özete `elYazisi` olarak sayar.
 *
 * ═══ MARKA SÖZLÜĞÜ (2026-09-30, KARAR 22 + 24) ════════════════════════════
 * Katalog en son `marka.mjs › katalogMarkala`dan geçer: üçüncü taraf ürün adı
 * rol adına, kararRef başlığı ürün adı ve "prototype" taşımayan başlığa döner.
 * Sözlük tek dosyadır (`src/content/sk/marka/sozluk.json`); KARAR 22 (c)
 * istisnaları (veri kaynağı · gerçek sayının kaynağı · lisans) orada TAM ifade
 * olarak korunur. `urun` satırı da buradan geçer — yalnız ad değişir, karar
 * aynı kalır; süpürme ve doğruluk düzeltmesi `urun`a hâlâ dokunmaz.
 *
 * ═══ KESME TEK KARAKTER (Blok 206, KARAR 91) ══════════════════════════════
 * Kesme işareti EN ve TR'de tek karakter: düz ' (U+0027). Prototip EN'i kıvrık
 * ’ (U+2019) yazıyor; katalog markadan HEMEN ÖNCE `kesmeDuzle`den geçer (her
 * dize alanı, `urun` dahil — kelime değil karakter değişir). `dogruluk.mjs`,
 * `kapsam.mjs`, `urun-kaynak.mjs` `once`ları prototip metnine baktığı için
 * kıvrık kalır; marka sözlüğü düzlenmiş metne bakar, kalıpları tek karakterdir.
 * Kapsam kesme işaretidir; tırnak “ ” bu kuralın dışında (katalogda ‘ yok).
 *
 * ⚠ KAYNAK SALT OKUNUR: kilitli klasör ve dondurulmuş klon YAZILMAZ.
 */
import { execFileSync } from 'node:child_process';
import { register } from 'node:module';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { kapsamUygula } from './kapsam.mjs';
import { kaynakUygula } from './urun-kaynak.mjs';
import { canliDilUygula } from './urun-canli-dil.mjs';
import { duzeltmeleriUygula } from './dogruluk.mjs';
import { katalogMarkala, markala } from './marka.mjs';

const BURASI = dirname(fileURLToPath(import.meta.url));
register('./ts-cozucu.mjs', import.meta.url);
const SUNUCU_KOK = resolve(BURASI, '../..');
const CIKTI = join(SUNUCU_KOK, 'src/content/sk');

// #407 · Prototip kökü. Ağaç kardeş klasörsüz bir yerde açılınca (ör. denetçinin
// scratchpad'deki ayrık ağacı) liste eskiden `~/Desktop/sk-prototype`a düşüyordu:
// 09-17'de donmuş, kilitli bir kopya — a8fca63 (H2O metni) orada yok → sahte
// «bayat düzeltme · fark 3». O aday çıktı. Sıra: `SK_PROTOTIP_KOK` → ağacın kardeşi →
// ANA deponun (git ortak dizini) kardeşi; hiçbiri yoksa ÖLÇÜLEMEDİ (rc 2).
function anaDepoKoku() {
  try {
    const ortak = execFileSync('git', ['-C', SUNUCU_KOK, 'rev-parse', '--path-format=absolute', '--git-common-dir'], {
      encoding: 'utf8',
      timeout: 5_000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return ortak ? dirname(ortak) : null;
  } catch {
    return null;
  }
}
const ANA_KOK = anaDepoKoku();
const ADAYLAR = [
  process.env.SK_PROTOTIP_KOK,
  resolve(SUNUCU_KOK, '../SatoshisKeyboardApp'),
  ANA_KOK && resolve(ANA_KOK, '../SatoshisKeyboardApp'),
  resolve(SUNUCU_KOK, '../CryptoHighwayApp'),
  ANA_KOK && resolve(ANA_KOK, '../CryptoHighwayApp'),
].filter(Boolean);
const KOK = ADAYLAR.find((k) => existsSync(join(k, 'src/content/info/index.ts')));
if (!KOK) {
  console.error('🔴 ÖLÇÜLEMEDİ: prototip içeriği bulunamadı:\n  ' + ADAYLAR.join('\n  '));
  process.exit(2);
}

// ── Canlı dil kuralları (kaynak: M0/build/parts/livedata.js · FRAG) ───────
const R = (re, to) => [new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'), to];
const KURALLAR = [
  R(/LIVE · SIMULATED/, 'LIVE DATA · VIRTUAL $'),
  R(/SIMULATED EVENT, SIMULATED RESULT/, 'PRACTICE EVENT · SETTLED IN-GAME'),
  R(/SIMULATED EVENTS/, 'PRACTICE EVENTS · VIRTUAL $'),
  R(/YOUR POSITIONS · SIMULATED MARKET/, 'YOUR POSITIONS · IN-GAME MARKET'),
  R(/SIMULATED MARKET/, 'IN-GAME MARKET'),
  R(/The simulated market →/, 'The in-game market →'),
  R(/One shared simulated market/, 'One shared in-game market'),
  R(/A demo match with a simulated result\./, 'A practice match, settled in-game.'),
  R(/A demo central bank meeting with a simulated result\./, 'A practice central bank call, settled in-game.'),
  R(/Demo rate decision: rates held\?/, 'Rate decision: rates held?'),
  R(/Try it with a demo friend/, 'Try it with an in-game friend'),
  R(/This demo wallet exists only in this browser\./, 'This wallet exists only in this browser.'),
  R(/Demo parameters\./, 'In-game parameters.'),
  R(/on the sim market/, 'on the in-game market'),
  R(/Sim KEYS/, 'Virtual KEYS'),
  R(/SIM RELIC COSMETIC/, 'VIRTUAL RELIC COSMETIC'),
  R(/sim relic cosmetic/, 'virtual relic cosmetic'),
  R(/\(sim\)/, '(in-game)'),
  R(/YOUR LINK · SIMULATED/, 'YOUR LINK · IN-GAME'),
  R(/\bsimulated candles, labeled SIM, if Binance doesn’t answer\./,
    'if Binance doesn’t answer, the chart shows OFFLINE; nothing is invented.'),
  R(/Nothing is simulated;/, 'Nothing is invented;'),
  R(/aren’t simulated\b/, 'aren’t included here'),
  R(/\bare simulated in your browser from the demo world seed/, 'are generated in-game from the world seed'),
  R(/\bSimulated prices, labeled SIM\./, 'In-game prices, labeled IN-GAME.'),
  R(/labeled simulations for/, 'labeled in-game prices for'),
  R(/run on a labeled simulation/, 'run on a labeled in-game price'),
  R(/or its simulation when the stream doesn’t answer/, 'or the in-game price when the stream doesn’t answer'),
  R(/A SIM tag means Binance gave no price, so a labeled simulation took over\./,
    'An IN-GAME tag means Binance gives no price for it, so an in-game price is used.'),
  R(/then the labeled simulation; after both streams fail it retries in 30 seconds/,
    'then OFFLINE; after both streams fail it retries in 10 seconds'),
  R(/are always simulated: the prototype makes no Jupiter calls/,
    'are always in-game prices: no Jupiter calls are made'),
  R(/\(SIM\)/, '(IN-GAME)'),
  R(/labeled SIM\b/, 'labeled IN-GAME'),
  R(/While SIM shows,/, 'While IN-GAME shows,'),
  R(/SIM history if Binance is unreachable\./, 'OFFLINE if Binance is unreachable; no history is invented.'),
  R(/LIVE and SIM prices/, 'LIVE and IN-GAME prices'),
  R(/DEMO DATA:/, 'IN-GAME DATA:'),
  // ⚠ İKİ SATIR SÜPÜRMEDEN SAĞ ÇIKTI ve ölçümle görüldü (2026-09-21):
  //   ikisi de OFFLINE kararının kendisini anlatıyor ("fiyat gelmezse
  //   uydurulmuş bir yürüyüşe geçilir"). 2.0'da uydurma yok: bağlantı yoksa
  //   OFFLINE yazar. Kural M0'ın aynı hükmünü izler; metin ona göre.
  R(/^SIM: with no price within 8 seconds, or 15 seconds of silence, a labeled random walk takes over from the last price \(±0\.03% every 250 ms\)\.$/,
    'OFFLINE: with no price within 8 seconds, or 15 seconds of silence, the badge shows OFFLINE. Nothing is invented; live data is retried every 10 seconds.'),
  //   ⚠ Desen HAM metne bakar ("a simulated walk"), süpürülmüş hâline değil:
  //     kurallar sırayla koşuyor ve `demo/simulated` kuralları AŞAĞIDA.
  //     İlk yazımda süpürülmüş hâle göre yazılmıştı ve hiç tutmadı.
  R(/switches to a simulated walk \(badge shows SIM\)\. Once both streams fail, live data is retried every 30 s\./,
    'switches to OFFLINE (nothing is invented). Once both streams fail, live data is retried every 10 s.'),
  R(/\bsim gold\b/, 'virtual gold'),
  R(/\bA sim price\b/, 'An in-game price'),
  R(/\bsim price\b/, 'in-game price'),
  R(/\bSim (H2O|PARAGON|PAL|KEYS|RELIC|gold)\b/, 'Virtual $1'),
  R(/\bSim\b/, 'Virtual'),
  // Mod adları: prototip Play/Craft, oyun Fun/Ranked (KARAR v19).
  // ⚠ Yalnız BÜYÜK HARFLE başlayan ad biçimleri; fiiller ("play a round") kalır.
  R(/\bPlay or Craft\b/, 'Fun or Ranked'),
  R(/\bPlay and Craft\b/, 'Fun and Ranked'),
  R(/\bPLAY\b/, 'FUN'),
  R(/\bCRAFT\b/, 'RANKED'),
  R(/\bPlay\b/, 'Fun'),
  R(/\bCraft\b/, 'Ranked'),
  R(/\bSimulated\b/, 'In-game'),
  R(/\bsimulated\b/, 'in-game'),
  R(/\bsimulations\b/, 'in-game prices'),
  R(/\bsimulation\b/, 'in-game price'),
  R(/\bA demo\b/, 'An in-game'),
  R(/\ba demo\b/, 'an in-game'),
  R(/\bDemo\b/, 'In-game'),
  R(/\bdemo\b/, 'in-game'),
  R(/\bsim market\b/, 'in-game market'),
  R(/\bsim copy\b/, 'virtual copy'),
  R(/\bsim KEYS\b/, 'virtual KEYS'),
  R(/\bsim key\b/, 'virtual key'),
  // Dilbilgisi (TR denetimi 2026-09-28): "a simulated" → "a in-game" oluyordu
  // (manip.copies · launch.status). Süpürmenin kendi ürettiği hatayı süpürme düzeltir.
  R(/\ba in-game\b/, 'an in-game'),
  // Eksi ASCII `-` (DERSLER KARAR 52 d · CLDR iki dilde): prototip U+2212
  // yazıyor; oyuncu metninde tek eksi biçimi olur. `urun` yine süpürülmez.
  R(/\u2212/, '-'),
  // \u00c7arpan glifi (DERSLER KARAR 62 b, c): say\u0131 + k\u00fc\u00e7\u00fck ASCII `x`, sonda,
  // bo\u015fluksuz; `\u00d7` ve \u00f6nde x/\u00d7 yaz\u0131lmaz ("\u00d73" \u2192 "3x", "UP x3" \u2192 "UP 3x",
  // "2.5\u00d7ATR" \u2192 "2.5x ATR"). Aritmetik "a \u00d7 b" (bo\u015fluklu) de\u011fi\u015fmez.
  R(/\bthe \u00d7 multiplier\b/, 'the multiplier'),
  R(/(\d+(?:\.\d+)?)\u00d7([A-Za-z])/, '$1x $2'),
  R(/(\d+(?:\.\d+)?)\u00d7/, '$1x'),
  R(/\u00d7(\d+(?:\.\d+)?)/, '$1x'),
  R(/(?<![A-Za-z0-9#_])x(\d+(?:\.\d+)?)(?![A-Za-z0-9_])/, '$1x'),
];

/**
 * DİL ANAHTARI (2026-09-28, plan §0.6 ⏸ M1-B4 · 1) — `index.json` › `tr`.
 * TR dosyalarının KENDİ `durum` alanından türer; elle yazılmaz. Onay bir
 * dosyada durur (`info-tr/<grup>.icerik.tr.json` › `durum: onayli`), anahtar
 * yalnız onu toplar: iOS aynası `onayli` grupları TR'de açar, bekleyen grup
 * EN kalır. Nöbet: `sk_tr_parite_guard` P5 · test `tr-dil-anahtari`.
 */
function trAnahtari() {
  const klasor = join(CIKTI, 'info-tr');
  const onayli = [];
  const bekleyen = [];
  if (existsSync(klasor)) {
    for (const f of readdirSync(klasor).filter((f) => f.endsWith('.icerik.tr.json')).sort()) {
      const d = JSON.parse(readFileSync(join(klasor, f), 'utf8'));
      (d.durum === 'onayli' ? onayli : bekleyen).push(d.grup);
    }
  }
  const durum = bekleyen.length === 0 && onayli.length ? 'onayli' : onayli.length === 0 ? 'pending' : 'kismi';
  return { durum, onayli, bekleyen };
}

/**
 * EL YAZISI GRUPLAR (2026-09-28, M1-E §4 · §9 D3) — prototipte karşılığı
 * OLMAYAN ⓘ sayfaları (ör. `ch.*`: CH ekranlarının kart nesri). Dosya aynı
 * klasörde durur (`info/<grup>.icerik.json`, `kaynak: "el — …"`) ki iOS aynası
 * onu da taşısın; ama çıkarıcı onu ÜRETMEZ ve SİLMEZ, yalnız DENETLER:
 *   · grup adı ve her kimlik prototipin gruplarıyla/kimlikleriyle çakışmaz,
 *   · her kimlik `<grup>.` önekini taşır,
 *   · çizilen alanlar dolu ve canlı dilden geçmiş (süpürme onları değiştirmez),
 *   · `urun`/`urunKarari` YOK — ürün satırı prototipin kararıdır, el yazısı taklit etmez.
 * Tutmayan her şey `--denetle`de fark sayılır; yazma kipinde katalog yazılmaz.
 */
function elYazisiGruplari(INFO, uretilenGruplar) {
  const klasor = join(CIKTI, 'info');
  const gruplar = [];
  const hatalar = [];
  let sayfa = 0;
  if (!existsSync(klasor)) return { gruplar, sayfa, hatalar };
  for (const f of readdirSync(klasor).filter((f) => f.endsWith('.icerik.json')).sort()) {
    const d = JSON.parse(readFileSync(join(klasor, f), 'utf8'));
    if (typeof d.kaynak !== 'string' || !d.kaynak.startsWith('el')) continue;
    const g = d.grup;
    gruplar.push(g);
    if (f !== `${g}.icerik.json`) hatalar.push(`${f}: dosya adı grupla tutmuyor (${g})`);
    if (uretilenGruplar.includes(g)) hatalar.push(`${f}: grup adı prototipin grubuyla çakışıyor (${g})`);
    if (d.dil !== 'en') hatalar.push(`${f}: dil \`${d.dil}\` (beklenen en)`);
    for (const [k, s] of Object.entries(d.sayfalar ?? {})) {
      sayfa++;
      if (!k.startsWith(`${g}.`)) hatalar.push(`${k}: \`${g}.\` öneki yok`);
      if (k in INFO) hatalar.push(`${k}: prototipte de var (el yazısı üretileni gölgeleyemez)`);
      if ('urun' in s || 'urunKarari' in s) hatalar.push(`${k}: el yazısı sayfada ürün satırı olmaz`);
      for (const a of ['baslik', 'nedir']) {
        if (typeof s[a] !== 'string' || !s[a].trim()) hatalar.push(`${k}.${a}: boş`);
      }
      for (const a of ['baslik', 'nedir', 'nasil', 'prototip', 'dengeler']) {
        const v = s[a];
        if (v == null) continue;
        for (const x of Array.isArray(v) ? v : [v]) {
          if (typeof x !== 'string' || !x.trim()) hatalar.push(`${k}.${a}: boş dize`);
          else if (supur(x) !== x) hatalar.push(`${k}.${a}: canlı dil süpürmesinden geçmemiş`);
          else if (markala(x, 'en', `${k}.${a}`) !== x) hatalar.push(`${k}.${a}: marka sözlüğünden geçmemiş`);
          else if (x.includes(KIVRIK_KESME)) hatalar.push(`${k}.${a}: kıvrık kesme ’ (KARAR 91: düz ')`);
        }
      }
    }
  }
  return { gruplar, sayfa, hatalar };
}

/** KARAR 91 (Blok 206): kesme işareti tek karakter, düz '. */
export const KIVRIK_KESME = '\u2019';
const kesmeDuz = (v) =>
  typeof v === 'string' ? v.split(KIVRIK_KESME).join("'")
  : Array.isArray(v) ? v.map(kesmeDuz)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, kesmeDuz(x)]))
  : v;
/** Kataloğun her sayfası, yerinde. Dönen: değişen sayfa sayısı. */
export function kesmeDuzle(katalog) {
  let n = 0;
  for (const kayitlar of Object.values(katalog)) {
    for (const [k, s] of Object.entries(kayitlar)) {
      const y = kesmeDuz(s);
      if (JSON.stringify(y) !== JSON.stringify(s)) { kayitlar[k] = y; n++; }
    }
  }
  return n;
}

export function supur(s) {
  let out = s;
  for (const [re, to] of KURALLAR) out = out.replace(re, to);
  return out;
}

/** Süpürme SONRASI hâlâ eski dili taşıyan satırlar (nöbetin ölçtüğü şey). */
export const ESKI_DIL = /\b(simulated|simulation|SIMULATED|SIM\b|demo|Demo|DEMO)\b/;

// Hangi sayfa hangi dosyadan geldi: prototipin kendi gruplaması korunur.
// ⚠ LİSTE ÖLÇÜLDÜ, TAHMİN EDİLMEDİ: ilk yazımda 21 ad vardı ve 191 sayfanın
//   70'i "genel"e düştü — yani üçte biri gruplanmamıştı. Anahtarların gerçek
//   önekleri sayıldı ve liste ona göre büyüdü. Yeni bir önek çıkarsa yine
//   "genel"e düşer ve sayısı raporda görünür; sessizce kaybolmaz.
const GRUPLAR = [
  'landing', 'strike', 'wallet', 'bar', 'arcade', 'terminal', 'forge', 'packs',
  'inventory', 'craft', 'boards', 'account', 'legend', 'community', 'social',
  'growth', 'manipulation', 'merge-fall', 'lfa', 'arena', 'agent',
  'council', 'events', 'gift', 'hall', 'invite', 'launch', 'manip', 'mf',
  'notify', 'perps', 'profile', 'quests', 'streak', 'token', 'transparency',
  'trial', 'vote', 'week',
];

async function main() {
  const denetle = process.argv.includes('--denetle');
  const mod = await import(pathToFileURL(join(KOK, 'src/content/info/index.ts')).href);
  const INFO = mod.INFO;
  const anahtarlar = Object.keys(INFO);
  if (anahtarlar.length < 150) {
    console.error(`🔴 ÖLÇÜLEMEDİ: yalnız ${anahtarlar.length} bilgi sayfası okundu`);
    process.exit(2);
  }

  // Grup ataması: anahtarın önekinden ve kaynak dosyadan.
  const grupOf = (k) => {
    const on = k.split('.')[0];
    return GRUPLAR.includes(on) ? on : 'genel';
  };

  const katalog = {};
  let urunSatiri = 0;
  let supurulen = 0;
  for (const k of anahtarlar) {
    const e = INFO[k];
    const grup = grupOf(k);
    katalog[grup] ??= {};
    const once = JSON.stringify([e.title, e.what, e.how, e.tradeoffs ?? [], e.connects.prototype]);
    const kayit = {
      baslik: supur(e.title),
      zincir: e.chain,
      nedir: supur(e.what),
      nasil: e.how.map(supur),
      prototip: supur(e.connects.prototype),
      // ⚠ SÜPÜRÜLMEDİ — ürün/zincir kararı (dosya başlığı).
      urun: e.connects.product,
      urunKarari: true,
      kararRef: e.decisionRef,
    };
    if (e.tradeoffs?.length) kayit.dengeler = e.tradeoffs.map(supur);
    const sonra = JSON.stringify([kayit.baslik, kayit.nedir, kayit.nasil, kayit.dengeler ?? [], kayit.prototip]);
    if (once !== sonra) supurulen++;
    urunSatiri++;
    katalog[grup][k] = kayit;
  }

  // Doğruluk düzeltmeleri süpürmeden SONRA: `once` süpürülmüş metne bakar.
  const { uygulanan, bayat } = duzeltmeleriUygula(katalog);
  for (const b of bayat) console.error(`  ✕ bayat düzeltme: ${b} (dogruluk.mjs \`once\` prototiple tutmuyor)`);
  // Kapsam kararı (2026-10-01): yalnız `urun` satırları, yalnız `once` tutarsa.
  const kapsam = kapsamUygula(katalog);
  for (const b of kapsam.bayat) console.error(`  ✕ bayat kapsam satırı: ${b} (kapsam.mjs \`once\` prototiple tutmuyor)`);
  // SOR-J (Blok 180): okunmayan kaynak `urun`da yalnız plan + rol adıyla; kapsamdan SONRA.
  const kaynak = kaynakUygula(katalog);
  for (const b of kaynak.bayat) console.error(`  ✕ bayat kaynak satırı: ${b} (urun-kaynak.mjs \`once\` tutmuyor)`);
  // Canlı dil (Blok 222, KARAR 52): `urun`da "simulated" yok; SOR-J'den SONRA.
  const canli = canliDilUygula(katalog);
  for (const b of canli.bayat) console.error(`  ✕ bayat canlı dil satırı: ${b} (urun-canli-dil.mjs \`once\` tutmuyor)`);

  // 2.0 EK SAYFALARI (M2 · S2-b, 2026-09-28): prototipte OLMAYAN, 2.0'ın kendi
  // kodu doğunca yazılan sayfalar. Her sayfa `tools/sk-icerik/ek/<id>.json`
  // (tek dosya = tek sayfa; M2 dilimleri S2-b/c/d birer dosya ekler, birleşimde
  // çakışmaz). Süpürülmez: canlı dilde ELLE yazılır, `kod` alanı dayandığı kodu
  // gösterir. Prototip sayfasının ÜSTÜNE yazamaz — o `dogruluk.mjs`in işi.
  const ekKlasor = join(BURASI, 'ek');
  const ekSayfalar = existsSync(ekKlasor) ? readdirSync(ekKlasor).filter((f) => f.endsWith('.json')).sort() : [];
  for (const dosya of ekSayfalar) {
    const ek = JSON.parse(readFileSync(join(ekKlasor, dosya), 'utf8'));
    if (`${ek.id}.json` !== dosya || !GRUPLAR.includes(ek.grup) || grupOf(ek.id) !== ek.grup) {
      console.error(`🔴 ÖLÇÜLEMEDİ: ek sayfa ${dosya} — id/grup tutmuyor`);
      process.exit(2);
    }
    if (INFO[ek.id]) {
      console.error(`🔴 ÖLÇÜLEMEDİ: ek sayfa ${ek.id} prototipte VAR — düzeltme dogruluk.mjs'te yazılır`);
      process.exit(2);
    }
    katalog[ek.grup] ??= {};
    katalog[ek.grup][ek.id] = ek.sayfa;
    urunSatiri++;
  }

  // KARAR 91 (Blok 206): kesme tek karakter — markadan ÖNCE (sözlük kalıpları düz ' bekler).
  const kesmeSayfa = kesmeDuzle(katalog);

  // Marka sözlüğü EN SON: süpürme, doğruluk düzeltmesi ve ek sayfalar bitmiş metne bakar.
  const markalanan = katalogMarkala(katalog, 'en');

  const el = elYazisiGruplari(INFO, Object.keys(katalog));
  for (const h of el.hatalar) console.error(`  ✕ el yazısı: ${h}`);

  const ozet = {
    uretim: 'tools/sk-icerik/cikar.mjs',
    kaynak: KOK.replace(homedir(), '~'),
    sayfa: anahtarlar.length + ekSayfalar.length,
    ekSayfa: ekSayfalar.length,
    grup: Object.keys(katalog).length,
    supurulenSayfa: supurulen,
    gruplanmamis: Object.keys(katalog.genel ?? {}).length,
    urunSatiri,
    // Kapsam kararının değiştirdiği ürün satırı (2026-10-01; `kapsam.mjs`).
    kapsamAlan: kapsam.uygulanan,
    // SOR-J kararının değiştirdiği ürün satırı (Blok 180; `urun-kaynak.mjs`).
    kaynakAlan: kaynak.uygulanan,
    // Canlı dil kararının değiştirdiği ürün satırı (Blok 222; `urun-canli-dil.mjs`).
    canliDilAlan: canli.uygulanan,
    duzeltilenAlan: uygulanan,
    // KARAR 91 (Blok 206): kıvrık kesmesi düzlenen sayfa.
    kesmeSayfa,
    // Marka sözlüğünün değiştirdiği alan (KARAR 22 + 24; `marka/sozluk.json`).
    markaAlan: markalanan,
    // Prototipte karşılığı olmayan, elle yazılmış gruplar (çıkarıcı üretmez, denetler).
    elYazisi: { grup: el.gruplar, sayfa: el.sayfa },
    dil: 'en',
    tr: trAnahtari(),
  };

  if (denetle) {
    // Nöbet kipi: diskteki katalog bugünkü çıkarımla aynı mı?
    let fark = bayat.length + el.hatalar.length + kapsam.bayat.length + kaynak.bayat.length + canli.bayat.length;
    for (const [grup, kayitlar] of Object.entries(katalog)) {
      const yol = join(CIKTI, 'info', `${grup}.icerik.json`);
      if (!existsSync(yol)) { console.error(`  ✕ eksik: info/${grup}.icerik.json`); fark++; continue; }
      const diskte = JSON.parse(readFileSync(yol, 'utf8'));
      if (JSON.stringify(diskte.sayfalar) !== JSON.stringify(kayitlar)) {
        console.error(`  ✕ bayat: info/${grup}.icerik.json`);
        fark++;
      }
    }
    // --denetle ayrıca diskteki index.json'u da karşılaştırır: elle yazılmış grup
    // eklendiğinde özet (`elYazisi`) yeniden üretilmeden kalırsa bayat sayılır.
    const indexYol = join(CIKTI, 'info', 'index.json');
    if (!existsSync(indexYol) || JSON.stringify(JSON.parse(readFileSync(indexYol, 'utf8'))) !== JSON.stringify(ozet)) {
      console.error('  ✕ bayat: info/index.json');
      fark++;
    }
    process.stdout.write(JSON.stringify({ ...ozet, bayatDuzeltme: bayat.length, bayatKapsam: kapsam.bayat.length, bayatKaynak: kaynak.bayat.length, bayatCanliDil: canli.bayat.length, elYazisiHata: el.hatalar.length, fark }));
    process.exit(fark === 0 ? 0 : 1);
  }

  if (bayat.length) {
    console.error(`🔴 ${bayat.length} bayat düzeltme — katalog YAZILMADI (dogruluk.mjs'i prototiple yeniden karşılaştır)`);
    process.exit(1);
  }
  if (kapsam.bayat.length) {
    console.error(`🔴 ${kapsam.bayat.length} bayat kapsam satırı — katalog YAZILMADI (kapsam.mjs'i prototiple yeniden karşılaştır)`);
    process.exit(1);
  }
  if (kaynak.bayat.length) {
    console.error(`🔴 ${kaynak.bayat.length} bayat kaynak satırı — katalog YAZILMADI (urun-kaynak.mjs'i yeniden karşılaştır)`);
    process.exit(1);
  }
  if (canli.bayat.length) {
    console.error(`🔴 ${canli.bayat.length} bayat canlı dil satırı — katalog YAZILMADI (urun-canli-dil.mjs'i yeniden karşılaştır)`);
    process.exit(1);
  }
  if (el.hatalar.length) {
    console.error(`🔴 ${el.hatalar.length} el yazısı sayfa hatası — katalog YAZILMADI`);
    process.exit(1);
  }

  mkdirSync(join(CIKTI, 'info'), { recursive: true });
  for (const [grup, kayitlar] of Object.entries(katalog)) {
    writeFileSync(
      join(CIKTI, 'info', `${grup}.icerik.json`),
      JSON.stringify({ grup, dil: 'en', sayfalar: kayitlar }, null, 1) + '\n',
    );
  }
  writeFileSync(join(CIKTI, 'info', 'index.json'), JSON.stringify(ozet, null, 1) + '\n');

  // #288: TR durumu yalnız `index.json` › `tr` (yukarıda `ozet.tr`); ayrı dosya yazılmaz.

  console.log(JSON.stringify(ozet, null, 1));
}

main().catch((e) => {
  console.error('🔴 ÖLÇÜLEMEDİ:', e.message);
  process.exit(2);
});
