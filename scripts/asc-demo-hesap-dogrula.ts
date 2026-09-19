/**
 * ASC'deki DEMO HESAP GERÇEKTEN GİRİŞ YAPIYOR MU (salt-ölçüm, 2026-09-07)
 *
 * `asc-review-hazirlik.ts` kendi sınırını yazıyor: "alanların DOLU olduğu
 * ölçüldü, DOĞRU olduğu değil." Dolu alan doğru değer değildir.
 * Sürüm 1.2 **8,9 GÜNDÜR IN_REVIEW** ve inceleyicinin içeri girememesi bu
 * bekleyişin en ucuz açıklanabilir sebebidir.
 *
 * ⚠ GİZLİLİK: parola ve hesap adı HİÇBİR YERE BASILMAZ — yalnız uzunlukları,
 * HTTP durum kodu ve yanıtın alan ADLARI raporlanır.
 *
 * ═══ İLK KOŞU (2026-09-07) ═════════════════════════════════════════════════
 * ✅ HTTP 200 — demo hesap giriş yapıyor, inceleyici içeri girebiliyor.
 * Yani 8,9 günlük IN_REVIEW'un sebebi BU DEĞİL. Araç bugün bir kusur
 * bulmadı; ama parola döndüğü ya da hesap kilitlendiği gün bulacak — ve o
 * gün, kusuru Apple'ın reddiyle öğrenmek 1-2 hafta gecikme demektir.
 *
 * ⚠ NE ÖLÇMÜYOR: giriş SONRASI akış. Hesap giriş yapıyor olabilir ama
 * onboarding/disclaimer kapısında takılabilir; bunu ancak o hesapla
 * uygulamayı AÇARAK bilinir ([[feedback_canlida_kurulu_calisti_degil]] —
 * kurulu olmak çalıştı demek değildir).
 *
 * Kullanım:
 *   set -a; . secrets/asc-auth.env; set +a
 *   ASC_KEY_PATH=secrets/AuthKey_<KEYID>.p8 npx tsx scripts/asc-demo-hesap-dogrula.ts
 * Çıkış: giriş başarılıysa 0, aksi 1.
 */
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';

function jwt(): string {
  // asc-app-status.ts ile AYNI geri düşüş: ASC_KEY_PATH yoksa secrets/AuthKey_<id>.p8.
  // (Eski `process.env.ASC_KEY_PATH!` ortam dosyasında o anahtar olmadığı için
  // "path undefined" ile düşüyordu — araç hiç koşmadan kırmızıydı.)
  const key = readFileSync(
    process.env.ASC_KEY_PATH ?? `secrets/AuthKey_${process.env.ASC_KEY_ID}.p8`,
    'utf8',
  );
  const now = Math.floor(Date.now() / 1000);
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const govde =
    b64({ alg: 'ES256', kid: process.env.ASC_KEY_ID, typ: 'JWT' }) +
    '.' +
    b64({ iss: process.env.ASC_ISSUER_ID, iat: now, exp: now + 900, aud: 'appstoreconnect-v1' });
  const s = createSign('SHA256');
  s.update(govde);
  return govde + '.' + s.sign({ key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
}

async function api(p: string): Promise<any> {
  const r = await fetch('https://api.appstoreconnect.apple.com' + p, {
    headers: { Authorization: 'Bearer ' + jwt() },
  });
  if (!r.ok) throw new Error('ASC ' + r.status + ' ' + p);
  return r.json();
}

async function main() {
  const apps = await api('/v1/apps?filter[bundleId]=com.pcs.cryptohighway');
  const appId = apps.data[0].id;
  const vers = await api('/v1/apps/' + appId + '/appStoreVersions?limit=1');
  const verId = vers.data[0].id;
  const det = await api('/v1/appStoreVersions/' + verId + '/appStoreReviewDetail');
  const a = det.data?.attributes ?? {};
  const ad: string = a.demoAccountName ?? '';
  const pw: string = a.demoAccountPassword ?? '';
  if (!ad || !pw) {
    console.log('🔴 DEMO HESAP ALANI BOŞ — giriş denenemez');
    process.exit(1);
  }
  console.log(
    'demo hesap okundu (ad ' + ad.length + ' kar. · parola ' + pw.length +
      ' kar.) — DEĞERLER BASILMIYOR',
  );
  console.log('ad bir e-posta mı: ' + (ad.includes('@') ? 'evet' : 'HAYIR (kullanıcı adı?)'));

  const r = await fetch('https://api.cryptohighway.app/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: ad, password: pw }),
  });
  const govde: any = await r.json().catch(() => ({}));
  console.log('HTTP ' + r.status);
  console.log('yanıt alan ADLARI: ' + JSON.stringify(Object.keys(govde ?? {})));
  if (r.ok) {
    console.log('✅ DEMO HESAP GİRİŞ YAPIYOR — inceleyici içeri girebiliyor.');
  } else {
    const mesaj = (govde?.message ?? govde?.error ?? '').toString().slice(0, 200);
    console.log('🔴 DEMO HESAP GİRİŞ YAPAMIYOR — mesaj: ' + mesaj);
    console.log('   ⇒ Apple inceleyicisi de giremez — inceleme burada takılır.');
    process.exit(1);
  }
}

main().catch(e => {
  console.error('🔴', e instanceof Error ? e.message : e);
  process.exit(1);
});
