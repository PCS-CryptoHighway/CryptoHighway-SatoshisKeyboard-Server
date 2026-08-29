/**
 * §4q-v2 · GÖNDERİMİ TAMAMLA — DOĞRU UÇLARLA (2026-08-29)
 *
 * ═══ NEDEN v2: v1'İN PREMİSİ APPLE TARAFINDAN DESTEKLENMİYORDU ══════════
 * `asc-urunleri-ilistir.ts` 13 ürünü `reviewSubmissionItems`a iliştirmeye
 * çalıştı ve 14 kalemin 14'ü `409 · unknown relationship` aldı. Sebep bir
 * yazım hatası değil, YANLIŞ MEKANİZMAYDI.
 *
 * ASC'ye tek tek soruldu (`npm run kapi:sozluk`, salt okur) ve sözlük
 * Apple'ın KENDİ cevaplarından çıkarıldı — tahmin edilmedi:
 *
 *   `reviewSubmissionItems` GEÇERLİ ilişkileri (200 dönenler):
 *     appStoreVersion · appCustomProductPageVersion · appEvent ·
 *     appStoreVersionExperiment · appStoreVersionExperimentV2
 *   REDDEDİLENLER (400): appStoreVersion**s** · inAppPurchaseV2 ·
 *     inAppPurchase · subscription · subscriptions
 *
 *   Ürünlerin KENDİ uçları VAR (403 "GET izinli değil, CREATE var"):
 *     POST /v1/inAppPurchaseSubmissions   ← IAP
 *     POST /v1/subscriptionSubmissions    ← abonelik
 *
 * ⇒ Ürünler gönderime İLİŞTİRİLMEZ; kendi uçlarından AYRI AYRI gönderilir.
 *
 * ═══ 🔴 VE v1'İN ÖN KONTROLÜ BU KUSURU YAKALAYAMAZDI ════════════════════
 * Ön kontrol POST'u hiç denemiyor, yalnız ön koşulları sayıyordu: 13/13
 * READY_TO_SUBMIT · tek gönderim · plan 14 kalem — hepsi doğruydu ve
 * hiçbiri düşen adımı ölçmüyordu. "Ön kontrol geçti" cümlesi tam da
 * BAŞARISIZ OLACAK adım için boştu ([[feedback_vakum_basari]]).
 * ⇒ Bu betiğin ön kontrolü ilişki adlarını ÖLÇÜLEN SÖZLÜĞE karşı doğrular
 *   ve sözlükte olmayan bir ad görürse YAZMADAN ÖNCE durur.
 *
 * ⚠ BU BETİK HİÇBİR GÖNDERİMİ İPTAL ETMEZ. Kuyruk bedeli bir kez ödendi;
 *   ikinci kez ödenmez. Mevcut `READY_FOR_REVIEW` gönderim kullanılır.
 */
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const BUNDLE = 'com.pcs.cryptohighway';
const ALLOW = process.env.ALLOW_WRITE === '1';
const GUNLUK = path.resolve(process.cwd(), 'scripts/.asc-tamamla-v2-son-kosum.json');

/** ÖLÇÜLEN SÖZLÜK — `npm run kapi:sozluk` çıktısı, tahmin değil. */
const KALEM_ILISKILERI = new Set([
  'appStoreVersion',
  'appCustomProductPageVersion',
  'appEvent',
  'appStoreVersionExperiment',
  'appStoreVersionExperimentV2',
]);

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
const adimlar: Array<Record<string, unknown>> = [];
const kaydet = (ad: string, veri: Record<string, unknown>) => {
  adimlar.push({ ad, ts: new Date().toISOString(), ...veri });
  fs.writeFileSync(GUNLUK, JSON.stringify({ adimlar }, null, 2));
};

async function istek(yontem: string, yol: string, govde?: unknown) {
  const r = await fetch(API + yol, {
    method: yontem,
    headers: { Authorization: `Bearer ${T}`, 'Content-Type': 'application/json' },
    body: govde ? JSON.stringify(govde) : undefined,
  });
  const metin = await r.text();
  let json: Record<string, any> = {};
  try {
    json = metin ? JSON.parse(metin) : {};
  } catch {
    json = { ham: metin.slice(0, 400) };
  }
  return { status: r.status, json };
}
const get = (yol: string) => istek('GET', yol);
const hata = (r: { status: number; json: Record<string, any> }) =>
  `HTTP ${r.status} · ${(r.json?.errors ?? [])[0]?.detail ?? JSON.stringify(r.json).slice(0, 200)}`;

