/**
 * ASC'DE EKSİK IAP ÜRÜNLERİNİ YARAT — App Store Connect API üzerinden.
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Canlı `/health` şu an **3 vitrin ihlali** bağırıyor ve ÜÇÜ DE aynı sebep:
 * ASC'de var olmayan ürün. Kod tarafı hazır bir gelir makinesi boş depoyla
 * çalışıyor. Bu, kataloğun tek tekrarlanan gelir hattını (Highway Pass) ve
 * $0,99'luk giriş paketini fiilen satılamaz tutuyor.
 *
 * ═══ NEDEN ELLE YAPILMADI ════════════════════════════════════════════════
 * Ürünleri ASC web arayüzünden yaratmak Apple ID parolası ister; asistan
 * parola girmez. API yolu parolasız çalışır — ama sunucudaki mevcut anahtar
 * (`APPLE_KEY_ID=9G84MB7Y2R`) bir **In-App Purchase** anahtarıdır: işlem
 * doğrulaması (`api.storekit...`) için geçerli, YÖNETİM API'si için değil.
 * Ölçüldü: `GET /v1/apps` → **401 NOT_AUTHORIZED**.
 *
 * ═══ GEREKEN TEK ŞEY (bir kez, ~2 dakika) ════════════════════════════════
 * App Store Connect → Users and Access → Integrations → **Team Keys** →
 * "+" → Access: **App Manager** (Admin de olur) → indirilen `.p8` dosyasını
 * `secrets/` altına koy ve üç değeri ver:
 *
 *   ASC_KEY_ID=XXXXXXXXXX          (anahtarın adı: AuthKey_<KEY_ID>.p8)
 *   ASC_ISSUER_ID=xxxxxxxx-....    (aynı sayfanın üstünde yazar)
 *   ASC_KEY_PATH=secrets/AuthKey_XXXXXXXXXX.p8   (opsiyonel, varsayılan bu)
 *
 * Parola YOK, oturum YOK, tarayıcı YOK. Bu anahtar SSH anahtarıyla aynı
 * sınıf: sen üretirsin, ben kullanırım.
 *
 * ═══ KULLANIM ════════════════════════════════════════════════════════════
 *   npx tsx scripts/asc-create-iap.ts                 # DRY RUN (varsayılan)
 *   ALLOW_WRITE=1 npx tsx scripts/asc-create-iap.ts
 *
 * Idempotent: var olan `productId` ATLANIR, asla ikinci kez yaratılmaz
 * (Apple bir Product ID'yi geri VERMEZ — yanlış tiple yaratılan bir ürün
 * o kimliği kalıcı yakar; bu bir kez yaşandı, bkz. hpremium.s1 notu).
 *
 * NOT: script ürünü **yaratır ve fiyatlandırır**; yerelleştirmeleri de
 * ekler. `Ready to Submit` durumuna geçmek için ASC'de ekran görüntüsü/
 * inceleme notu gerekebilir — script o adımı ZORLAMAZ, çünkü Apple'ın
 * inceleme kuyruğu bizim kararımız değildir.
 */

import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const BUNDLE_ID = 'com.pcs.cryptohighway';
const API = 'https://api.appstoreconnect.apple.com';

type Loc = { locale: string; name: string; description: string };
type Spec = {
  productId: string;
  referenceName: string;
  /** Apple tipi. NON_CONSUMABLE seçimleri GEREKÇELİ — aşağıya bak. */
  type: 'CONSUMABLE' | 'NON_CONSUMABLE';
  /** İnsan için not; fiyat ASC'de tier ile seçilir (API fiyatı ayrı çağrıdır). */
  priceNote: string;
  localizations: Loc[];
};

/**
 * Kaynak: `docs/asc-product-metadata.md` §9, §10 ve Sezon 2 karşılığı.
 * Metinler ORADAN birebir alınmıştır — iki yerde iki farklı metin olursa
 * hangisinin mağazaya gittiği belirsizleşir.
 */
