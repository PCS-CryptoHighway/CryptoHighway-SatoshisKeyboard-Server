/**
 * APP STORE DURUMU — SALT OKUR.
 *
 *   set -a && . <asc-auth.env> && set +a && npx tsx scripts/asc-app-status.ts
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR
 *
 * Denklemin ilk terimi KURULUM ve bugün ≈ 0; onu açan tek kapı App Store
 * incelemesi. O kapının durumu plandan değil APPLE'DAN okunur — "1.2
 * WAITING_FOR_REVIEW" cümlesi bir kez yazıldı ve o günden beri kopyalanıyor.
 * Bu script o cümleyi her seferinde YENİDEN ÖLÇER.
 *
 * HİÇBİR ŞEY YAZMAZ. Yalnız GET; ALLOW_WRITE diye bir dalı yoktur.
 * Sır da görmez: anahtar dosyadan okunur, JWT imzalanır, değer basılmaz.
 */

import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';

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

async function get(t: string, url: string) {
  const res = await fetch(API + url, { headers: { Authorization: `Bearer ${t}` } });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

function yas(iso?: string): string {
  if (!iso) return '';
  const saat = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  return saat < 48 ? `${saat.toFixed(1)} saat önce` : `${(saat / 24).toFixed(1)} gün önce`;
}

async function main(): Promise<void> {
  const t = token();

  const apps = await get(t, '/v1/apps?limit=10');
  if (apps.status !== 200) {
    console.error(`🔴 /v1/apps → ${apps.status}`, JSON.stringify(apps.json)?.slice(0, 240));
    process.exit(1);
  }
  const app = (apps.json.data ?? [])[0];
  if (!app) {
    console.error('🔴 Hesapta uygulama görünmüyor.');
    process.exit(1);
  }
  console.log(`\n═══ ${app.attributes.name}  (${app.attributes.bundleId})`);
  console.log(`    id=${app.id} · birincil dil=${app.attributes.primaryLocale}\n`);

  const vers = await get(
    t,
    `/v1/apps/${app.id}/appStoreVersions?limit=5&fields[appStoreVersions]=versionString,appStoreState,platform,createdDate,releaseType`,
  );
  // 🔴 APPLE'IN BİLDİRİM ADRESİ — §4c'nin ölçümü.
  // Runbook 2026-08-17'de "dördü de boş, EN ACİL" diyordu; 2026-08-22'de
  // ölçüldü ve DÖRDÜ DE DOLUYDU. Belge bayatlamıştı. Artık her koşuda sorulur
  // ki aynı cümle bir daha kopyalanmasın.
  const nUrl = app.attributes.subscriptionStatusUrl ?? null;
  const nSbx = app.attributes.subscriptionStatusUrlForSandbox ?? null;
  console.log('═══ APPLE BİLDİRİM ADRESİ (App Store Server Notifications)');
  console.log(`  production : ${nUrl ?? '🔴 YOK'}${nUrl ? `  (${app.attributes.subscriptionStatusUrlVersion ?? '?'})` : ''}`);
  console.log(`  sandbox    : ${nSbx ?? '🔴 YOK'}${nSbx ? `  (${app.attributes.subscriptionStatusUrlVersionForSandbox ?? '?'})` : ''}`);
  if (!nUrl || !nSbx) {
    console.log('  ⚠ Adres YOKSA abonelik yenileme/iade/grace olayları İŞLENMEZ —');
    console.log('    ödeyen oyuncunun hakkı sessizce güncellenmez.');
  }
  console.log('');

  console.log('═══ SÜRÜMLER');
  for (const v of vers.json?.data ?? []) {
    const a = v.attributes;
    console.log(
      `  ${String(a.versionString).padEnd(8)} ${String(a.appStoreState).padEnd(26)} ` +
        `${String(a.platform).padEnd(4)} oluşturuldu ${yas(a.createdDate)}`,
    );
  }

  const builds = await get(
    t,
    `/v1/builds?filter[app]=${app.id}&limit=5&sort=-uploadedDate` +
      `&fields[builds]=version,processingState,uploadedDate,expired`,
  );
  console.log('\n═══ SON BUILDLER (TestFlight)');
  for (const b of builds.json?.data ?? []) {
    const a = b.attributes;
    console.log(
      `  build ${String(a.version).padEnd(6)} ${String(a.processingState).padEnd(12)} ` +
        `${a.expired ? 'SÜRESİ DOLMUŞ' : 'geçerli'.padEnd(13)} yüklendi ${yas(a.uploadedDate)}`,
    );
  }

  // İNCELEMEDEKİ BUILD — asıl soru bu. "Sürüm incelemede" bir DURUM değil,
  // bir BUILD NUMARASIDIR; 2026-08-16'da tam bu yüzden 242 kuyruktayken
  // compliance fix'i 245'te duruyordu.
  const vId = (vers.json?.data ?? [])[0]?.id;
  if (vId) {
    const vb = await get(t, `/v1/appStoreVersions/${vId}/build?fields[builds]=version,uploadedDate`);
    const a = vb.json?.data?.attributes;
    console.log(
      `\n═══ 🎯 İNCELEMEDEKİ BUILD: ${a?.version ?? '(bağlı build yok)'}` +
        (a?.uploadedDate ? ` · yüklendi ${yas(a.uploadedDate)}` : ''),
    );
  }

  // ⚠ `fields[reviewSubmissions]=...` GEÇERSİZ alan içerirse Apple sessizce
  // BOŞ data döner ve "hiç gönderilmemiş" gibi görünür — ilk yazımda tam
  // bunu yaşadım ve neredeyse yanlış alarm verdim. Alan filtresi YOK.
  const subs = await get(t, `/v1/apps/${app.id}/reviewSubmissions?limit=3`);
  console.log('\n═══ İNCELEME GÖNDERİMLERİ');
  const list = subs.json?.data ?? [];
  if (!list.length) console.log('  (kayıt yok)');
  for (const s of list) {
    const a = s.attributes;
    console.log(`  ${String(a.state).padEnd(24)} ${yas(a.submittedDate)}`);
  }
  console.log('');
}

main().catch(e => {
  console.error('HATA:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
