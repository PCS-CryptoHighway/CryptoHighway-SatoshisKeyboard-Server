/**
 * AÇIK GÖNDERİMİ TAMAMLA — sürümü ekle ve incelemeye gönder.
 *
 *   ön kontrol : npx tsx scripts/asc-gonderimi-tamamla.ts
 *   yürütme    : ALLOW_WRITE=1 npx tsx scripts/asc-gonderimi-tamamla.ts
 *
 * ─────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-29 — bir koşumun ortasında)
 *
 * `asc-urunleri-ilistir.ts` adım 1-2'yi geçti (eski gönderim iptal, yeni
 * gönderim yaratıldı) ve adım 3'te 14/14 kalemi ekleyemedi:
 *
 *   409 · "'inAppPurchaseV2' is not a relationship on the resource
 *          'reviewSubmissionItems'"
 *
 * ÖLÇÜLDÜ (geçersiz `include` ile yoklama, salt-okur):
 * `reviewSubmissionItems` YALNIZ şu ilişkileri tanıyor —
 *   appStoreVersion · appEvent · appCustomProductPageVersion ·
 *   appStoreVersionExperiment · appStoreVersionExperimentV2
 * **IAP ve abonelik ilişkisi YOK.** Yani §4q'nun *"13 ürünü gönderime
 * iliştir"* reçetesi bu uçtan YAPILAMAZ; ürünlerin kendi gönderim uçları
 * vardır (`inAppPurchaseSubmissions` / `subscriptionSubmissions`).
 *
 * 🔴 O YÜZDEN BU SCRIPT'İN İŞİ ÖNCE ONARIM: uygulama şu an incelemede DEĞİL.
 * Sürümü açık gönderime ekler ve gönderir — yani en azından iptal öncesi
 * duruma döndürür. Ürünler ayrı uçtan gönderilir (`asc-urun-gonder.ts`).
 *
 * ⚠ İki hatanın dersi kayda geçer: (1) ilişki adı TAHMİN EDİLDİ, ASC'ye
 * sorulmadı — oysa geçersiz bir `include` geçerli adları anında eliyor;
 * (2) `appStoreVersions` çoğul yazıldı, doğrusu `appStoreVersion` tekil.
 */
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const BUNDLE = 'com.pcs.cryptohighway';
const ALLOW = process.env.ALLOW_WRITE === '1';

function token(): string {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    console.error('🔴 ASC_KEY_ID / ASC_ISSUER_ID yok.');
    process.exit(2);
  }
  return jwt.sign(
    { iss: issuerId, exp: Math.floor(Date.now() / 1000) + 900, aud: 'appstoreconnect-v1' },
    fs.readFileSync(path.resolve(process.cwd(), `secrets/AuthKey_${keyId}.p8`), 'utf8'),
    { algorithm: 'ES256', header: { alg: 'ES256', kid: keyId, typ: 'JWT' } },
  );
}

const t = token();
async function istek(m: string, u: string, b?: unknown) {
  const r = await fetch(API + u, {
    method: m,
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: b ? JSON.stringify(b) : undefined,
  });
  const txt = await r.text();
  let j: Record<string, any> = {};
  try {
    j = txt ? JSON.parse(txt) : {};
  } catch {
    /* boş */
  }
  return { status: r.status, json: j, txt };
}
const get = (u: string) => istek('GET', u);
const hata = (r: { status: number; json: Record<string, any>; txt: string }) => {
  const e = r.json?.errors?.[0];
  return e ? `HTTP ${r.status} · ${e.title} — ${e.detail ?? ''}` : `HTTP ${r.status} · ${r.txt.slice(0, 200)}`;
};

