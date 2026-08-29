/**
 * 13 ÜRÜNÜ İNCELEME GÖNDERİMİNE İLİŞTİR — §4q'nun yürütücüsü.
 *
 *   ön kontrol (HİÇBİR ŞEY YAZMAZ, varsayılan):
 *     npm run kapi:ilistir
 *   gerçek koşum:
 *     ALLOW_WRITE=1 npm run kapi:ilistir
 *
 * ─────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (§4q, 2026-08-28 ölçümü · yürütme yetkisi 2026-08-29)
 *
 * Uygulama HİÇ yayınlanmadı ve yeni bir uygulamada IAP'ler ilk sürümle
 * BİRLİKTE incelenir. Bugün gönderimde 13 üründen 0'ı iliştirilmiş:
 * 1.2 onaylanırsa uygulama App Store'a çıkar ve **tek kuruş satılamaz.**
 * Ürünler ASC'de yeşil görünüyor (`READY_TO_SUBMIT` = *hazır ama
 * GÖNDERİLMEDİ*), sürüm incelemede, `/health` temiz — yanlışın şekli
 * doğrununkiyle aynı.
 *
 * ⚠ BEDELİ VAR VE GERİ ALINAMAZ: iliştirmek gönderimi incelemeden çıkarmayı
 * gerektirir ve KUYRUK SIRASINI SIFIRLAR (ölçülmüş: ~47 saat). Bu yüzden
 * script varsayılan olarak hiçbir şey yazmaz.
 *
 * 🔴 EN TEHLİKELİ PENCERE — ve neden böyle sıralandı:
 * İptal ile yeniden gönderim ARASINDA uygulama incelemede DEĞİLDİR. O
 * pencerede süreç ölürse sürüm gönderilmemiş kalır. Bu yüzden:
 *   · TÜM ön koşullar iptalden ÖNCE doğrulanır (13 ürün + sürüm + yetki),
 *   · her adım diske yazılır (kesinti-güvenlik),
 *   · bir adım düşerse script DURUR ve kalan adımların ASC UI reçetesini
 *     basar — yarım bırakıp sessizce çıkmaz.
 *
 * SIRA (ASC'nin izin verdiği tek yol):
 *   1. Aktif reviewSubmission  PATCH { canceled: true }
 *   2. Yeni reviewSubmission   POST  { platform, app }
 *   3. Her kalem               POST  reviewSubmissionItems  (sürüm + 13 ürün)
 *   4. Gönderim                PATCH { submitted: true }
 */
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const BUNDLE = 'com.pcs.cryptohighway';
/**
 * 🔴🔴 BU BETİK MÜHÜRLENDİ — ÇALIŞMIYOR VE İKİ KEZ ZARAR VERDİ (2026-08-29).
 *
 * Adım 1-2 çalışır (gönderimi İPTAL EDER, yenisini yaratır) ve adım 3'te
 * 14/14 kalem `409 · 'inAppPurchaseV2' is not a relationship` ile düşer.
 * Sonuç: uygulama incelemenin DIŞINDA kalır ve kuyruk sırası SIFIRLANIR
 * (~47 saat). Yani yarım kalması ZARARSIZ DEĞİL — pahalı.
 *
 * VE BU İKİ KEZ YAŞANDI, AYNI GÜN:
 *   03:30 — koşuldu, 14/14 düştü, kök neden ÖLÇÜLDÜ ve commit'lendi (e207d6a)
 *   16:43 — AYNI betik yeniden koşuldu, AYNI hata, bedel İKİNCİ KEZ ödendi
 * İkinci koşumun sebebi bilgi eksikliği değildi: `READER_RUNBOOK §4q` hâlâ
 * "artık tek komut, ön kontrolü geçti" diyordu. Kayıt düzeltilmemişti.
 *
 * ⇒ Kusur ikinci kez doğduysa ilk çözüm bir YORUMDU
 *   ([[feedback_hatirlamak_mekanizma_degil]]). Bu yüzden burada mühür bir
 *   yorum değil bir KAPI: betik yazma moduna GİRMEZ.
 *
 * NEDEN ÇALIŞAMAZ (ölçüldü, tahmin değil — `npm run kapi:sozluk`):
 *   `reviewSubmissionItems` yalnız 5 ilişki tanıyor ve hiçbiri ürün değil.
 *   `appStoreVersions`ın 12 ilişkisinin de hiçbiri ürün değil.
 *   Ürünlerin kendi uçları var ama Apple diyor ki (`npm run kapi:409`):
 *     FIRST_CONSUMABLE_MUST_BE_SUBMITTED_ON_VERSION
 *     "ilk ürünler bir sürümle AYNI ANDA gönderilmelidir"
 *   ve o gönderimi API ile kurmanın yolu YOK (10 aday ad denendi).
 *
 * DOĞRU ARAÇLAR:
 *   `npm run kapi:tamamla`  — gönderimi tamamlar, İPTAL ETMEZ
 *   `npm run kapi:engel`    — ürünlerde eksik var mı (salt-okur)
 *   `npm run kapi:409`      — Apple'ın tam hata gövdesi (salt-okur)
 * Ürünleri ilk incelemeye iliştirmek: ASC ARAYÜZÜ (READER_RUNBOOK §4q).
 */
