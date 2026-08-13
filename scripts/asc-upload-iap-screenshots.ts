/**
 * IAP İNCELEME GÖRSELLERİNİ YÜKLE — dört ürünü MISSING_METADATA'dan çıkarır.
 *
 * ═══ ÖLÇÜLEN GERÇEK (2026-08-13, ASC API) ════════════════════════════════
 * Plan aylardır "ASC'de ürün YOK" diyordu. API'ye sorulunca teşhis çöktü:
 *
 *   starter099 · hpremium.s1 · founder   → READY_TO_SUBMIT  (VARLAR)
 *   gold_tier_1 · gold_tier2 · gold_tier3 → MISSING_METADATA
 *   pack.starter                          → MISSING_METADATA
 *
 * Ve dördünün de eksiği TEK ŞEY: **App Store inceleme görseli.**
 * Fiyat çizelgeleri VAR, yerelleştirmeler VAR. Yani mesele "ürün yaratmak"
 * değil, bir dosya yüklemekti.
 *
 * BUNUN AĞIRLIĞI: `pack.starter` ($4.99) bugün backend'de satılabilir TEK
 * pakettir ve Apple tarafında eksikti. Üç Gold basamağı da öyle. Yani
 * kataloğun nakit tarafı fiilen kapalıydı ve kimse fark etmemişti — çünkü
 * kalkan yalnız BACKEND'e bakıyor, ASC durumuna değil.
 *
 * ═══ APPLE'IN ÜÇ ADIMLI YÜKLEME PROTOKOLÜ ════════════════════════════════
 *   1. POST  /v1/inAppPurchaseAppStoreReviewScreenshots  (rezervasyon)
 *      → yanıtta `uploadOperations` gelir (URL + method + header'lar)
 *   2. PUT   her upload operation'a ham baytlar
 *   3. PATCH /v1/inAppPurchaseAppStoreReviewScreenshots/{id}
 *      → `{ uploaded: true, sourceFileChecksum: <md5> }`
 * Üçü tamamlanmadan dosya "yüklendi" sayılmaz; ikinci adımda durursa ASC'de
 * yarım bir kayıt kalır (script bunu tespit edip yeniden dener).
 *
 * KULLANIM:
 *   ASC_KEY_ID=... ASC_ISSUER_ID=... npx tsx scripts/asc-upload-iap-screenshots.ts
 *   ALLOW_WRITE=1 ASC_KEY_ID=... ASC_ISSUER_ID=... npx tsx scripts/asc-upload-iap-screenshots.ts
 *
 * Idempotent: ürünün zaten TAM bir görseli varsa atlanır.
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const BUNDLE_ID = 'com.pcs.cryptohighway';

/**
 * Hangi ürüne hangi kare. Kural: görsel ürünün SATIN ALINDIĞI ekranı
 * göstermeli — reviewer "bu ürün uygulamanın neresinde" sorusunu bir bakışta
 * cevaplayabilmeli.
 */
const MAP: Record<string, string> = {
  'com.cryptohighway.gold_tier_1': 'gold.png',
  'com.cryptohighway.gold_tier2': 'gold.png',
  'com.cryptohighway.gold_tier3': 'gold.png',
  'com.cryptohighway.pack.starter': 'packs.png',
  // Sezon 2 pass'i bu turda yaratıldı; kardeşi S1 ile aynı kare.
  'com.cryptohighway.pack.hpremium.s2': 'packs.png',
};

const SHOT_DIR = process.env.SHOT_DIR ?? '';

function token(): string {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    console.error('🔴 ASC_KEY_ID / ASC_ISSUER_ID gerekli (Team Key, App Manager).');
    process.exit(1);
  }
  const keyPath = path.resolve(
    process.cwd(),
    process.env.ASC_KEY_PATH ?? `secrets/AuthKey_${keyId}.p8`,
  );
  return jwt.sign(
    { iss: issuerId, aud: 'appstoreconnect-v1', exp: Math.floor(Date.now() / 1000) + 900 },
    fs.readFileSync(keyPath),
    { algorithm: 'ES256', keyid: keyId },
  );
}