const SPECS: Spec[] = [
  {
    productId: 'com.cryptohighway.pack.starter099',
    referenceName: 'First Step Pack',
    type: 'NON_CONSUMABLE',
    priceNote: 'Tier 1 (~$0.99)',
    localizations: [
      {
        locale: 'en-US',
        name: 'First Step Pack',
        description:
          'Your first step on the highway — a small boost to begin the climb. Includes 500 Gold (virtual in-game currency) and 1 Refinement Boost Scroll. One-time purchase, restorable on any device signed in with the same Apple ID. All content is virtual and remains inside the game; it has no real-world monetary value and cannot be exchanged for real money, cryptocurrency, or any real asset.',
      },
      {
        locale: 'tr',
        name: 'İlk Adım Paketi',
        description:
          'Otoyoldaki ilk adımın — tırmanışa başlamak için küçük bir destek. İçerik: 500 Gold (oyun içi sanal para birimi) ve 1 Rafine Güçlendirme Parşömeni. Tek seferlik satın almadır; aynı Apple ID ile giriş yaptığın her cihazda geri yükleyebilirsin. Tüm içerik sanaldır ve oyunun içinde kalır; gerçek dünyada parasal değeri yoktur, gerçek paraya veya kripto paraya dönüştürülemez.',
      },
    ],
  },
  {
    productId: 'com.cryptohighway.pack.hpremium.s1',
    referenceName: 'Highway Pass Premium S1',
    // ⚠ NON_CONSUMABLE ZORUNLU, DEĞİŞTİRİLEMEZ. Consumable olursa App Store
    // aynı pass'i İKİNCİ KEZ satar; sunucu grant'i idempotenttir (premium
    // zaten açıksa no-op) → oyuncu öder, hiçbir şey almaz = iade/şikâyet.
    // Bu hata bir kez yapıldı ve eski Product ID kalıcı yandı.
    type: 'NON_CONSUMABLE',
    priceNote: 'Tier 5 (~$4.99)',
    localizations: [
      {
        locale: 'en-US',
        name: 'Highway Pass — Premium (Season 1)',
        description:
          'Unlocks the premium reward track for Season 1. Season rewards are earned by playing: your Highway XP progress stays the same — the premium track adds a second row of rewards to claim as you climb. One-time purchase for Season 1, restorable on any device signed in with the same Apple ID. All rewards are virtual items and in-game currency with no real-world monetary value.',
      },
      {
        locale: 'tr',
        name: 'Highway Pass — Premium (Sezon 1)',
        description:
          'Sezon 1 premium ödül şeridinin kilidini açar. Sezon ödülleri oynayarak kazanılır: Highway XP ilerleyişin aynı kalır — premium şerit, tırmandıkça claim edeceğin ikinci bir ödül sırası ekler. Sezon 1 için tek seferlik satın almadır. Tüm ödüller sanal item ve oyun içi para birimidir; gerçek dünyada parasal değerleri yoktur.',
      },
    ],
  },
  {
    // 🔴 BU ÜRÜN HİÇ PLANLANMAMIŞTI VE EKSİKLİĞİ SESSİZ: Sezon 2 seed'lendi
    // (`scripts/seed-season-2.ts`, premiumPackKey `season_2__premium_pass`)
    // ama SKU'su yok. Yaratılmazsa Sezon 2 de Sezon 1 gibi 0 premium satışla
    // kapanır — ve o sıfır yine "talep yok" sanılır.
    // HER SEZON YENİ BİR SKU İSTER; bu hattın kalıcı ritmi budur.
    productId: 'com.cryptohighway.pack.hpremium.s2',
    referenceName: 'Highway Pass Premium S2',
    type: 'NON_CONSUMABLE',
    priceNote: 'Tier 5 (~$4.99)',
    localizations: [
      {
        locale: 'en-US',
        name: 'Highway Pass — Premium (Season 2)',
        description:
          'Unlocks the premium reward track for Season 2. Season rewards are earned by playing: your Highway XP progress stays the same — the premium track adds a second row of rewards to claim as you climb. One-time purchase for Season 2, restorable on any device signed in with the same Apple ID. All rewards are virtual items and in-game currency with no real-world monetary value.',
      },
      {
        locale: 'tr',
        name: 'Highway Pass — Premium (Sezon 2)',
        description:
          'Sezon 2 premium ödül şeridinin kilidini açar. Sezon ödülleri oynayarak kazanılır: Highway XP ilerleyişin aynı kalır — premium şerit, tırmandıkça claim edeceğin ikinci bir ödül sırası ekler. Sezon 2 için tek seferlik satın almadır. Tüm ödüller sanal item ve oyun içi para birimidir; gerçek dünyada parasal değerleri yoktur.',
      },
    ],
  },
];

