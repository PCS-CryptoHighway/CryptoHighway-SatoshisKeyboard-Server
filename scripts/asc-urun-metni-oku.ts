/**
 * CANLI ÜRÜN METNİ ↔ SUNUCUNUN VERDİĞİ — SALT OKUR (2026-09-17 · hüküm 21.276).
 *
 *   npm run kapi:urun-metni
 *   echo $?      # ⚠ PIPE YOK. `cmd | head` sonrası $? head'e aittir.
 *
 * ═══ NEDEN VAR — HİÇBİR KAPI CANLI METNİ OKUMUYORDU ══════════════════════
 * Bugün (2026-09-17) `docs/asc-product-metadata.md` 2026-08-12'de donmuş
 * hâlde bulundu: Ultimate için **10.000.000 Gold** vaat ediyordu, sunucu
 * 225.000 veriyor — **44×**. Belge ASC'ye ELLE kopyalandığı için bu bir
 * tuzaktı ve yalnız ŞANS eseri canlıya çıkmamıştı.
 *
 * O gün şu ölçüldü: mevcut ASC kapılarının HİÇBİRİ canlı metnin İÇERİĞİNİ
 * okumuyor.
 *   · `kapi:asc`            → ürün VAR mı, satılabilir mi (metin YOK)
 *   · `kapi:engel`          → yerelleştirme/fiyat/görsel VAR mı (metin YOK)
 *   · `kapi:abonelik-metni` → yalnız "P1X iddiası var mı" (sayı YOK)
 *   · `kapi:sapma`          → uygulama sayfası (name/subtitle/keywords), IAP değil
 * Yani mağaza yanlış bir sayı söylese kimse görmezdi. Bu dosya o gözdür.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 *   · Çıkış 0 — ölçüldü ve canlı metindeki her Gold sayısı KATALOGDA gerçekten
 *               verilen bir değer: kendi ürününün değeriyse UYUMLU, başka bir
 *               ürünün değeriyse ATIF (kur karşılaştırması — vaat değil), metin
 *               sayı söylemiyorsa SAYISIZ.
 *   · Çıkış 1 — SAPMA: fark ürün/yerel/metin ile birlikte basılır.
 *   · Çıkış 2 — ÖLÇÜLEMEDİ. **ASLA "sapma yok" DENMEZ.** Ağ bağımlı bir
 *               nöbette "temiz" ile "API cevap vermedi" aynı şekle sahiptir
 *               (exit 0 · boş liste); burada o iki şekil AYRIŞTIRILMIŞTIR.
 *
 * ═══ KAPSAM — ve neden dar ══════════════════════════════════════════════
 * Yalnız **≥1000 olan sayılar** Gold vaadi sayılır. Küçük sayılar scroll ve
 * eşya adedidir (20 Boost Scroll gibi) ve bu kapının otoritesi değildir;
 * onları da çivilemek OLMAYAN bir sapma uydurma riski taşır. Kapsam burada
 * YAZILIDIR ki "temiz" cümlesi neyin temiz olduğunu söylesin.
 *
 * Gerçeğin kaynağı TEK: abonelikler `TIER_GRANTS`, Gold paketleri
 * `src/seed/topup.seed.json` (+ `storeproduct.seed.json` köprüsü).
 * HİÇBİR ŞEY YAZMAZ — `ALLOW_WRITE` diye bir dalı yoktur.
 */

import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { TIER_GRANTS } from '../src/features/subscription/grant/tier-grant.config';

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = '6758083635';