const MUHURLU = true;

const ALLOW = process.env.ALLOW_WRITE === '1';
const GUNLUK = path.resolve(process.cwd(), 'scripts/.asc-ilistir-son-kosum.json');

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

const t = token();
const adimlar: Array<Record<string, unknown>> = [];

function kaydet(ad: string, veri: Record<string, unknown>) {
  adimlar.push({ ad, ...veri });
  fs.writeFileSync(GUNLUK, JSON.stringify({ adimlar }, null, 2));
}

async function istek(yontem: string, url: string, govde?: unknown) {
  const res = await fetch(API + url, {
    method: yontem,
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: govde ? JSON.stringify(govde) : undefined,
  });
  const metin = await res.text();
  let json: Record<string, any> = {};
  try {
    json = metin ? JSON.parse(metin) : {};
  } catch {
    /* boş gövde meşru (204) */
  }
  return { status: res.status, json, metin };
}
const get = (u: string) => istek('GET', u);

/** ASC hata gövdesini okunur tek satıra indirger. */
function hata(r: { status: number; json: Record<string, any>; metin: string }): string {
  const e = r.json?.errors?.[0];
  return e
    ? `HTTP ${r.status} · ${e.title} — ${e.detail ?? ''}`
    : `HTTP ${r.status} · ${r.metin.slice(0, 200)}`;
}