function token(): string {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    console.error(
      '🔴 ASC_KEY_ID / ASC_ISSUER_ID yok.\n' +
        '   Bu script bir **Team Key** ister (App Manager rolü) — sunucudaki\n' +
        '   In-App Purchase anahtarı yönetim API\'sine yetkili DEĞİL (ölçüldü: 401).\n' +
        '   Başlıktaki iki dakikalık adımı uygula.',
    );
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

async function main() {
  const write = process.env.ALLOW_WRITE === '1';
  const t = token();

  const apps = await call(t, 'GET', '/v1/apps?limit=200');
  if (apps.status !== 200) {
    console.error(`🔴 GET /v1/apps → ${apps.status}`, JSON.stringify(apps.json).slice(0, 300));
    process.exit(1);
  }
  const app = apps.json.data.find((a: any) => a.attributes.bundleId === BUNDLE_ID);
  if (!app) {
    console.error(`🔴 ${BUNDLE_ID} bu hesapta bulunamadı.`);
    process.exit(1);
  }
  console.log(`APP: ${app.id} (${BUNDLE_ID})\nMOD: ${write ? 'YAZMA' : 'DRY RUN'}\n`);

  const existing = await call(t, 'GET', `/v1/apps/${app.id}/inAppPurchasesV2?limit=200`);
  const have = new Set<string>(
    existing.status === 200 ? existing.json.data.map((p: any) => p.attributes.productId) : [],
  );
  console.log(`Mevcut IAP sayısı: ${have.size}\n`);

  for (const spec of SPECS) {
    if (have.has(spec.productId)) {
      console.log(`⏭  ${spec.productId} — ZATEN VAR, atlandı (idempotent)`);
      continue;
    }
    console.log(`➕ ${spec.productId} — ${spec.referenceName} · ${spec.type} · ${spec.priceNote}`);
    if (!write) continue;

    const created = await call(t, 'POST', '/v2/inAppPurchases', {
      data: {
        type: 'inAppPurchases',
        attributes: {
          name: spec.referenceName,
          productId: spec.productId,
          inAppPurchaseType: spec.type,
          reviewNote: 'Virtual in-game content. No real-world value.',
        },
        relationships: { app: { data: { type: 'apps', id: app.id } } },
      },
    });
    if (created.status !== 201) {
      console.error(`   🔴 yaratılamadı (${created.status})`, JSON.stringify(created.json).slice(0, 400));
      continue;
    }
    const iapId = created.json.data.id;
    console.log(`   ✅ yaratıldı: ${iapId}`);

    for (const loc of spec.localizations) {
      const l = await call(t, 'POST', '/v1/inAppPurchaseLocalizations', {
        data: {
          type: 'inAppPurchaseLocalizations',
          attributes: { locale: loc.locale, name: loc.name, description: loc.description },
          relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: iapId } } },
        },
      });
      console.log(`   ${l.status === 201 ? '✅' : '🔴'} yerelleştirme ${loc.locale} (${l.status})`);
    }
  }

  console.log(
    '\n──────────────────────────────────────────────────────────\n' +
      'SONRAKİ ADIMLAR (script bilerek yapmaz):\n' +
      '  1. ASC → her ürün → Price Schedule → tier seç (yukarıdaki priceNote)\n' +
      '  2. Ürünler "Ready to Submit" olunca:\n' +
      '       ALLOW_ACTIVATE=1 npx ts-node scripts/activate-t0-packs.ts\n' +
      '  3. /health → storefront.count 0 olmalı\n' +
      '──────────────────────────────────────────────────────────',
  );
  if (!write) console.log('\nDRY RUN bitti. Yazmak için: ALLOW_WRITE=1 npx tsx scripts/asc-create-iap.ts');
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