async function main(): Promise<void> {
  console.log(`═══ GÖNDERİMİ TAMAMLA — ${ALLOW ? '🔴 GERÇEK KOŞUM' : 'ÖN KONTROL'}\n`);

  const apps = await get('/v1/apps?limit=20');
  const app = (apps.json.data ?? []).find(
    (a: Record<string, any>) => a.attributes?.bundleId === BUNDLE,
  );
  if (!app) {
    console.error('🔴 app bulunamadı');
    process.exit(2);
  }

  const vers = await get(`/v1/apps/${app.id}/appStoreVersions?limit=10`);
  const bekleyen = (vers.json.data ?? []).filter(
    (v: Record<string, any>) =>
      !['READY_FOR_SALE', 'REPLACED_BY_NEW_VERSION'].includes(v.attributes?.appStoreState),
  );
  if (bekleyen.length !== 1) {
    console.error(`🔴 tam bir bekleyen sürüm gerek; bulunan ${bekleyen.length}`);
    process.exit(2);
  }
  const surum = bekleyen[0];
  console.log(`SÜRÜM  ${surum.id}  ${surum.attributes.versionString}  ${surum.attributes.appStoreState}`);

  const subs = await get(`/v1/reviewSubmissions?filter[app]=${app.id}&limit=50`);
  const acik = (subs.json.data ?? []).filter(
    (s: Record<string, any>) => s.attributes?.state !== 'COMPLETE',
  );
  if (acik.length !== 1) {
    console.error(`🔴 tam bir açık gönderim gerek; bulunan ${acik.length}`);
    for (const s of acik) console.error(`   ${s.id} state=${s.attributes.state}`);
    process.exit(2);
  }
  const gonderim = acik[0];
  console.log(`GÖNDERİM ${gonderim.id}  state=${gonderim.attributes.state}`);

  const items = await get(`/v1/reviewSubmissions/${gonderim.id}/items?limit=200`);
  const kalemSayisi = (items.json.data ?? []).length;
  console.log(`KALEM   ${kalemSayisi}\n`);

  if (!ALLOW) {
    console.log('PLAN:');
    if (kalemSayisi === 0) {
      console.log(`1. POST  /v1/reviewSubmissionItems  { reviewSubmission, appStoreVersion: ${surum.id} }`);
    } else {
      console.log('1. (kalem zaten var — atlanır)');
    }
    console.log(`2. PATCH /v1/reviewSubmissions/${gonderim.id}  { submitted: true }`);
    console.log('\n⚪ ÖN KONTROL — hiçbir şey yazılmadı. Yürütmek için: ALLOW_WRITE=1');
    process.exit(0);
  }

  if (kalemSayisi === 0) {
    const r = await istek('POST', '/v1/reviewSubmissionItems', {
      data: {
        type: 'reviewSubmissionItems',
        relationships: {
          reviewSubmission: { data: { type: 'reviewSubmissions', id: gonderim.id } },
          // ⚠ TEKİL. `appStoreVersions` (çoğul) 409 verir — ilk koşumun hatası buydu.
          appStoreVersion: { data: { type: 'appStoreVersions', id: surum.id } },
        },
      },
    });
    if (r.status >= 300) {
      console.error(`🔴 sürüm eklenemedi: ${hata(r)}`);
      process.exit(2);
    }
    console.log('✓ sürüm gönderime eklendi');
  } else {
    console.log('· kalem zaten var, ekleme atlandı');
  }

  const g = await istek('PATCH', `/v1/reviewSubmissions/${gonderim.id}`, {
    data: { type: 'reviewSubmissions', id: gonderim.id, attributes: { submitted: true } },
  });
  if (g.status >= 300) {
    console.error(`🔴 gönderilemedi: ${hata(g)}`);
    console.error('   ⚠ UYGULAMA HÂLÂ İNCELEMEDE DEĞİL. ASC → Submit for Review.');
    process.exit(2);
  }
  console.log('✓ gönderildi\n');

  const son = await get(`/v1/reviewSubmissions/${gonderim.id}`);
  console.log(`DURUM   state=${son.json?.data?.attributes?.state}`);
  console.log('\n✅ doğrulama:  npm run kapi:kapsam');
}

main().catch(e => {
  console.error('🔴 BEKLENMEYEN:', e);
  process.exit(2);
});
