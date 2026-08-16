/**
 * MAĞAZA EKRAN GÖRÜNTÜLERİNİ YÜKLE (sürüm yereli başına) — ön kontrol + tek komut.
 *
 *   fark raporu (HİÇBİR ŞEY YAZMAZ):
 *     npx tsx scripts/asc-upload-screenshots.ts
 *   gerçek koşum:
 *     ALLOW_WRITE=1 npx tsx scripts/asc-upload-screenshots.ts
 *   tek yerel:
 *     LOCALE=tr ALLOW_WRITE=1 npx tsx scripts/asc-upload-screenshots.ts
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-16 ölçümü)
 *
 * ASC'de en-US yerelinde 6 kare var, **tr yerelinde SIFIR**. Kareler ise
 * diskte HAZIR (`AppStoreSubmission/screenshots-6.9-tr/`, altısı da 1320×2868).
 * Yani iş yapılmış, uygulanmamış — mağaza metniyle birebir aynı sınıf.
 * Türk kullanıcı bugün İngilizce kareleri görüyor (Apple birincil yerele düşer).
 *
 * ⚠ KİLİT GÜVENCESİ: sürüm incelemedeyken kare yüklenemez ve bu script
 * sürümü incelemeden ÇEKMEZ. O bedel yalnız bir YASA için ödenir.
 * Kilitliyken yalnız FARK RAPORU basar.
 *
 * MEKANİK (Apple'ın üç adımı — `asc-upload-iap-screenshots.ts` ile aynı):
 *   1. POST /v1/appScreenshots      → rezervasyon, `uploadOperations` döner
 *   2. PUT  her operation'a ham bayt
 *   3. PATCH uploaded:true + sourceFileChecksum (md5)
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = '6758083635';
const DISPLAY_TYPE = 'APP_IPHONE_67'; // en-US seti bununla yüklendi — birebir aynası
const KLASOR: Record<string, string> = {
  'en-US': '/Users/ustareader/Documents/CryptoHighwayIOS/AppStoreSubmission/screenshots-6.9',
  tr: '/Users/ustareader/Documents/CryptoHighwayIOS/AppStoreSubmission/screenshots-6.9-tr',
};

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
  const yalnız = process.env.LOCALE;
  console.log(
    write
      ? '== GERÇEK KOŞUM (ALLOW_WRITE=1) =='
      : '== FARK RAPORU — hiçbir şey yazılmaz (yazmak için ALLOW_WRITE=1) ==',
  );

  const t = token();
  const vers = await call(t, 'GET', `/v1/apps/${APP_ID}/appStoreVersions?limit=5`);
  const ver = (vers.json?.data ?? []).find((v: any) => v.attributes.appStoreState !== 'READY_FOR_SALE');
  if (!ver) { console.error('🔴 Açık sürüm yok.'); process.exitCode = 1; return; }
  const state = ver.attributes.appStoreState as string;
  const kilitli = ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'PENDING_APPLE_RELEASE', 'PROCESSING_FOR_APP_STORE'].includes(state);
  console.log(`   sürüm ${ver.attributes.versionString} · state=${state}` +
              (kilitli ? '  🔒 KİLİTLİ — kare yüklenemez' : '  🔓 düzenlenebilir'));

  const vl = await call(t, 'GET', `/v1/appStoreVersions/${ver.id}/appStoreVersionLocalizations?limit=10`);

  for (const loc of vl.json?.data ?? []) {
    const locale = loc.attributes.locale as string;
    if (yalnız && locale !== yalnız) continue;
    const klasor = KLASOR[locale];
    console.log(`\n  ── [${locale}]`);
    if (!klasor || !fs.existsSync(klasor)) { console.log('     ⚠ disk klasörü yok — atlandı'); continue; }

    // ⚠ SIKI KALIP — ilk yazımda `^\d\d-.*\.png$` idi ve klasördeki
    // `05-board-ALTERNATIF-isimsiz.png` ile `06-founder-KANIT.png` dosyalarını
    // "eksik kare" sanıp mağazaya YÜKLEYECEKTİ. Onlar kadraj alternatifi ve
    // kanıt karesi; vitrin seti DEĞİL. Kanonik ad tek parçalıdır ve küçük
    // harftir: `NN-ad.png`. (Ölçüldü 2026-08-16, ön kontrol raporunda yakalandı.)
    const dosyalar = fs
      .readdirSync(klasor)
      .filter(f => /^\d\d-[a-z0-9]+\.png$/.test(f))
      .sort();
    const setler = await call(t, 'GET', `/v1/appStoreVersionLocalizations/${loc.id}/appScreenshotSets?limit=10`);
    let set = (setler.json?.data ?? []).find((s: any) => s.attributes.screenshotDisplayType === DISPLAY_TYPE);
    let mevcut: string[] = [];
    if (set) {
      const sc = await call(t, 'GET', `/v1/appScreenshotSets/${set.id}/appScreenshots?limit=20&fields[appScreenshots]=fileName`);
      mevcut = (sc.json?.data ?? []).map((x: any) => x.attributes.fileName);
    }
    const eksik = dosyalar.filter(f => !mevcut.includes(f));
    console.log(`     diskte ${dosyalar.length} · ASC'de ${mevcut.length} · ${eksik.length ? '🔴 eksik ' + eksik.length : '· eşit'}`);
    for (const f of eksik) console.log(`        eksik: ${f}`);
    if (!eksik.length || !write) continue;
    if (kilitli) { console.log('     ⏳ sürüm kilitli — inceleme bitince koş.'); continue; }

    if (!set) {
      const c = await call(t, 'POST', '/v1/appScreenshotSets', {
        data: {
          type: 'appScreenshotSets',
          attributes: { screenshotDisplayType: DISPLAY_TYPE },
          relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: loc.id } } },
        },
      });
      if (c.status !== 201) { console.error('     🔴 set açılamadı:', JSON.stringify(c.json)?.slice(0, 200)); continue; }
      set = c.json.data;
      console.log(`     set açıldı: ${set.id}`);
    }

    for (const f of eksik) {
      const bytes = fs.readFileSync(path.join(klasor, f));
      const md5 = crypto.createHash('md5').update(bytes).digest('hex');
      const r = await call(t, 'POST', '/v1/appScreenshots', {
        data: {
          type: 'appScreenshots',
          attributes: { fileName: f, fileSize: bytes.length },
          relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } } },
        },
      });
      if (r.status !== 201) { console.error(`     🔴 ${f} rezervasyon ${r.status}`, JSON.stringify(r.json)?.slice(0, 180)); continue; }
      const id = r.json.data.id;
      for (const op of r.json.data.attributes.uploadOperations ?? []) {
        const h: Record<string, string> = {};
        for (const x of op.requestHeaders ?? []) h[x.name] = x.value;
        const put = await fetch(op.url, {
          method: op.method,
          headers: h,
          body: bytes.subarray(op.offset, op.offset + op.length),
        });
        if (!put.ok) { console.error(`     🔴 ${f} PUT ${put.status}`); }
      }
      const done = await call(t, 'PATCH', `/v1/appScreenshots/${id}`, {
        data: { type: 'appScreenshots', id, attributes: { uploaded: true, sourceFileChecksum: md5 } },
      });
      console.log(`     ${f} → HTTP ${done.status} (${(bytes.length / 1024).toFixed(0)} KB)`);
    }
  }
  if (!write) console.log('\n== Uygulamak için: ALLOW_WRITE=1 npx tsx scripts/asc-upload-screenshots.ts');
}

main().catch(e => {
  console.error('HATA:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