function token(): string {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    console.error('🔴 ASC_KEY_ID / ASC_ISSUER_ID yok — secrets/asc-auth.env source edilmedi.');
    process.exit(2);
  }
  const keyPath = path.resolve(process.cwd(), `secrets/AuthKey_${keyId}.p8`);
  if (!fs.existsSync(keyPath)) {
    console.error(`🔴 Anahtar dosyası yok: ${keyPath}`);
    process.exit(2);
  }
  return jwt.sign(
    { iss: issuerId, exp: Math.floor(Date.now() / 1000) + 900, aud: 'appstoreconnect-v1' },
    fs.readFileSync(keyPath, 'utf8'),
    { algorithm: 'ES256', header: { alg: 'ES256', kid: keyId, typ: 'JWT' } },
  );
}

/**
 * 🔴 TEMBEL TOKEN — ve bu bir DÜZELTMENİN KAYDI (2026-09-17).
 *
 * İlk yazımda modülün TEPESİNDE `const T = token();` vardı. Dosya kendini
 * "saf çekirdek" diye tanıtıyordu ama o satır yüzünden modülü IMPORT etmek
 * bile ASC anahtarı istiyordu: nöbet (`tests/store/urun-metni-hukmu.test.ts`)
 * ilk koşumda `process.exit(2)` ile düştü — testin bulduğu şey bir ürün
 * kusuru değil, ARACIN KENDİ ÇELİŞKİSİYDİ.
 *
 * Kural: saf çekirdek ağın ARKASINDA kalmaz. Kimlik yalnız gerçekten ağa
 * çıkılırken kurulur; çekirdek sırsız ortamda sınanabilir.
 */
let _token: string | null = null;
function T(): string {
  if (_token === null) _token = token();
  return _token;
}

async function get(yol: string): Promise<{ status: number; json: Record<string, any> }> {
  const r = await fetch(`${API}${yol}`, { headers: { Authorization: `Bearer ${T()}` } });
  const json = (await r.json().catch(() => ({}))) as Record<string, any>;
  return { status: r.status, json };
}

/* ═══ SAF ÇEKİRDEK — ağsız, dosyasız; nöbet bunları sınar ═══════════════ */

/** Metindeki TÜM tam sayılar; binlik ayracı hem ',' hem '.' kabul edilir. */
export function metindekiSayilar(s: string): number[] {
  const ham = s.match(/\d[\d.,]*/g) ?? [];
  return ham
    .map(x => Number(x.replace(/[.,]/g, '')))
    .filter(n => Number.isFinite(n));
}

/** GOLD VAADİ SAYILAN EŞİK — altındakiler scroll/eşya adedidir (kapsam dışı). */
export const GOLD_ESIGI = 1000;

/**
 * Bir metnin verdiği hüküm: sayısız · uyumlu · ATIF · sapma.
 *
 * 🔴 ATIF DURUMU İLK KOŞUMDA ÖLÇÜLDÜ (2026-09-17). İlk yasa şuydu: "metindeki
 * her >=1000 sayı, BU ürünün sunucu değerine eşit olmalı." Kapı ilk koşumda
 * `gold_tier2`yi iki yerelde birden kırmızı yaktı:
 *     "7,500 Gold - 1.5x the rate of 1,000."
 * Metin DOĞRUYDU: 7.500 bu paketin gerçek değeri, 1.000 ise BAŞKA bir paketin
 * (`gold_tier_1`) gerçek değerine yapılmış bir ATIF - kur karşılaştırması.
 * Doğru bir cümleyi kırmızı yakan kapı, görmezden gelinen kapıdır.
 *
 * Yasa daraltılmadı, DOĞRULANDI: mağaza metnindeki her Gold sayısı, KATALOGDA
 * gerçekten verilen bir değer olmak zorunda. Kendi ürününün değeriyse UYUMLU,
 * başka bir ürünün değeriyse ATIF (görünür ama düşmez), hiçbirine denk
 * gelmiyorsa SAPMA - ve 10.000.000 gibi uydurma bir sayı hâlâ SAPMA'dır.
 */
