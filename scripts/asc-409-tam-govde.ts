/**
 * §4q · 409'UN TAM GÖVDESİ — "associated errors" NEDİR?
 *
 * `POST /v1/inAppPurchaseSubmissions` 13 üründe de şunu döndürdü:
 *     409 · This in-app purchase cannot be reviewed, please check
 *           associated errors.
 * İlk turda yalnız `errors[0].detail` okundu. Apple bu gövdede `source`,
 * `code` ve bazen `meta` taşır — "associated errors" orada ADLANDIRILMIŞ
 * olabilir. Okumadan "yapılamaz" demek, ölçmeden hüküm vermektir.
 *
 * ⚠ Bu betik TEK ürün için TEK POST dener. O POST zaten 13 kez düştü;
 * yeniden düşmesi hiçbir şeyi değiştirmez, hiçbir şey yaratmaz. Amaç
 * yazmak değil, HATANIN TAMAMINI görmek.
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
    console.error('🔴 ASC_KEY_ID / ASC_ISSUER_ID yok.');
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
async function istek(yontem: string, yol: string, govde?: unknown) {
  const r = await fetch(API + yol, {
    method: yontem,
    headers: { Authorization: `Bearer ${T}`, 'Content-Type': 'application/json' },
    body: govde ? JSON.stringify(govde) : undefined,
  });
  const metin = await r.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let json: Record<string, any> = {};
  try {
    json = metin ? JSON.parse(metin) : {};
  } catch {
    json = { ham: metin.slice(0, 800) };
  }
  return { status: r.status, json };
}
const get = (yol: string) => istek('GET', yol);

(async () => {
  const appR = await get(`/v1/apps?filter[bundleId]=${BUNDLE}`);
  const appId = appR.json?.data?.[0]?.id as string;

  const iapR = await get(`/v1/apps/${appId}/inAppPurchasesV2?limit=1`);
  const iap = iapR.json?.data?.[0] as { id: string; attributes: { productId: string } };
  console.log(`\n═══ TEK POST DENEMESİ · ${iap.attributes.productId}\n`);

  const r = await istek('POST', '/v1/inAppPurchaseSubmissions', {
    data: {
      type: 'inAppPurchaseSubmissions',
      relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: iap.id } } },
    },
  });
  console.log(`HTTP ${r.status}`);
  console.log(JSON.stringify(r.json, null, 2).slice(0, 3000));

  // ═══ 🔴 İLİŞKİ ADI KEHANETİ — POST'un KENDİSİ oracle ═════════════════
  // Apple diyor ki: "ilk IAP bir sürümle AYNI ANDA gönderilmelidir." Demek
  // ki bir yol VAR. v1 denemem ürünün TİPİNİ (`inAppPurchaseV2`) kullandı
  // ve "ilişki değil" dedi. Ama denemediğim bir aday var: GÖNDERİM NESNESİ.
  //
  // Oracle: geçersiz ad → "'X' is not a relationship on the resource".
  //         geçerli ad  → BAŞKA bir hata (durum/ilişki hatası).
  // Başarısız POST hiçbir şey yaratmaz; bu yoklama zararsızdır.
  const subsR = await get(`/v1/apps/${appId}/reviewSubmissions?limit=50`);
  const acikSub = ((subsR.json?.data ?? []) as Array<{ id: string; attributes: { state: string } }>)
    .find(x => !['COMPLETE', 'CANCELING'].includes(x.attributes.state));
  if (acikSub) {
    console.log(`\n═══ reviewSubmissionItems İLİŞKİ ADI KEHANETİ  (gönderim ${acikSub.id} · ${acikSub.attributes.state})`);
    const adaylar: Array<[string, string]> = [
      ['inAppPurchaseSubmission', 'inAppPurchaseSubmissions'],
      ['subscriptionSubmission', 'subscriptionSubmissions'],
      ['inAppPurchaseV2', 'inAppPurchases'],
      ['inAppPurchase', 'inAppPurchases'],
      ['iap', 'inAppPurchases'],
    ];
    for (const [ad, tip] of adaylar) {
      const rr = await istek('POST', '/v1/reviewSubmissionItems', {
        data: {
          type: 'reviewSubmissionItems',
          relationships: {
            reviewSubmission: { data: { type: 'reviewSubmissions', id: acikSub.id } },
            [ad]: { data: { type: tip, id: iap.id } },
          },
        },
      });
      const e0 = (rr.json?.errors ?? [])[0] ?? {};
      const bilinmeyen = String(e0.detail ?? '').includes('is not a relationship');
      console.log(`   ${(bilinmeyen ? '✕ AD YOK' : '🔎 AD TANINDI').padEnd(14)} ${ad.padEnd(28)} HTTP ${rr.status}  ${e0.code ?? ''}`);
      if (!bilinmeyen) console.log(`        ${e0.title ?? ''} — ${e0.detail ?? ''}`);
    }
  }

  // Ve aynı soruyu ABONELİK için  // Ve aynı soruyu ABONELİK için — belki ikisi farklı sebeple düşüyordur.
  const gR = await get(`/v1/apps/${appId}/subscriptionGroups?limit=1`);
  const gId = gR.json?.data?.[0]?.id as string;
  if (gId) {
    const sR = await get(`/v1/subscriptionGroups/${gId}/subscriptions?limit=1`);
    const sub = sR.json?.data?.[0] as { id: string; attributes: { productId: string } };
    if (sub) {
      console.log(`\n═══ TEK POST DENEMESİ · ${sub.attributes.productId}\n`);
      const r2 = await istek('POST', '/v1/subscriptionSubmissions', {
        data: {
          type: 'subscriptionSubmissions',
          relationships: { subscription: { data: { type: 'subscriptions', id: sub.id } } },
        },
      });
      console.log(`HTTP ${r2.status}`);
      console.log(JSON.stringify(r2.json, null, 2).slice(0, 3000));
    }
  }
})();