(async () => {
  console.log('\n═══ §4q-v2 · GÖNDERİMİ TAMAMLA' + (ALLOW ? ' — 🔴 YAZMA AÇIK' : ' — ⚪ ÖN KONTROL'));

  const appR = await get(`/v1/apps?filter[bundleId]=${BUNDLE}`);
  const app = appR.json?.data?.[0];
  if (!app) {
    console.error('🔴 Uygulama bulunamadı: ' + hata(appR));
    process.exit(2);
  }
  console.log(`\nAPP        ${app.id}  ${BUNDLE}`);

  // ── Sürüm ────────────────────────────────────────────────────────────
  const verR = await get(`/v1/apps/${app.id}/appStoreVersions?limit=10`);
  const surumler = (verR.json?.data ?? []) as Array<{
    id: string;
    attributes: { versionString: string; appStoreState: string; platform: string };
  }>;
  const surum = surumler.find(v =>
    ['PREPARE_FOR_SUBMISSION', 'READY_FOR_REVIEW', 'WAITING_FOR_REVIEW', 'DEVELOPER_REJECTED'].includes(
      v.attributes.appStoreState,
    ),
  );
  if (!surum) {
    console.error('🔴 Gönderilebilir sürüm yok. Durumlar: ' + surumler.map(v => `${v.attributes.versionString}=${v.attributes.appStoreState}`).join(' · '));
    process.exit(2);
  }
  console.log(`VERSION    ${surum.id}  ${surum.attributes.versionString}  ${surum.attributes.appStoreState}`);

  // ── Ürünler ──────────────────────────────────────────────────────────
  const iapR = await get(`/v1/apps/${app.id}/inAppPurchasesV2?limit=200`);
  const subGrupR = await get(`/v1/apps/${app.id}/subscriptionGroups?limit=50`);
  const iaplar = (iapR.json?.data ?? []) as Array<{ id: string; attributes: { productId: string; state: string } }>;
  const abonelikler: Array<{ id: string; attributes: { productId: string; state: string } }> = [];
  for (const g of (subGrupR.json?.data ?? []) as Array<{ id: string }>) {
    const s = await get(`/v1/subscriptionGroups/${g.id}/subscriptions?limit=200`);
    abonelikler.push(...((s.json?.data ?? []) as typeof abonelikler));
  }

  const gonderilecekIap = iaplar.filter(x => x.attributes.state === 'READY_TO_SUBMIT');
  const gonderilecekSub = abonelikler.filter(x => x.attributes.state === 'READY_TO_SUBMIT');
  console.log(`\nÜRÜNLER    IAP ${iaplar.length} (gönderilecek ${gonderilecekIap.length}) · abonelik ${abonelikler.length} (gönderilecek ${gonderilecekSub.length})`);
  for (const x of [...iaplar, ...abonelikler]) {
    const isaret = x.attributes.state === 'READY_TO_SUBMIT' ? '→' : '·';
    console.log(`   ${isaret} ${x.attributes.state.padEnd(22)} ${x.attributes.productId}`);
  }

  // ── Aktif gönderim ───────────────────────────────────────────────────
  const subR = await get(`/v1/apps/${app.id}/reviewSubmissions?limit=50`);
  const acik = ((subR.json?.data ?? []) as Array<{ id: string; attributes: { state: string } }>).filter(
    s => !['COMPLETE', 'CANCELING'].includes(s.attributes.state),
  );
  console.log(`\nAÇIK GÖNDERİM: ${acik.length}`);
  acik.forEach(s => console.log(`   ${s.id}  state=${s.attributes.state}`));
  if (acik.length !== 1) {
    console.error(`🔴 Tam olarak 1 açık gönderim bekleniyordu, ${acik.length} var — elle bakılmalı.`);
    process.exit(2);
  }
  const gonderim = acik[0];
  if (gonderim.attributes.state !== 'READY_FOR_REVIEW') {
    console.error(`🔴 Gönderim düzenlenebilir değil (state=${gonderim.attributes.state}). Bu betik İPTAL ETMEZ.`);
    process.exit(2);
  }

  const mevcutKalemR = await get(`/v1/reviewSubmissions/${gonderim.id}/items?limit=50`);
  const mevcutKalem = (mevcutKalemR.json?.data ?? []).length as number;

  // ── ÖN KONTROLÜN KENDİSİ: ilişki adı ÖLÇÜLEN sözlükte mi ─────────────
  const ILISKI = 'appStoreVersion';
  if (!KALEM_ILISKILERI.has(ILISKI)) {
    console.error(`🔴 '${ILISKI}' ölçülen sözlükte YOK — v1'in düştüğü yer buydu, yazma yapılmıyor.`);
    process.exit(2);
  }

  console.log('\n─── PLAN ───');
  console.log(`1. POST /v1/reviewSubmissionItems  { reviewSubmission, ${ILISKI} }   (mevcut kalem: ${mevcutKalem})`);
  console.log(`2. POST /v1/inAppPurchaseSubmissions × ${gonderilecekIap.length}`);
  console.log(`3. POST /v1/subscriptionSubmissions  × ${gonderilecekSub.length}`);
  console.log(`4. PATCH /v1/reviewSubmissions/${gonderim.id}  { submitted: true }`);
  console.log('\n⚠ İPTAL YOK — kuyruk bedeli ikinci kez ödenmez.');

  if (!ALLOW) {
    console.log('\n⚪ ÖN KONTROL — hiçbir şey yazılmadı. Yürütmek için: ALLOW_WRITE=1');
    process.exit(0);
  }

  // ── YÜRÜTME ──────────────────────────────────────────────────────────
  console.log('\n🔴 YÜRÜTÜLÜYOR — her adım ' + path.basename(GUNLUK) + ' dosyasına yazılıyor.\n');
  const basarisiz: string[] = [];

  if (mevcutKalem === 0) {
    const r = await istek('POST', '/v1/reviewSubmissionItems', {
      data: {
        type: 'reviewSubmissionItems',
        relationships: {
          reviewSubmission: { data: { type: 'reviewSubmissions', id: gonderim.id } },
          [ILISKI]: { data: { type: 'appStoreVersions', id: surum.id } },
        },
      },
    });
    kaydet('surum-kalemi', { status: r.status, detay: r.status >= 300 ? hata(r) : 'ok' });
    if (r.status >= 300) {
      console.error(`🔴 ADIM 1 DÜŞTÜ: ${hata(r)}`);
      console.error('   ⚠ Uygulama incelemede DEĞİL. Devam edilmiyor.');
      process.exit(2);
    }
    console.log(`✓ 1. sürüm ${surum.attributes.versionString} gönderime eklendi`);
  } else {
    console.log(`✓ 1. sürüm kalemi ZATEN var (${mevcutKalem}) — tekrar eklenmiyor`);
  }

  for (const x of gonderilecekIap) {
    const r = await istek('POST', '/v1/inAppPurchaseSubmissions', {
      data: {
        type: 'inAppPurchaseSubmissions',
        relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: x.id } } },
      },
    });
    kaydet(`iap:${x.attributes.productId}`, { status: r.status, detay: r.status >= 300 ? hata(r) : 'ok' });
    if (r.status >= 300) {
      basarisiz.push(`${x.attributes.productId}: ${hata(r)}`);
      console.log(`   ✕ ${x.attributes.productId}`);
    } else {
      console.log(`   ✓ ${x.attributes.productId}`);
    }
  }

  for (const x of gonderilecekSub) {
    const r = await istek('POST', '/v1/subscriptionSubmissions', {
      data: {
        type: 'subscriptionSubmissions',
        relationships: { subscription: { data: { type: 'subscriptions', id: x.id } } },
      },
    });
    kaydet(`sub:${x.attributes.productId}`, { status: r.status, detay: r.status >= 300 ? hata(r) : 'ok' });
    if (r.status >= 300) {
      basarisiz.push(`${x.attributes.productId}: ${hata(r)}`);
      console.log(`   ✕ ${x.attributes.productId}`);
    } else {
      console.log(`   ✓ ${x.attributes.productId}`);
    }
  }

  if (basarisiz.length) {
    console.error(`\n🔴 ${basarisiz.length} ÜRÜN GÖNDERİLEMEDİ:`);
    basarisiz.forEach(b => console.error('   · ' + b));
    console.error('\n⚠ SÜRÜM YİNE DE GÖNDERİLİYOR — uygulamayı incelemenin DIŞINDA');
    console.error('   bırakmak, eksik ürünle göndermekten daha pahalıdır.');
  }

  const son = await istek('PATCH', `/v1/reviewSubmissions/${gonderim.id}`, {
    data: { type: 'reviewSubmissions', id: gonderim.id, attributes: { submitted: true } },
  });
  kaydet('gonder', { status: son.status, detay: son.status >= 300 ? hata(son) : 'ok' });
  if (son.status >= 300) {
    console.error(`\n🔴 ADIM 4 DÜŞTÜ: ${hata(son)}`);
    console.error('   ⚠ UYGULAMA İNCELEMEDE DEĞİL — ASC UI\'dan "Submit for Review".');
    process.exit(2);
  }
  console.log(`\n✅ 4. gönderim GÖNDERİLDİ (${gonderim.id})`);
  console.log('   Doğrulama: npm run kapi:kapsam  ·  npm run kapi:durum');
  process.exit(basarisiz.length ? 1 : 0);
})();
