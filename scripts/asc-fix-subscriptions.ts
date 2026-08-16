/**
 * ABONELİKLERİ MISSING_METADATA'DAN ÇIKAR — ön kontrol + tek komut.
 *
 *   ön kontrol (HİÇBİR ŞEY YAZMAZ):
 *     npx tsx scripts/asc-fix-subscriptions.ts
 *   gerçek koşum:
 *     ALLOW_WRITE=1 npx tsx scripts/asc-fix-subscriptions.ts
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-16 ölçümü)
 *
 * ASC'ye soruldu: 8 IAP'ın 8'i READY_TO_SUBMIT ✓ — ama **dört aboneliğin
 * dördü de MISSING_METADATA**. Yani kataloğun TEKRARLAYAN gelir hattı Apple
 * tarafında satılamaz durumda. Plan bu hattı "canlı, 12 abone" diye
 * taşıyordu; o 12 kayıt GRANT'tır (uygulamanın kendi copy'si de söylüyor:
 * "Lifetime gift from launch — no Apple subscription is active").
 *
 * EKSİK OLAN ÖLÇÜLDÜ, TAHMİN EDİLMEDİ — iki şey:
 *   1. her aboneliğin `appStoreReviewScreenshot`i YOK
 *   2. `subscriptionGroupLocalizations` → 0 kayıt (grup adı hiç yok)
 * Fiyat çizelgeleri VAR (3 kayıt), yerelleştirme VAR (en-US, açıklamalı).
 * Yani mesele yine "ürün yaratmak" değil, iki eksiği kapatmak.
 *
 * ⚠ Bu script SÜRÜME DOKUNMAZ. Abonelik metadatası sürüm durumundan
 * bağımsızdır; incelemedeki 1.2 etkilenmez.
 *
 * MEKANİK (Apple'ın üç adımı — asc-upload-iap-screenshots.ts ile aynı):
 *   1. POST  /v1/subscriptionAppStoreReviewScreenshots   (rezervasyon)
 *   2. PUT   her uploadOperation'a ham bayt
 *   3. PATCH uploaded:true + sourceFileChecksum (md5)
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = '6758083635';
const SHOT =
  process.env.SUB_SHOT ??
  '/Users/ustareader/Documents/CryptoHighwayIOS/AppStoreSubmission/iap-review/subscriptions.png';
/** Grup adı ÜRÜN ADIDIR → [K], iki dilde de aynı. */
const GRUP_ADI = 'CryptoHighway Premium';
const GRUP_DILLERI = ['en-US', 'tr'];

function token(): string {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    console.error('🔴 ASC_KEY_ID / ASC_ISSUER_ID yok — auth env dosyasını source et.');
    process.exit(1);
  }
  const keyPath = path.resolve(
    process.cwd(),
    process.env.ASC_KEY_PATH ?? `secrets/AuthKey_${keyId}.p8`,
  );
  if (!fs.existsSync(keyPath)) {
    console.error(`🔴 Anahtar dosyası yok: ${keyPath}`);
    process.exit(1);
  }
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

