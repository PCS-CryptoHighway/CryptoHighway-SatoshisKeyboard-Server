/**
 * ASC · reviewSubmissionItems'ın GERÇEK İLİŞKİ SÖZLÜĞÜ — SALT OKUR.
 *
 * §4q aracı 14 kalemin 14'ünde `409 · unknown relationship` aldı:
 *   'appStoreVersions' is not a relationship on 'reviewSubmissionItems'
 *   'inAppPurchaseV2'  is not a relationship on 'reviewSubmissionItems'
 *   'subscription'     is not a relationship on 'reviewSubmissionItems'
 *
 * ⚠ Ve ön kontrol bunu YAKALAYAMAZDI: POST'u hiç denemiyor, yalnız
 * ön koşulları sayıyordu. "Ön kontrol geçti" cümlesi tam da DÜŞEN adım
 * için boştu — vakum başarısının ders kitabı hâli
 * ([[feedback_vakum_basari]]).
 *
 * Bu betik adları TAHMİN ETMEZ: Apple'ın KENDİ döndürdüğü, geçmişte
 * BAŞARIYLA yaratılmış kalemleri okur ve ilişki anahtarlarını basar.
 * Hiçbir yazma yapmaz.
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
  // ⚠ Anahtar yolu UYDURULMADI: `asc-urunleri-ilistir.ts` emsali birebir.
  // İlk yazımda `ASC_PRIVATE_KEY` env'i varsaydım ve betik "yok" deyip
  // düştü — kardeş betikler anahtarı DOSYADAN okuyor.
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
async function get(yol: string) {
  const r = await fetch(`${API}${yol}`, { headers: { Authorization: `Bearer ${T}` } });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const json = (await r.json().catch(() => ({}))) as Record<string, any>;
  return { status: r.status, json };
}

(async () => {
  const app = await get(`/v1/apps?filter[bundleId]=${BUNDLE}`);
  const appId = app.json?.data?.[0]?.id;
  if (!appId) {
    console.error('🔴 Uygulama bulunamadı.');
    process.exit(2);
  }

  const subs = await get(`/v1/apps/${appId}/reviewSubmissions?limit=50`);
  const hepsi = (subs.json?.data ?? []) as Array<{ id: string; attributes: { state: string } }>;
  console.log(`═══ reviewSubmission sayısı: ${hepsi.length}\n`);

  const anahtarlar = new Map<string, number>();

  for (const s of hepsi) {
    const items = await get(`/v1/reviewSubmissions/${s.id}/items?limit=50`);
    const kalemler = (items.json?.data ?? []) as Array<{
      id: string;
      relationships?: Record<string, { data?: { type: string; id: string } | null }>;
    }>;
    console.log(`▸ ${s.id}  state=${s.attributes.state}  kalem=${kalemler.length}`);
    for (const k of kalemler) {
      // 🔴 `data` DOLU OLMA ŞARTI KALDIRILDI: aranan şey ANAHTAR ADLARI,
      // değerleri değil. İlk yazımda boş `data`ları eledim ve tam da
      // cevabın kendisini sildim — "hiçbiri" çıktısı bir yokluk değil,
      // filtremin ürünüydü ([[feedback_vakum_basari]]).
      for (const [ad, deger] of Object.entries(k.relationships ?? {})) {
        anahtarlar.set(ad, (anahtarlar.get(ad) ?? 0) + 1);
        const d = deger?.data;
        console.log(`     ${ad}${d ? `  →  type=${d.type}  id=${d.id}` : '  (boş)'}`);
      }
    }
  }

  // ═══ 🔴 SÖZLÜĞÜ APPLE'A SAYDIR ═══════════════════════════════════════
  // Liste ucu `relationships` nesnesini hiç döndürmüyor, yani gözlemden
  // türetilemiyor. Ama ASC bir `include` değerini tanımadığında İZİN
  // VERİLENLERİ hata gövdesinde SIRALAR — yani doğru sözlük, yanlış bir
  // soru sorarak alınır. Tahmin yok, Apple'ın kendi cümlesi.
  const yoklama = await get('/v1/reviewSubmissions/' + hepsi[0].id + '/items?include=__yok__');
  console.log('\n═══ APPLE\'IN İLAN ETTİĞİ GEÇERLİ `include` DEĞERLERİ');
  console.log('   HTTP', yoklama.status);
  const hatalar = (yoklama.json?.errors ?? []) as Array<{ detail?: string; title?: string }>;
  if (hatalar.length === 0) console.log('   ⚠ hata gövdesi boş — bu yol sözlük vermedi.');
  hatalar.forEach(h => console.log('   ·', h.title, '—', h.detail));

  // ═══ İKİLİ KEHANET: geçerli ad 200, geçersiz ad 400 ═══════════════════
  // Apple değerleri saymıyor ama HER ADI tek tek doğruluyor. Aday listesi
  // tek tek sorulur; geçen adlar SÖZLÜĞÜN KENDİSİDİR.
  const adaylar = [
    'appStoreVersion', 'appStoreVersions',
    'inAppPurchaseV2', 'inAppPurchase', 'inAppPurchases',
    'subscription', 'subscriptions',
    'appCustomProductPageVersion', 'appEvent',
    'appStoreVersionExperiment', 'appStoreVersionExperimentV2',
  ];
  console.log('\n═══ İLİŞKİ ADI YOKLAMASI (200 = geçerli · 400 = yok)');
  for (const ad of adaylar) {
    const r = await get('/v1/reviewSubmissions/' + hepsi[0].id + '/items?limit=1&include=' + ad);
    const isaret = r.status === 200 ? '✅ GEÇERLİ' : '✕';
    const detay = r.status === 200 ? '' : '  ' + ((r.json?.errors ?? [])[0]?.detail ?? '');
    console.log(`   ${isaret.padEnd(10)} ${ad.padEnd(30)} HTTP ${r.status}${detay}`);
  }

  // ═══ SÜRÜM → ÜRÜN İLİŞKİSİ VAR MI (ilk gönderim yolu) ════════════════
  // 13 ürünün 13'ü TAM (yerelleştirme+fiyat+görsel ölçüldü) ama
  // `inAppPurchaseSubmissions` 409 "cannot be reviewed" dedi. Kalan
  // hipotez: HİÇ YAYINLANMAMIŞ bir uygulamada ürünler SÜRÜME bağlanır.
  const vR = await get('/v1/apps/' + appId + '/appStoreVersions?limit=1');
  const vId = vR.json?.data?.[0]?.id;
  if (vId) {
    console.log('\n═══ appStoreVersions İLİŞKİ YOKLAMASI  (sürüm ' + vId + ')');
    for (const ad of [
      'inAppPurchases', 'inAppPurchasesV2', 'appStoreVersionSubmission',
      'appStoreReviewDetail', 'appStoreVersionPhasedRelease', 'build',
    ]) {
      const r = await get('/v1/appStoreVersions/' + vId + '?include=' + ad);
      const isaret = r.status === 200 ? '✅ GEÇERLİ' : '✕';
      const detay = r.status === 200 ? '' : '  ' + ((r.json?.errors ?? [])[0]?.detail ?? '');
      console.log(`   ${isaret.padEnd(10)} ${ad.padEnd(32)} HTTP ${r.status}${detay}`);
    }
  }

  // Sürüm kaynağının TÜM ilişki adları — liste değil, kaynağın kendisi.
  const vR2 = await get('/v1/apps/' + appId + '/appStoreVersions?limit=1');
  const vId2 = vR2.json?.data?.[0]?.id;
  if (vId2) {
    const tam = await get('/v1/appStoreVersions/' + vId2);
    const rel = Object.keys(tam.json?.data?.relationships ?? {});
    console.log('\n═══ SÜRÜM KAYNAĞININ TÜM İLİŞKİLERİ (' + rel.length + ')');
    console.log('   ' + rel.join('\n   '));
  }

  // ═══ 🔴 IAP/ABONELİK BAŞKA BİR UÇTAN GİDİYOR  // ═══ 🔴 IAP/ABONELİK BAŞKA BİR UÇTAN GİDİYOR  // ═══ 🔴 IAP/ABONELİK BAŞKA BİR UÇTAN GİDİYOR — VARLIK YOKLAMASI ══════
  // Yukarıdaki yoklama kesin: `reviewSubmissionItems` IAP/abonelik
  // ilişkisi TAŞIMIYOR. Yani §4q'nun premisi (13 ürünü o uca iliştir)
  // Apple'ın desteklemediği bir şeydi.
  // Var olan uç 403 "GET_COLLECTION izinli değil" der (yani VARDIR);
  // olmayan uç 404 döner. Ayrım budur, yazma denemesi gerekmez.
  console.log('\n═══ ÜRÜN GÖNDERİM UÇLARI — VARLIK YOKLAMASI (salt okur)');
  for (const yol of [
    '/v1/inAppPurchaseSubmissions',
    '/v1/subscriptionSubmissions',
    '/v1/inAppPurchaseAppStoreReviewScreenshots',
    '/v1/appStoreVersionSubmissions',
  ]) {
    const r = await get(yol + '?limit=1');
    const kod = (r.json?.errors ?? [])[0]?.code ?? '';
    const detay = (r.json?.errors ?? [])[0]?.detail ?? '';
    const hukum = r.status === 404 ? '✕ YOK' : r.status === 403 ? '✅ VAR' : '· ' + r.status;
    console.log(`   ${hukum.padEnd(8)} ${yol.padEnd(48)} HTTP ${r.status} ${kod}`);
    if (detay) console.log(`            ${detay}`);
  }

  // Ve kalem kaynağının KENDİSİ doğrudan sorulur (liste ≠ kaynak).  // Ve kalem kaynağının KENDİSİ doğrudan sorulur (liste ≠ kaynak).  // Ve kalem kaynağının KENDİSİ doğrudan sorulur (liste ≠ kaynak).
  const ilkKalemli = hepsi.find(x => x.attributes.state === 'COMPLETE');
  if (ilkKalemli) {
    const l = await get('/v1/reviewSubmissions/' + ilkKalemli.id + '/items?limit=1');
    const kid = (l.json?.data ?? [])[0]?.id;
    if (kid) {
      const tek = await get('/v1/reviewSubmissionItems/' + kid);
      console.log('\n═══ TEK KALEM KAYNAĞI  (' + kid + ')  HTTP', tek.status);
      console.log(JSON.stringify(tek.json?.data ?? tek.json, null, 2).slice(0, 1800));
    }
  }

  console.log('\n═══ APPLE\'IN KULLANDIĞI İLİŞKİ ANAHTARLARI (gözlenen)');
  if (anahtarlar.size === 0) {
    console.log('  ⚠ HİÇBİRİ — geçmiş kalemlerin hiçbiri dolu ilişki döndürmedi.');
    console.log('  ⇒ Sözlük buradan türetilemez; `include` ile yeniden sorulmalı.');
  } else {
    [...anahtarlar.entries()]
      .sort((a, b) => b[1] - a[1])
      .forEach(([ad, n]) => console.log(`  ${ad.padEnd(32)} ${n} kez`));
  }
})();
