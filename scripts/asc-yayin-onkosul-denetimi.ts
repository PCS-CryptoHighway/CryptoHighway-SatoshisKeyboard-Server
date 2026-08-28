/**
 * YAYIN ÖN KOŞULLARI — ASC'ye SOR, tahmin etme (salt-okur).
 *
 *   npm run kapi:onkosul
 *
 * ─────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-29)
 *
 * Envanterde 19 `READER-EL` kalemi duruyor ve bir kısmı *"ASC'de şu kutu
 * işaretlenecek"* diyor. Ama hangisinin GERÇEKTEN açık olduğu hiç
 * ölçülmemişti — kalem yazıldığı günün fotoğrafını taşıyor ve bu depoda
 * kaybedilen zamanın tek sebebi bayat kalem kovalamaktır
 * ([[feedback_karar_kaydi_once]]).
 *
 * Bu nöbet üç ön koşulu ASC API'sine SORAR:
 *   · Export Compliance (`usesNonExemptEncryption`) — envanter [171]
 *   · EU Trader Status                              — envanter [205]
 *   · App Privacy (besin etiketi) yayımlanmış mı    — envanter #89
 *
 * ⚠ SINIR — ve bu sınır bir mazeret değil, ölçümün kendisi: ASC API'si her
 * alanı açmaz. Bir alan 404 dönüyorsa hüküm *"yok"* DEĞİL *"bu yoldan
 * sorulamadı"*tır ([[feedback_yokluk_iddiasi]]: 404 YOLUN kanıtıdır,
 * YOKLUĞUN değil). Sorulamayan her alan `⛔ SORULAMADI` diye basılır ve
 * READER-EL kalır.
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
  return jwt.sign(
    { iss: issuerId, exp: Math.floor(Date.now() / 1000) + 900, aud: 'appstoreconnect-v1' },
    fs.readFileSync(keyPath, 'utf8'),
    { algorithm: 'ES256', header: { alg: 'ES256', kid: keyId, typ: 'JWT' } },
  );
}

const t = token();
async function get(url: string) {
  const res = await fetch(API + url, { headers: { Authorization: `Bearer ${t}` } });
  const metin = await res.text();
  let json: Record<string, any> = {};
  try {
    json = metin ? JSON.parse(metin) : {};
  } catch {
    /* boş gövde */
  }
  return { status: res.status, json };
}

let acik = 0;

