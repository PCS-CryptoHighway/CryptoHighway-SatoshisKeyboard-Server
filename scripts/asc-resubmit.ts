/**
 * İNCELEMEDEKİ SÜRÜMÜN BUILD'İNİ DEĞİŞTİR — ön kontrol + tek komut.
 *
 *   ön kontrol (HİÇBİR ŞEY YAZMAZ):
 *     npx tsx scripts/asc-resubmit.ts
 *   gerçek koşum:
 *     ALLOW_WRITE=1 npx tsx scripts/asc-resubmit.ts
 *   başka build:
 *     TARGET_BUILD=246 ALLOW_WRITE=1 npx tsx scripts/asc-resubmit.ts
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-16 ölçümü)
 *
 * Apple kuyruğundaki gönderim **build 242**'yi taşıyor (yüklendi
 * 2026-08-14T20:33Z, gönderildi 22:57Z). O tarihten SONRA 39 commit indi ve
 * bunlardan biri COMPLIANCE sınıfı:
 *
 *   70f9bdb — "3.1.5(a) CANLI BOŞLUK: SIMULATED filigranı iki grafik
 *              yüzeyinde YOKTU" (CoinDetailView + ProView; üçü de canlı
 *              Binance verisi çiziyor)
 *
 * Yani reviewer'ın açacağı build'de, "bu gerçek borsa değil" sinyali iki
 * grafik ekranında eksik. Fix 28 saat SONRA indi ve 243/244/245'te var.
 *
 * ⚠ BEDELİ VAR: incelemeden çıkarmak KUYRUK SIRASINI SIFIRLAR. Gönderim
 * 32+ saattir bekliyor; Apple medyanı ~24 saat, yani her an incelenebilir.
 * Bu yüzden script varsayılan olarak HİÇBİR ŞEY YAPMAZ ve karar Reader'ındır.
 *
 * SIRA (ASC'nin izin verdiği tek yol):
 *   1. appStoreVersionSubmission DELETE   → sürüm incelemeden çıkar
 *   2. appStoreVersions/{id}/relationships/build PATCH → yeni build bağlanır
 *   3. appStoreVersionSubmissions POST    → yeniden gönderilir
 */