async function main(): Promise<void> {
  console.log(
    `═══ §4q · ÜRÜNLERİ GÖNDERİME İLİŞTİR — ${ALLOW ? '🔴 GERÇEK KOŞUM' : 'ÖN KONTROL (yazma YOK)'}\n`,
  );

  // ── ÖN KOŞULLAR — hepsi iptalden ÖNCE ────────────────────────────────
  const apps = await get('/v1/apps?limit=20');
  if (apps.status !== 200) {
    console.error(`🔴 apps okunamadı: ${hata(apps)}`);
    process.exit(2);
  }
  const app = (apps.json.data ?? []).find(
    (a: Record<string, any>) => a.attributes?.bundleId === BUNDLE,
  );
  if (!app) {
    console.error(`🔴 ${BUNDLE} bulunamadı.`);
    process.exit(2);
  }
  console.log(`APP        ${app.id}  ${BUNDLE}`);

  const vers = await get(
    `/v1/apps/${app.id}/appStoreVersions?limit=10&fields[appStoreVersions]=versionString,appStoreState,platform`,
  );
  const bekleyen = (vers.json.data ?? []).filter(
    (v: Record<string, any>) =>
      !['READY_FOR_SALE', 'REPLACED_BY_NEW_VERSION'].includes(v.attributes?.appStoreState),
  );
  for (const v of vers.json.data ?? []) {
    console.log(
      `VERSION    ${v.id}  ${String(v.attributes.versionString).padEnd(6)} ${v.attributes.appStoreState}  ${v.attributes.platform}`,
    );
  }
  if (bekleyen.length !== 1) {
    console.error(`🔴 Tam bir bekleyen sürüm gerekiyor; bulunan: ${bekleyen.length}. Elle bakılmalı.`);
    process.exit(2);
  }
  const surum = bekleyen[0];
  const platform = surum.attributes.platform ?? 'IOS';

  // 13 ürün: 9 IAP + 4 abonelik
  const iapRes = await get(
    `/v1/apps/${app.id}/inAppPurchasesV2?limit=200&fields[inAppPurchases]=name,productId,state`,
  );
  const iaps = (iapRes.json.data ?? []) as Array<Record<string, any>>;
  const grpRes = await get(`/v1/apps/${app.id}/subscriptionGroups?limit=50`);
  const subs: Array<Record<string, any>> = [];
  for (const g of grpRes.json.data ?? []) {
    const r = await get(
      `/v1/subscriptionGroups/${g.id}/subscriptions?limit=200&fields[subscriptions]=name,productId,state`,
    );
    subs.push(...((r.json.data ?? []) as Array<Record<string, any>>));
  }

  type Kalem = {
    tip: 'appStoreVersions' | 'inAppPurchaseV2' | 'subscription';
    veriTipi: string;
    id: string;
    ad: string;
    durum: string;
  };
  const kalemler: Kalem[] = [
    {
      tip: 'appStoreVersions',
      veriTipi: 'appStoreVersions',
      id: surum.id,
      ad: `sürüm ${surum.attributes.versionString}`,
      durum: surum.attributes.appStoreState,
    },
    ...iaps.map(i => ({
      tip: 'inAppPurchaseV2' as const,
      veriTipi: 'inAppPurchases',
      id: i.id as string,
      ad: i.attributes.productId as string,
      durum: i.attributes.state as string,
    })),
    ...subs.map(s => ({
      tip: 'subscription' as const,
      veriTipi: 'subscriptions',
      id: s.id as string,
      ad: s.attributes.productId as string,
      durum: s.attributes.state as string,
    })),
  ];

  console.log(`\nÜRÜNLER    IAP ${iaps.length} · abonelik ${subs.length} · TOPLAM ${iaps.length + subs.length}`);
  for (const k of kalemler) {
    console.log(`   ${k.tip.padEnd(18)} ${String(k.durum).padEnd(20)} ${k.ad}`);
  }

  // 🔴 VAKUM KORUMASI: eksik katalogla iptal etmek en kötü sonuçtur —
  // gönderim düşer, ürünler yine eklenmez.
  if (iaps.length + subs.length !== 13) {
    console.error(
      `\n🔴 13 ürün beklendi, ${iaps.length + subs.length} bulundu. İPTAL EDİLMEZ — önce katalog incelenmeli.`,
    );
    process.exit(2);
  }
  const hazirDegil = kalemler.filter(k => k.tip !== 'appStoreVersions' && k.durum !== 'READY_TO_SUBMIT');
  if (hazirDegil.length) {
    console.error(
      `\n🔴 ${hazirDegil.length} ürün READY_TO_SUBMIT değil: ${hazirDegil.map(k => `${k.ad}(${k.durum})`).join(', ')}`,
    );
    console.error('   İliştirme reddedilebilir; önce katalog düzeltilmeli. İPTAL EDİLMEZ.');
    process.exit(2);
  }

  // Aktif gönderim
  const subsRes = await get(`/v1/reviewSubmissions?filter[app]=${app.id}&limit=50`);
  const aktif = (subsRes.json.data ?? []).filter(
    (s: Record<string, any>) => s.attributes?.state !== 'COMPLETE',
  );
  console.log(`\nAKTİF GÖNDERİM: ${aktif.length}`);
  for (const s of aktif) {
    console.log(`   ${s.id}  state=${s.attributes.state}  submitted=${s.attributes.submitted}`);
  }
  if (aktif.length > 1) {
    console.error('🔴 Birden fazla aktif gönderim var — elle bakılmalı.');
    process.exit(2);
  }

  console.log('\n─── PLAN ───');
  if (aktif.length === 1) console.log(`1. PATCH /v1/reviewSubmissions/${aktif[0].id}  { canceled: true }`);
  console.log(`2. POST  /v1/reviewSubmissions  { platform: ${platform}, app: ${app.id} }`);
  console.log(`3. POST  /v1/reviewSubmissionItems × ${kalemler.length}  (sürüm + 13 ürün)`);
  console.log('4. PATCH /v1/reviewSubmissions/{yeni}  { submitted: true }');

  // 🔴 MÜHÜR KAPISI — yorum değil, KAPI. Bkz. dosya başlığı.
  if (MUHURLU && ALLOW) {
    console.error('\n🔴 BU BETİK MÜHÜRLÜ — ÇALIŞMIYOR VE İKİ KEZ ZARAR VERDİ.');
    console.error('   Adım 1-2 gönderimi İPTAL EDER, adım 3 her zaman düşer ⇒');
    console.error('   uygulama incelemenin DIŞINDA kalır ve kuyruk SIFIRLANIR (~47 saat).');
    console.error('   Ölçüm: `reviewSubmissionItems` ürün ilişkisi TAŞIMIYOR (10 ad denendi).');
    console.error('   Apple: FIRST_CONSUMABLE_MUST_BE_SUBMITTED_ON_VERSION.');
    console.error('\n   DOĞRUSU:  npm run kapi:tamamla   (iptal ETMEZ)');
    console.error('             npm run kapi:409       (Apple\'ın tam hatası)');
    console.error('   Ürün iliştirme: ASC ARAYÜZÜ — READER_RUNBOOK §4q');
    process.exit(2);
  }

  if (!ALLOW) {
    console.log('\n⚪ ÖN KONTROL — hiçbir şey yazılmadı. Yürütmek için: ALLOW_WRITE=1');
    console.log('   ⚠ Yürütüldüğünde kuyruk sırası SIFIRLANIR (~47 saat) ve bu geri alınamaz.');
    process.exit(0);
  }

  // ── YÜRÜTME ──────────────────────────────────────────────────────────
  console.log('\n🔴 YÜRÜTÜLÜYOR — her adım scripts/.asc-ilistir-son-kosum.json dosyasına yazılıyor.\n');

  if (aktif.length === 1) {
    const r = await istek('PATCH', `/v1/reviewSubmissions/${aktif[0].id}`, {
      data: { type: 'reviewSubmissions', id: aktif[0].id, attributes: { canceled: true } },
    });
    kaydet('iptal', { id: aktif[0].id, status: r.status });
    if (r.status >= 300) {
      console.error(`🔴 ADIM 1 DÜŞTÜ: ${hata(r)}`);
      console.error("   Gönderim HÂLÂ incelemede — hiçbir şey bozulmadı. ASC UI'dan devam edilebilir.");
      process.exit(2);
    }
    console.log(`✓ 1. gönderim incelemeden çıkarıldı (${aktif[0].id})`);

    // 🔴 EN TEHLİKELİ PENCEREYİ DARALT: iptal ASENKRONDUR. Durum
    // `CANCELING` → `COMPLETE` geçişi tamamlanmadan yeni gönderim
    // yaratmak 409 verir ve uygulama incelemede OLMADAN yarım kalırdı.
    // Koşulu ZAMANA değil DURUMA bağlıyoruz: eski gönderim kapanana kadar
    // sorulur ([[feedback_koruma_zamanlamaya_birakilmaz]] — bekleme bir
    // varsayım değil, ölçülen bir koşul olmalı).
    for (let deneme = 1; deneme <= 20; deneme++) {
      const d = await get(`/v1/reviewSubmissions/${aktif[0].id}`);
      const st = d.json?.data?.attributes?.state;
      if (st === 'COMPLETE') {
        console.log(`   · iptal tamamlandı (state=COMPLETE, ${deneme}. yoklama)`);
        break;
      }
      if (deneme === 20) {
        console.error(`🔴 İptal 20 yoklamada tamamlanmadı (son state=${st}).`);
        console.error('   ⚠ UYGULAMA ŞU AN İNCELEMEDE DEĞİL. ASC UI\'dan devam edilmeli.');
        process.exit(2);
      }
      await new Promise(r => setTimeout(r, 3000));
    }
  }

  const yeni = await istek('POST', '/v1/reviewSubmissions', {
    data: {
      type: 'reviewSubmissions',
      attributes: { platform },
      relationships: { app: { data: { type: 'apps', id: app.id } } },
    },
  });
  kaydet('yeni-gonderim', { status: yeni.status, id: yeni.json?.data?.id });
  if (yeni.status >= 300) {
    console.error(`🔴 ADIM 2 DÜŞTÜ: ${hata(yeni)}`);
    console.error('   ⚠ UYGULAMA ŞU AN İNCELEMEDE DEĞİL. ASC → 1.2 → ürünleri ekle → Submit for Review.');
    process.exit(2);
  }
  const yeniId = yeni.json.data.id as string;
  console.log(`✓ 2. yeni gönderim yaratıldı (${yeniId})`);

  const basarisiz: string[] = [];
  for (const k of kalemler) {
    const r = await istek('POST', '/v1/reviewSubmissionItems', {
      data: {
        type: 'reviewSubmissionItems',
        relationships: {
          reviewSubmission: { data: { type: 'reviewSubmissions', id: yeniId } },
          [k.tip]: { data: { type: k.veriTipi, id: k.id } },
        },
      },
    });
    if (r.status >= 300) {
      basarisiz.push(`${k.ad}: ${hata(r)}`);
      console.log(`   ✕ ${k.ad}`);
    } else {
      console.log(`   ✓ ${k.ad}`);
    }
  }
  kaydet('kalemler', { toplam: kalemler.length, basarisiz });
  if (basarisiz.length) {
    console.error(`\n🔴 ADIM 3'te ${basarisiz.length} kalem eklenemedi:`);
    basarisiz.forEach(b => console.error(`   · ${b}`));
    console.error("   ⚠ GÖNDERİLMEDİ. ASC UI'dan eksikleri ekleyip Submit for Review yapılmalı.");
    process.exit(2);
  }
  console.log(`✓ 3. ${kalemler.length} kalem iliştirildi`);

  const gonder = await istek('PATCH', `/v1/reviewSubmissions/${yeniId}`, {
    data: { type: 'reviewSubmissions', id: yeniId, attributes: { submitted: true } },
  });
  kaydet('gonder', { status: gonder.status });
  if (gonder.status >= 300) {
    console.error(`🔴 ADIM 4 DÜŞTÜ: ${hata(gonder)}`);
    console.error('   ⚠ Kalemler EKLİ ama GÖNDERİLMEDİ. ASC → Submit for Review yeterli.');
    process.exit(2);
  }
  console.log('✓ 4. gönderildi\n');
  console.log('✅ TAMAM — doğrulama:  npm run kapi:kapsam   (beklenen: 13/13 · exit 0)');
}

main().catch(e => {
  console.error('🔴 BEKLENMEYEN:', e);
  process.exit(2);
});