export function hukum(
  metin: string,
  kendi: number[],
  katalog: number[],
): { tur: 'SAYISIZ' | 'UYUMLU' | 'ATIF' | 'SAPMA'; sapanlar: number[]; atiflar: number[] } {
  const buyukler = metindekiSayilar(metin).filter(n => n >= GOLD_ESIGI);
  if (buyukler.length === 0) return { tur: 'SAYISIZ', sapanlar: [], atiflar: [] };
  const sapanlar = buyukler.filter(n => !katalog.includes(n));
  if (sapanlar.length) return { tur: 'SAPMA', sapanlar, atiflar: [] };
  const atiflar = buyukler.filter(n => !kendi.includes(n));
  return { tur: atiflar.length ? 'ATIF' : 'UYUMLU', sapanlar: [], atiflar };
}

/**
 * AYNI (ürün, yerel) ÇİFTİ İKİ KEZ SAYILMAZ — ve bu bir ÖLÇÜMÜN kaydıdır
 * (2026-09-17). Abonelik TR metinleri yazıldıktan sonra kapı "18 yerel ölçüldü"
 * dedi; oysa TEKİL çift sayısı 14'tü ve tekrar edenler tam olarak dört
 * aboneliğin `en-US` satırlarıydı. Sebep numaralandırmadadır (aynı abonelik
 * grup gezintisinde iki kez ziyaret ediliyor) ve o sebep AYRICA ölçülecektir;
 * ama sayının doğruluğu sebebi beklememeli: bir yerel bir OLGUDUR, kaç kez
 * ziyaret edildiği o olguyu çoğaltmaz.
 *
 * ⚠ Sıra korunur: ilk görülen satır kalır — çünkü çıktı bir rapordur ve
 *   raporun sırası okunabilirliğin parçasıdır.
 */
export function tekille<T extends { pid: string; locale: string }>(satirlar: T[]): T[] {
  const gorulen = new Set<string>();
  const cikti: T[] = [];
  for (const s of satirlar) {
    const anahtar = `${s.pid}\u0000${s.locale}`;
    if (gorulen.has(anahtar)) continue;
    gorulen.add(anahtar);
    cikti.push(s);
  }
  return cikti;
}

/* ═══ GERÇEĞİN KAYNAĞI ══════════════════════════════════════════════════ */

function sunucununVerdigi(): Map<string, number[]> {
  const m = new Map<string, number[]>();

  // Abonelikler — TIER_GRANTS (ilk ay + aylık).
  const kademeler: Array<[string, 1 | 2 | 3 | 4]> = [
    ['com.cryptohighway.sub.basic', 1],
    ['com.cryptohighway.sub.premium', 2],
    ['com.cryptohighway.sub.pro', 3],
    ['com.cryptohighway.sub.ultimate', 4],
  ];
  for (const [pid, seviye] of kademeler) {
    m.set(pid, [TIER_GRANTS[seviye].firstGrant.gold, TIER_GRANTS[seviye].monthly.gold]);
  }

  // Gold paketleri — topup.seed.json, storeproduct.seed.json köprüsüyle.
  const kok = path.resolve(__dirname, '..');
  const urunler = JSON.parse(
    fs.readFileSync(path.join(kok, 'src/seed/storeproduct.seed.json'), 'utf8'),
  ) as Array<{ id: string; appleProductId: string }>;
  const topuplar = JSON.parse(
    fs.readFileSync(path.join(kok, 'src/seed/topup.seed.json'), 'utf8'),
  ) as Array<{ storeProductId: string; amount: number; currency: string }>;
  for (const t of topuplar) {
    if (t.currency !== 'GOLD') continue;
    const u = urunler.find(x => x.id === t.storeProductId);
    if (u) m.set(u.appleProductId, [t.amount]);
  }
  return m;
}

/* ═══ KABUK ═════════════════════════════════════════════════════════════ */

type Satir = {
  pid: string;
  locale: string;
  metin: string;
  tur: 'SAYISIZ' | 'UYUMLU' | 'ATIF' | 'SAPMA';
  sapanlar: number[];
  atiflar: number[];
  izinli: number[];
};