async function main(): Promise<void> {
  console.log('═══ YAYIN ÖN KOŞULLARI — ASC ölçümü (salt-okur)\n');

  const apps = await get('/v1/apps?limit=20');
  const app = (apps.json.data ?? []).find(
    (a: Record<string, any>) => a.attributes?.bundleId === BUNDLE,
  );
  if (!app) {
    console.error(`🔴 ${BUNDLE} bulunamadı.`);
    process.exit(2);
  }
  console.log(`APP  ${app.id}  ${BUNDLE}\n`);

  // ── [171] EXPORT COMPLIANCE ──────────────────────────────────────────
  console.log('▸ [171] EXPORT COMPLIANCE — "non-exempt encryption?"');
  // ⚠ TEK YOLDAN SORUP "YOK" DEMEK YANLIŞTIR: bir alan adı geçersizse ASC
  // 400 döner ve o 400 SORGUNUN kanıtıdır, alanın yokluğunun değil
  // ([[feedback_yokluk_iddiasi]]). Bu yüzden dar sorgudan geniş sorguya
  // inilir; ilk 200 kazanır.
  let vers = { status: 0, json: {} as Record<string, any> };
  for (const yol of [
    `/v1/apps/${app.id}/appStoreVersions?limit=10&fields[appStoreVersions]=versionString,appStoreState,usesNonExemptEncryption`,
    `/v1/apps/${app.id}/appStoreVersions?limit=10&fields[appStoreVersions]=versionString,appStoreState`,
    `/v1/apps/${app.id}/appStoreVersions?limit=10`,
  ]) {
    vers = await get(yol);
    if (vers.status === 200) break;
  }
  if (vers.status !== 200) {
    console.log(`   ⛔ SORULAMADI (HTTP ${vers.status}, 3 yol denendi) — READER-EL kalır.`);
    acik++;
  } else {
    // Alan ASC yanıtında HİÇ yoksa, `undefined` ile `null` ayrımı yapılamaz:
    // biri "cevap yok", diğeri "bu yanıt o alanı taşımıyor" demektir ve
    // ikisini karıştırmak yanlış alarm üretir.
    const alanVar = (vers.json.data ?? []).some(
      (v: Record<string, any>) => 'usesNonExemptEncryption' in (v.attributes ?? {}),
    );
    if (!alanVar) {
      console.log('   ⛔ ALAN YANITTA YOK — bu API yolundan sorulamıyor; READER-EL kalır.');
      console.log('      ⇒ ASC → sürüm sayfası → "Export Compliance" sorusu.');
      acik++;
    }
    for (const v of vers.json.data ?? []) {
      const u = v.attributes?.usesNonExemptEncryption;
      const hukum = !alanVar
        ? '⛔ sorulamadı'
        : u === false
          ? '✅ CEVAPLANMIŞ (No)'
          : u === true
            ? '⚠ "Yes" — ihracat belgesi gerekir'
            : '🔴 CEVAPSIZ (null) — Apple bu soruya cevap istemeden sürümü YAYINLAMAZ';
      if (alanVar && u !== false) acik++;
      console.log(`   sürüm ${v.attributes.versionString} · ${v.attributes.appStoreState} → ${hukum}`);
    }
  }

  // ── [205] EU TRADER STATUS ───────────────────────────────────────────
  console.log('\n▸ [205] EU TRADER STATUS (DSA — AB\'de satış için zorunlu)');
  let bulundu = false;
  for (const yol of [
    `/v1/apps/${app.id}/appInfos?limit=10`,
    `/v1/apps/${app.id}?fields[apps]=name,bundleId,contentRightsDeclaration`,
    `/v1/apps/${app.id}/appEncryptionDeclarations?limit=5`,
  ]) {
    const r = await get(yol);
    if (r.status === 200) {
      const attrs = JSON.stringify(r.json?.data ?? {});
      if (/trader/i.test(attrs)) {
        console.log(`   ✅ alan bulundu: ${yol}`);
        bulundu = true;
        break;
      }
    }
  }
  if (!bulundu) {
    console.log('   ⛔ SORULAMADI — ASC API\'si Trader Status alanını AÇMIYOR (3 yol denendi).');
    console.log('      ⇒ READER-EL kalır: ASC → App Information → Trader Status.');
    console.log('      ⚠ Bu bir "yok" hükmü DEĞİL, "bu yoldan sorulamadı" hükmüdür.');
    acik++;
  }

  // ── #89 APP PRIVACY ──────────────────────────────────────────────────
  console.log('\n▸ #89 APP PRIVACY (gizlilik besin etiketi)');
  const priv = await get(`/v1/apps/${app.id}/appDataUsages?limit=5`);
  if (priv.status === 200) {
    const n = (priv.json.data ?? []).length;
    console.log(`   ✅ okundu: ${n} beyan`);
  } else {
    console.log(`   ⛔ SORULAMADI (HTTP ${priv.status}) — READER-EL kalır: ASC → App Privacy.`);
    acik++;
  }

  console.log(`\n${acik === 0 ? '✅ ÖN KOŞULLARIN HEPSİ CEVAPLI' : `🔴 ${acik} AÇIK/SORULAMAYAN KALEM`}`);
  process.exit(acik === 0 ? 0 : 1);
}

main().catch(e => {
  console.error('🔴 BEKLENMEYEN:', e);
  process.exit(2);
});