import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = '6758083635';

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
      ? '== GERÇEK KOŞUM (ALLOW_WRITE=1) — sürüm incelemeden ÇIKARILACAK =='
      : '== ÖN KONTROL — hiçbir şey yazılmaz (yazmak için ALLOW_WRITE=1) ==',
  );

  const t = token();

  const vers = await call(t, 'GET', `/v1/apps/${APP_ID}/appStoreVersions?limit=5`);
  const ver = (vers.json?.data ?? []).find(
    (v: any) => v.attributes.appStoreState !== 'READY_FOR_SALE',
  );
  if (!ver) {
    console.error('🔴 Açık sürüm yok.');
    process.exitCode = 1;
    return;
  }
  console.log(`\n  sürüm ${ver.attributes.versionString}  state=${ver.attributes.appStoreState}`);

  const cur = await call(t, 'GET', `/v1/appStoreVersions/${ver.id}/build?fields[builds]=version`);
  const curV = cur.json?.data?.attributes?.version;
  console.log(`  şu an bağlı build : ${curV ?? '(yok)'}`);

  const blist = await call(
    t,
    'GET',
    `/v1/builds?filter[app]=${APP_ID}&limit=20&sort=-uploadedDate&fields[builds]=version,processingState,expired`,
  );
  // 🔴 VARSAYILAN HEDEF SABİT KODLUYDU ('245') — 2026-08-17'de yakalandı.
  // O gün doğruydu; bugün koşulsa İNCELEMEYE ESKİ BİR BUILD sokardı (247/248/
  // 249 yüklendikten sonra bile 245'i seçiyordu) ve bunu sessizce yapardı:
  // 245 VALID olduğu için hiçbir kapı itiraz etmezdi.
  // Artık varsayılan = EN YENİ VALID build (liste zaten `-uploadedDate` sıralı).
  // `TARGET_BUILD` ile açıkça başka bir build seçilebilir.
  const adaylar = (blist.json?.data ?? []).filter(
    (b: any) => b.attributes.processingState === 'VALID' && !b.attributes.expired,
  );
  const hedef =
    process.env.TARGET_BUILD ?? String(adaylar[0]?.attributes?.version ?? '');
  if (!process.env.TARGET_BUILD) {
    console.log(`  (varsayılan hedef: EN YENİ VALID build = ${hedef || '—'})`);
  }
  const yeni = (blist.json?.data ?? []).find((b: any) => String(b.attributes.version) === hedef);
  if (!yeni) {
    console.error(`🔴 build ${hedef || '(bulunamadı)'} bulunamadı.`);
    process.exitCode = 1;
    return;
  }
  const ok = yeni.attributes.processingState === 'VALID' && !yeni.attributes.expired;
  console.log(`  hedef build       : ${hedef} · ${yeni.attributes.processingState}` +
              `${yeni.attributes.expired ? ' · SÜRESİ DOLMUŞ' : ''}`);
  if (!ok) {
    console.error('🔴 Hedef build VALID değil — takas yapılmaz.');
    process.exitCode = 1;
    return;
  }
  if (String(curV) === hedef) {
    console.log('\n== ZATEN HEDEF BUILD BAĞLI — yapılacak bir şey yok. ==');
    return;
  }

  if (!write) {
    console.log(
      `\n  YAPILACAK: ${curV} → ${hedef}\n` +
        '    1) sürüm incelemeden ÇIKARILIR (kuyruk sırası SIFIRLANIR)\n' +
        '    2) yeni build bağlanır\n' +
        '    3) yeniden gönderilir\n' +
        `\n== ÖN KONTROL TEMİZ. Uygulamak için:\n` +
        `   ALLOW_WRITE=1 npx tsx scripts/asc-resubmit.ts`,
    );
    return;
  }

  const d = await call(t, 'DELETE', `/v1/appStoreVersionSubmissions/${ver.id}`);
  console.log(`  1) incelemeden çıkarma → HTTP ${d.status}`);
  if (d.status >= 400) { console.error(JSON.stringify(d.json)?.slice(0, 300)); process.exitCode = 1; return; }

  // ⚠ DELETE'ten hemen sonra sürüm DEVELOPER_REJECTED'a GEÇİŞ hâlindedir ve
  // ilk PATCH 409 döner ("pre-release build could not be added"). Ölçüldü
  // 2026-08-16: bekleyip yeniden denemek yetti. Tek atışlık PATCH, sürümü
  // incelemeden ÇIKMIŞ ama build'i ESKİ kalmış hâlde bırakır — yarım durum.
  let p = { status: 0, json: null as any };
  for (let deneme = 1; deneme <= 6; deneme++) {
    p = await call(t, 'PATCH', `/v1/appStoreVersions/${ver.id}/relationships/build`, {
      data: { type: 'builds', id: yeni.id },
    });
    if (p.status < 400) break;
    console.log(`  2) build bağlama denemesi ${deneme} → HTTP ${p.status} (bekleniyor)`);
    await new Promise(r => setTimeout(r, 10_000));
  }
  console.log(`  2) build ${hedef} bağlama → HTTP ${p.status}`);
  if (p.status >= 400) { console.error(JSON.stringify(p.json)?.slice(0, 300)); process.exitCode = 1; return; }

  // ⚠ `appStoreVersionSubmissions` POST bu uygulamada 403 döner:
  // "does not allow CREATE. Allowed operation is: DELETE". Yani ESKİ akış
  // yalnız ÇIKARMA için var; GÖNDERME yeni `reviewSubmissions` akışıdır.
  // (Ölçüldü 2026-08-16; ilk yazımda eski akışı denedim ve gönderim
  // aşamasında kaldım — sürüm incelemeden çıkmış, geri konmamış hâlde.)
  let subId: string | undefined;
  const acik = await call(
    t, 'GET',
    `/v1/apps/${APP_ID}/reviewSubmissions?filter[state]=READY_FOR_REVIEW,WAITING_FOR_REVIEW,IN_REVIEW,UNRESOLVED_ISSUES&limit=5`,
  );
  subId = (acik.json?.data ?? [])[0]?.id;
  if (!subId) {
    const c = await call(t, 'POST', '/v1/reviewSubmissions', {
      data: {
        type: 'reviewSubmissions',
        attributes: { platform: 'IOS' },
        relationships: { app: { data: { type: 'apps', id: APP_ID } } },
      },
    });
    if (c.status >= 400) { console.error('🔴 reviewSubmission açılamadı:', JSON.stringify(c.json)?.slice(0, 300)); process.exitCode = 1; return; }
    subId = c.json?.data?.id;
  }
  // 🔴 BU ADIM BİR KEZ APPLE 500'ÜYLE DÜŞTÜ (2026-08-22) ve sürüm
  // incelemeden ÇIKMIŞ, geri KONMAMIŞ hâlde kaldı — yani uygulama
  // kuyrukta DEĞİLDİ ve betiğin geri dönüş yolu yoktu. Ölçüm: aynı
  // istek 3 sn sonra HTTP 201 döndü, yani hata GEÇİCİYDİ.
  //
  // Tek deneme, geçici bir sunucu hatasını KALICI bir ara duruma çevirir.
  // Artık 3 kez denenir; 409 "zaten ekli" sayılır (idempotans).
  let item = { status: 0, json: null as unknown };
  for (let deneme = 1; deneme <= 3; deneme++) {
    item = await call(t, 'POST', '/v1/reviewSubmissionItems', {
      data: {
        type: 'reviewSubmissionItems',
        relationships: {
          reviewSubmission: { data: { type: 'reviewSubmissions', id: subId } },
          appStoreVersion: { data: { type: 'appStoreVersions', id: ver.id } },
        },
      },
    });
    if (item.status < 400 || item.status === 409) break;
    console.log(`  2b) kalem ekleme denemesi ${deneme} → HTTP ${item.status} (yeniden denenecek)`);
    await new Promise(r => setTimeout(r, 3000));
  }
  if (item.status >= 400 && item.status !== 409) {
    console.error(
      '🔴 GÖNDERİM KALEMİ EKLENEMEDİ — ve SÜRÜM ŞU AN İNCELEMEDE DEĞİL.\n' +
      '   Bu YARIM bir durumdur; kendiliğinden düzelmez. İki yol:\n' +
      `   (a) bu betiği yeniden koş (açık submission ${subId} bulunur, kalem eklenir)\n` +
      '   (b) App Store Connect arayüzünden "Add for Review"\n' +
      '   DOĞRULAMA: npx tsx scripts/asc-app-status.ts → state WAITING_FOR_REVIEW olmalı\n' +
      JSON.stringify(item.json)?.slice(0, 300),
    );
    process.exitCode = 1;
    return;
  }
  const s = await call(t, 'PATCH', `/v1/reviewSubmissions/${subId}`, {
    data: { type: 'reviewSubmissions', id: subId, attributes: { submitted: true } },
  });
  console.log(`  3) yeniden gönderim → HTTP ${s.status}`);
  if (s.status >= 400) {
    console.error(
      '🔴 GÖNDERİM BAŞARISIZ — sürüm ŞU AN İNCELEMEDE DEĞİL. App Store Connect\n' +
        '   arayüzünden elle "Add for Review" yapılmalı.\n' +
        JSON.stringify(s.json)?.slice(0, 400),
    );
    process.exitCode = 1;
    return;
  }
  console.log(`\n== TAMAM: sürüm ${ver.attributes.versionString} build ${hedef} ile yeniden gönderildi.`);
  console.log('   Doğrulama: npx tsx scripts/asc-app-status.ts');
}

main().catch(e => {
  console.error('HATA:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