async function main(): Promise<void> {
  const write = process.env.ALLOW_WRITE === '1';
  console.log(
    write
      ? '== GERÇEK KOŞUM (ALLOW_WRITE=1) =='
      : '== ÖN KONTROL — hiçbir şey yazılmaz (yazmak için ALLOW_WRITE=1) ==',
  );
  if (!fs.existsSync(SHOT)) { console.error(`🔴 İnceleme görseli yok: ${SHOT}`); process.exit(1); }
  const bytes = fs.readFileSync(SHOT);
  const md5 = crypto.createHash('md5').update(bytes).digest('hex');
  const dosyaAdi = path.basename(SHOT);
  console.log(`   görsel: ${dosyaAdi} (${(bytes.length / 1024).toFixed(0)} KB, md5 ${md5.slice(0, 8)}…)\n`);

  const t = token();

  const g = await call(t, 'GET', `/v1/apps/${APP_ID}/subscriptionGroups?limit=5`);
  const grup = (g.json?.data ?? [])[0];
  if (!grup) { console.error('🔴 Abonelik grubu yok.'); process.exitCode = 1; return; }
  console.log(`   grup: "${grup.attributes.referenceName}"`);

  const gl = await call(t, 'GET', `/v1/subscriptionGroups/${grup.id}/subscriptionGroupLocalizations`);
  const varOlan = new Set((gl.json?.data ?? []).map((x: any) => x.attributes.locale));
  const eksikDil = GRUP_DILLERI.filter(l => !varOlan.has(l));
  console.log(`   grup yerelleştirmesi: ${varOlan.size} var · ${eksikDil.length ? '🔴 eksik ' + eksikDil.join(', ') : '· tam'}`);

  const s = await call(t, 'GET', `/v1/subscriptionGroups/${grup.id}/subscriptions?limit=20`);
  const abonelikler = s.json?.data ?? [];
  const gorselsiz: any[] = [];
  for (const sub of abonelikler) {
    const ss = await call(t, 'GET', `/v1/subscriptions/${sub.id}/appStoreReviewScreenshot`);
    const varMi = !!ss.json?.data;
    console.log(`   ${String(sub.attributes.state).padEnd(20)} ${String(sub.attributes.productId).padEnd(34)} görsel: ${varMi ? 'var' : '🔴 YOK'}`);
    if (!varMi) gorselsiz.push(sub);
  }

  if (!write) {
    console.log(
      `\n  YAPILACAK: ${eksikDil.length} grup yerelleştirmesi + ${gorselsiz.length} inceleme görseli` +
        '\n  (sürüme DOKUNULMAZ — abonelik metadatası sürüm durumundan bağımsızdır)' +
        '\n\n== Uygulamak için: ALLOW_WRITE=1 npx tsx scripts/asc-fix-subscriptions.ts',
    );
    return;
  }

  for (const locale of eksikDil) {
    const r = await call(t, 'POST', '/v1/subscriptionGroupLocalizations', {
      data: {
        type: 'subscriptionGroupLocalizations',
        attributes: { name: GRUP_ADI, locale },
        relationships: { subscriptionGroup: { data: { type: 'subscriptionGroups', id: grup.id } } },
      },
    });
    console.log(`  grup [${locale}] → HTTP ${r.status}` +
                (r.status >= 400 ? '  ' + String(r.json?.errors?.[0]?.detail).slice(0, 140) : ''));
  }

  for (const sub of gorselsiz) {
    const pid = sub.attributes.productId;
    const r = await call(t, 'POST', '/v1/subscriptionAppStoreReviewScreenshots', {
      data: {
        type: 'subscriptionAppStoreReviewScreenshots',
        attributes: { fileName: dosyaAdi, fileSize: bytes.length },
        relationships: { subscription: { data: { type: 'subscriptions', id: sub.id } } },
      },
    });
    if (r.status !== 201) {
      console.error(`  ${pid} rezervasyon → HTTP ${r.status}  ${String(r.json?.errors?.[0]?.detail).slice(0, 140)}`);
      continue;
    }
    const id = r.json.data.id;
    for (const op of r.json.data.attributes.uploadOperations ?? []) {
      const h: Record<string, string> = {};
      for (const x of op.requestHeaders ?? []) h[x.name] = x.value;
      const put = await fetch(op.url, { method: op.method, headers: h, body: bytes.subarray(op.offset, op.offset + op.length) });
      if (!put.ok) console.error(`  ${pid} PUT → ${put.status}`);
    }
    const done = await call(t, 'PATCH', `/v1/subscriptionAppStoreReviewScreenshots/${id}`, {
      data: { type: 'subscriptionAppStoreReviewScreenshots', id, attributes: { uploaded: true, sourceFileChecksum: md5 } },
    });
    console.log(`  ${pid} görsel → HTTP ${done.status}`);
  }

  console.log('\n  ── SONUÇ (Apple durumu birkaç saniyede günceller)');
  const son = await call(t, 'GET', `/v1/subscriptionGroups/${grup.id}/subscriptions?limit=20`);
  for (const sub of son.json?.data ?? [])
    console.log(`     ${String(sub.attributes.state).padEnd(22)} ${sub.attributes.productId}`);
}

main().catch(e => {
  console.error('HATA:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