async function main(): Promise<void> {
  const GERCEK = sunucununVerdigi();
  // Katalogda GERÇEKTEN verilen tüm Gold değerleri — atıf/sapma ayrımı buradan.
  const KATALOG = [...new Set([...GERCEK.values()].flat())];
  const satirlar: Satir[] = [];
  const olculemeyen: string[] = [];

  console.log('\n═══ CANLI ÜRÜN METNİ ↔ SUNUCUNUN VERDİĞİ (salt okur)\n');
  console.log(`   kapsam: yalnız ≥${GOLD_ESIGI} sayılar Gold vaadi sayılır`);
  console.log('   gerçek: TIER_GRANTS + topup.seed.json\n');

  // ── IAP (Gold paketleri, pack'ler) ────────────────────────────────────
  const iapR = await get(`/v1/apps/${APP_ID}/inAppPurchasesV2?limit=200`);
  if (iapR.status !== 200) olculemeyen.push(`IAP listesi HTTP ${iapR.status}`);
  const iaplar = (iapR.json?.data ?? []) as Array<{ id: string; attributes: { productId: string } }>;
  if (iapR.status === 200 && iaplar.length === 0) olculemeyen.push('IAP listesi BOŞ (arıza)');

  for (const x of iaplar) {
    const pid = x.attributes?.productId;
    const izinli = GERCEK.get(pid);
    const locs = await get(`/v2/inAppPurchases/${x.id}/inAppPurchaseLocalizations?limit=10`);
    if (locs.status !== 200) {
      olculemeyen.push(`${pid} yerelleştirme HTTP ${locs.status}`);
      continue;
    }
    const liste = (locs.json?.data ?? []) as Array<{ attributes: any }>;
    if (liste.length === 0) olculemeyen.push(`${pid} yerelleştirme BOŞ`);
    for (const l of liste) {
      const a = l.attributes ?? {};
      const metin = `${a.name ?? ''} · ${a.description ?? ''}`;
      if (!izinli) {
        // Sunucuda Gold karşılığı olmayan ürün (pack vb.) — sayı iddiası
        // BURADAN denetlenemez; sessizce "temiz" demek yerine ADIYLA söylenir.
        const buyukler = metindekiSayilar(metin).filter(n => n >= GOLD_ESIGI);
        if (buyukler.length) olculemeyen.push(`${pid} sunucuda Gold karşılığı YOK ama metin ${buyukler.join('/')} diyor`);
        continue;
      }
      const h = hukum(metin, izinli, KATALOG);
      satirlar.push({ pid, locale: a.locale ?? '?', metin, izinli, ...h });
    }
  }

  // ── Abonelikler ───────────────────────────────────────────────────────
  const gruplar = await get(`/v1/apps/${APP_ID}/subscriptionGroups?limit=10`);
  if (gruplar.status !== 200) olculemeyen.push(`abonelik grupları HTTP ${gruplar.status}`);
  for (const g of (gruplar.json?.data ?? []) as Array<{ id: string }>) {
    const subs = await get(
      `/v1/subscriptionGroups/${g.id}/subscriptions?limit=50&fields[subscriptions]=productId,name`,
    );
    if (subs.status !== 200) {
      olculemeyen.push(`abonelikler HTTP ${subs.status}`);
      continue;
    }
    for (const s of (subs.json?.data ?? []) as Array<{ id: string; attributes: any }>) {
      const pid = s.attributes?.productId;
      const izinli = GERCEK.get(pid);
      if (!izinli) continue;
      const locs = await get(`/v1/subscriptions/${s.id}/subscriptionLocalizations?limit=10`);
      if (locs.status !== 200) {
        olculemeyen.push(`${pid} yerelleştirme HTTP ${locs.status}`);
        continue;
      }
      const liste = (locs.json?.data ?? []) as Array<{ attributes: any }>;
      if (liste.length === 0) olculemeyen.push(`${pid} yerelleştirme BOŞ`);
      for (const l of liste) {
        const a = l.attributes ?? {};
        const metin = `${a.name ?? ''} · ${a.description ?? ''}`;
        satirlar.push({ pid, locale: a.locale ?? '?', metin, izinli, ...hukum(metin, izinli, KATALOG) });
      }
    }
  }

  // ── Hüküm ─────────────────────────────────────────────────────────────
  // Sayım bir OLGUDUR, sayaç değil: aynı (ürün, yerel) çifti iki kez sayılmaz.
  const benzersiz = tekille(satirlar);
  const tekrar = satirlar.length - benzersiz.length;
  if (tekrar > 0) {
    console.log(`   ⓘ ${tekrar} satır TEKRARDI (aynı ürün+yerel iki kez ziyaret edildi) — sayımdan düşüldü.\n`);
  }
  for (const r of benzersiz) {
    const isaret =
      r.tur === 'SAPMA' ? '🔴' : r.tur === 'UYUMLU' ? '✅' : r.tur === 'ATIF' ? '↗️' : 'ⓘ ';
    console.log(`  ${isaret} ${r.pid} [${r.locale}] — ${r.tur}`);
    console.log(`       metin  : ${r.metin.slice(0, 120)}`);
    if (r.tur === 'ATIF') {
      console.log(`       atıf   : ${r.atiflar.join(', ')} (başka ürünün GERÇEK değeri — vaat değil)`);
    }
    if (r.tur === 'SAPMA') {
      console.log(`       sapan  : ${r.sapanlar.join(', ')}`);
      console.log(`       sunucu : ${[...new Set(r.izinli)].join(', ')}`);
    }
  }

  const sapma = benzersiz.filter(r => r.tur === 'SAPMA');
  const sayisiz = benzersiz.filter(r => r.tur === 'SAYISIZ').length;
  console.log(
    `\n═══ ÖZET — ölçülen yerel: ${benzersiz.length} · uyumlu: ` +
      `${benzersiz.filter(r => r.tur === 'UYUMLU').length} · atıf: ${benzersiz.filter(r => r.tur === 'ATIF').length}` +
      ` · sayısız: ${sayisiz} · sapma: ${sapma.length}`,
  );

  if (olculemeyen.length) {
    console.error('\n🔴 ÖLÇÜLEMEDİ — "sapma yok" DENMEZ:');
    for (const o of olculemeyen) console.error('   ·', o);
    process.exit(2);
  }
  if (benzersiz.length === 0) {
    console.error('\n🔴 HİÇBİR YEREL OKUNMADI — bu bir bulgu değil ARIZA.');
    process.exit(2);
  }
  if (sapma.length) {
    console.error(`\n🔴 SAPMA: ${sapma.length} yerelde mağaza sunucunun vermediği bir sayı söylüyor.`);
    process.exit(1);
  }
  console.log(
    '\n✅ SAPMA YOK — canlı metindeki her Gold sayısı katalogda GERÇEKTEN verilen bir değer.\n',
  );
}

/**
 * 🔴 GİRİŞ KAPISI — ve bu da bir DÜZELTMENİN KAYDI (2026-09-17).
 *
 * Tembel token yetmedi: modülün SONUNDA `main()` çağrılıyordu, yani dosyayı
 * IMPORT etmek kabuğu KOŞTURUYORDU. Nöbet ikinci kez düştü ve yine ürünü
 * değil ARACIN KENDİ ÇELİŞKİSİNİ gösterdi.
 *
 * Kural: bir aracın çekirdeği import edilebilir, kabuğu yalnız DOĞRUDAN
 * koşulunca çalışır.
 */
if (require.main === module) {
  main().catch(e => {
    console.error('🔴 DÜŞTÜ:', e instanceof Error ? e.message : e);
    process.exit(2);
  });
}