async function call(t: string, method: string, url: string, body?: unknown) {
  const res = await fetch(API + url, {
    method,
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

async function main() {
  const write = process.env.ALLOW_WRITE === '1';
  const t = token();

  const apps = await call(t, 'GET', '/v1/apps?limit=200');
  const app = apps.json.data.find((a: any) => a.attributes.bundleId === BUNDLE_ID);
  const iaps = await call(t, 'GET', `/v1/apps/${app.id}/inAppPurchasesV2?limit=200`);
  console.log(`MOD: ${write ? 'YAZMA' : 'DRY RUN'}\n`);

  for (const [productId, file] of Object.entries(MAP)) {
    const iap = iaps.json.data.find((p: any) => p.attributes.productId === productId);
    if (!iap) {
      console.log(`⚠  ${productId} — ASC'de YOK`);
      continue;
    }
    const shotPath = path.resolve(SHOT_DIR, file);
    if (!fs.existsSync(shotPath)) {
      console.log(`🔴 ${productId} — görsel bulunamadı: ${shotPath}`);
      continue;
    }

    const cur = await call(t, 'GET', `/v2/inAppPurchases/${iap.id}/appStoreReviewScreenshot`);
    const already = cur.status === 200 && cur.json?.data?.attributes?.assetDeliveryState?.state === 'COMPLETE';
    console.log(`■ ${productId} — durum ${iap.attributes.state}${already ? ' | görsel ZATEN TAM' : ''}`);
    if (already) continue;

    const bytes = fs.readFileSync(shotPath);
    const md5 = crypto.createHash('md5').update(bytes).digest('hex');
    console.log(`   ${file} (${(bytes.length / 1024).toFixed(0)} KB, md5 ${md5.slice(0, 8)}…)`);
    if (!write) continue;

    // Yarım kalmış bir kayıt varsa önce sil — aksi hâlde Apple ikinci
    // rezervasyonu reddeder ve ürün sonsuza dek MISSING_METADATA kalır.
    if (cur.status === 200 && cur.json?.data?.id) {
      await call(t, 'DELETE', `/v1/inAppPurchaseAppStoreReviewScreenshots/${cur.json.data.id}`);
      console.log('   ↺ yarım kayıt silindi');
    }

    // 1) Rezervasyon
    const reserve = await call(t, 'POST', '/v1/inAppPurchaseAppStoreReviewScreenshots', {
      data: {
        type: 'inAppPurchaseAppStoreReviewScreenshots',
        attributes: { fileName: file, fileSize: bytes.length },
        relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: iap.id } } },
      },
    });
    if (reserve.status !== 201) {
      console.log(`   🔴 rezervasyon (${reserve.status}) ${JSON.stringify(reserve.json).slice(0, 250)}`);
      continue;
    }
    const shotId = reserve.json.data.id;
    const ops = reserve.json.data.attributes.uploadOperations ?? [];

    // 2) Baytlar
    let ok = true;
    for (const op of ops) {
      const headers: Record<string, string> = {};
      for (const h of op.requestHeaders ?? []) headers[h.name] = h.value;
      const chunk = bytes.subarray(op.offset, op.offset + op.length);
      const r = await fetch(op.url, { method: op.method, headers, body: chunk });
      if (!r.ok) {
        ok = false;
        console.log(`   🔴 parça yüklenemedi (${r.status})`);
        break;
      }
    }
    if (!ok) continue;

    // 3) Mühür
    const commit = await call(t, 'PATCH', `/v1/inAppPurchaseAppStoreReviewScreenshots/${shotId}`, {
      data: {
        type: 'inAppPurchaseAppStoreReviewScreenshots',
        id: shotId,
        attributes: { uploaded: true, sourceFileChecksum: md5 },
      },
    });
    console.log(`   ${commit.status === 200 ? '✅ YÜKLENDİ' : '🔴 mühür (' + commit.status + ')'}` +
      (commit.status !== 200 ? ' ' + JSON.stringify(commit.json).slice(0, 250) : ''));
  }

  if (!write) console.log('\nDRY RUN bitti. Yazmak için ALLOW_WRITE=1 ekle.');
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
