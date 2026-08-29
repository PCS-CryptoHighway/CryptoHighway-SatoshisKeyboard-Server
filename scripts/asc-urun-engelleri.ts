/**
 * §4q-v3 · "BU ÜRÜN İNCELENEMEZ" — ENGELİ ÜRÜN ÜRÜN ÖLÇ (SALT OKUR).
 *
 * `POST /v1/inAppPurchaseSubmissions` 13 üründe de şunu döndürdü:
 *     409 · This in-app purchase cannot be reviewed, please check
 *           associated errors.
 * Yani mekanizma DOĞRU (v2 bunu düzeltti) ama ürünlerin KENDİLERİ
 * gönderilebilir durumda değil. Apple hangi eksiği kastettiğini bu
 * mesajda söylemiyor — ilişkili kaynaklara bakmak gerekiyor.
 *
 * Bir IAP'nin incelemeye girebilmesi için Apple'ın istedikleri:
 *   · en az bir yerelleştirme (ad + açıklama)
 *   · fiyat çizelgesi (priceSchedule)
 *   · İNCELEME EKRAN GÖRÜNTÜSÜ (`inAppPurchaseAppStoreReviewScreenshot`)
 *
 * Bu betik üçünü de tek tek sorar ve EKSİĞİ ADIYLA basar. Hiçbir yazma yok.
 * ⚠ Sınır: bu nöbet ASC'nin BEYAN ettiğini okur, Apple'ın kabul edeceğini
 *   değil — eksik bulunmazsa "engel yok" DENMEZ, "ölçülen üç eksik yok" denir.
 */
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const BUNDLE = 'com.pcs.cryptohighway';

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

const T = token();
async function get(yol: string) {
  const r = await fetch(`${API}${yol}`, { headers: { Authorization: `Bearer ${T}` } });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const json = (await r.json().catch(() => ({}))) as Record<string, any>;
  return { status: r.status, json };
}
const sayi = (r: { status: number; json: Record<string, any> }) =>
  r.status === 200 ? ((r.json?.data ?? []) as unknown[]).length : -1;

(async () => {
  const appR = await get(`/v1/apps?filter[bundleId]=${BUNDLE}`);
  const app = appR.json?.data?.[0];
  if (!app) {
    console.error('🔴 Uygulama bulunamadı.');
    process.exit(2);
  }

  console.log('\n═══ §4q-v3 · ÜRÜN ENGELLERİ (SALT OKUR)\n');

  const iapR = await get(`/v1/apps/${app.id}/inAppPurchasesV2?limit=200`);
  const iaplar = (iapR.json?.data ?? []) as Array<{
    id: string;
    attributes: { productId: string; state: string; reviewNote?: string };
  }>;

  console.log('▸ IAP');
  const eksikler: string[] = [];
  for (const x of iaplar) {
    // 🔴 YOL /v2 — ve bu bir düzeltmenin kaydı, bir tercih değil.
    // İlk yazımda `/v1/inAppPurchases/...` kullandım; üçü de non-200 döndü
    // ve sayaç -1 olunca çıktı "9 üründe HER ŞEY eksik" gibi göründü.
    // O bir bulgu DEĞİL, ARACIN KENDİ DÜŞÜŞÜydü ([[feedback_vakum_basari]]).
    // Abonelik tarafı çalıştığı için ayrım görülebildi.
    const [yerel, fiyat, gorsel] = await Promise.all([
      get(`/v2/inAppPurchases/${x.id}/inAppPurchaseLocalizations?limit=10`),
      get(`/v2/inAppPurchases/${x.id}/iapPriceSchedule`),
      get(`/v2/inAppPurchases/${x.id}/appStoreReviewScreenshot`),
    ]);
    const gorselVar = gorsel.status === 200 && !!gorsel.json?.data;
    const fiyatVar = fiyat.status === 200 && !!fiyat.json?.data;
    const n = sayi(yerel);
    // ⚠ ÖLÇÜLEMEDİ ile YOK AYRI: non-200 bir eksiklik değil, bir körlüktür.
    const eksik: string[] = [];
    if (yerel.status !== 200) eksik.push(`YERELLEŞTİRME-ÖLÇÜLEMEDİ(${yerel.status})`);
    else if (n <= 0) eksik.push('YERELLEŞTİRME');
    if (fiyat.status !== 200) eksik.push(`FİYAT-ÖLÇÜLEMEDİ(${fiyat.status})`);
    else if (!fiyatVar) eksik.push('FİYAT');
    if (gorsel.status !== 200) eksik.push(`GÖRSEL-ÖLÇÜLEMEDİ(${gorsel.status})`);
    else if (!gorselVar) eksik.push('İNCELEME GÖRSELİ');
    console.log(
      `   ${x.attributes.state.padEnd(20)} ${x.attributes.productId.padEnd(42)}` +
        ` yerel=${n < 0 ? 'HTTP' + yerel.status : n}` +
        ` fiyat=${fiyat.status !== 200 ? 'HTTP' + fiyat.status : fiyatVar ? '✓' : '✕'}` +
        ` görsel=${gorsel.status !== 200 ? 'HTTP' + gorsel.status : gorselVar ? '✓' : '✕'}` +
        (eksik.length ? `   🔴 ${eksik.join(' · ')}` : '   ✅'),
    );
    if (eksik.length) eksikler.push(`${x.attributes.productId}: ${eksik.join(' · ')}`);
  }

  // ═══ TEK ÜRÜNÜN TAM KAYNAĞI — engel burada adlandırılmış olabilir ═════
  if (iaplar.length) {
    const tam = await get(`/v2/inAppPurchases/${iaplar[0].id}`);
    console.log(`\n═══ TAM KAYNAK  ${iaplar[0].attributes.productId}  HTTP ${tam.status}`);
    console.log(JSON.stringify(tam.json?.data ?? tam.json, null, 2).slice(0, 2500));

    // Ve availability/territory ayrı bir kaynak — ilk gönderimde sık engel.
    for (const alt of ['inAppPurchaseAvailability', 'promotedPurchase', 'images', 'content']) {
      const r = await get(`/v2/inAppPurchases/${iaplar[0].id}/${alt}`);
      console.log(`   ${alt.padEnd(30)} HTTP ${r.status}` +
        (r.status === 200 ? `  ${JSON.stringify(r.json?.data).slice(0, 200)}` : ''));
    }
  }

  console.log('\n▸ ABONELİK');
  const gruplar = await get(`/v1/apps/${app.id}/subscriptionGroups?limit=50`);
  for (const g of (gruplar.json?.data ?? []) as Array<{ id: string }>) {
    const subs = await get(`/v1/subscriptionGroups/${g.id}/subscriptions?limit=200`);
    for (const x of (subs.json?.data ?? []) as Array<{
      id: string;
      attributes: { productId: string; state: string };
    }>) {
      const [yerel, fiyat, gorsel] = await Promise.all([
        get(`/v1/subscriptions/${x.id}/subscriptionLocalizations?limit=10`),
        get(`/v1/subscriptions/${x.id}/prices?limit=5`),
        get(`/v1/subscriptions/${x.id}/appStoreReviewScreenshot`),
      ]);
      const gorselVar = gorsel.status === 200 && !!gorsel.json?.data;
      const nF = sayi(fiyat);
      const n = sayi(yerel);
      const eksik: string[] = [];
      if (n <= 0) eksik.push('YERELLEŞTİRME');
      if (nF <= 0) eksik.push('FİYAT');
      if (!gorselVar) eksik.push('İNCELEME GÖRSELİ');
      console.log(
        `   ${x.attributes.state.padEnd(20)} ${x.attributes.productId.padEnd(42)}` +
          ` yerel=${n} fiyat=${nF} görsel=${gorselVar ? '✓' : '✕'}` +
          (eksik.length ? `   🔴 ${eksik.join(' · ')}` : '   ✅'),
      );
      if (eksik.length) eksikler.push(`${x.attributes.productId}: ${eksik.join(' · ')}`);
    }
  }

  console.log('\n═══ ÖZET');
  if (eksikler.length === 0) {
    console.log('  ⚠ ÖLÇÜLEN ÜÇ EKSİK YOK — ama Apple yine de reddetti.');
    console.log('    ⇒ Engel bu üçünün DIŞINDA; "engel yok" DENMEZ.');
  } else {
    console.log(`  🔴 ${eksikler.length} üründe eksik var:`);
    eksikler.forEach(e => console.log('     · ' + e));
  }
  process.exit(eksikler.length ? 1 : 0);
})();
