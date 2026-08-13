/**
 * ASC GOLD ÜRÜN METİNLERİNİ GERÇEKLE HİZALA (2026-08-13).
 *
 * ═══ CANLI ÇELİŞKİ ═══════════════════════════════════════════════════════
 * App Store Connect'te `gold_tier2` ürünü **"5,000 Gold"** diyor.
 * Sunucu ise **7.500 Gold** teslim ediyor (K6 uygulandı, prod sorgusuyla
 * doğrulandı: `TopUp.amount = 7500`).
 *
 * Oyuncunun gördüğü: uygulama kartında 7.500 → Apple'ın ödeme onay
 * sayfasında "5,000 Gold". İki farklı sayı, güvenin en kırılgan olduğu
 * ekranda. Yön oyuncu lehine ama çelişki çelişkidir; ürün ADI miktarı
 * taşıyorsa miktar değiştiğinde ad da değişmek ZORUNDADIR.
 *
 * ═══ İKİNCİ EKSİK ════════════════════════════════════════════════════════
 * Üç Gold ürününün de YALNIZ `en-US` yerelleştirmesi var. Türk mağazasında
 * ürün adı ve açıklaması İngilizce görünüyor — oyunun kendi TR desteği
 * varken. `tr` yerelleştirmeleri eklenir.
 *
 * ═══ İDDİA EDİLMEYENLER ══════════════════════════════════════════════════
 * Açıklamalar merdivenin KENDİSİNDEN türeyen ölçülebilir cümleler taşır
 * ("1.000'lik pakete göre 1,5× kur"). Doğrulanamayan iddialar bilerek YOK:
 * "Popüler" (hangi paketin çok sattığına dair veri yok) ve "5x bonus"
 * (gerçek kur farkı 2,5×) bu turda vitrinden zaten söküldü.
 *
 * KULLANIM (Team Key gerekir — App Manager):
 *   ASC_KEY_ID=... ASC_ISSUER_ID=... npx tsx scripts/asc-sync-gold-metadata.ts
 *   ALLOW_WRITE=1 ASC_KEY_ID=... ASC_ISSUER_ID=... npx tsx scripts/asc-sync-gold-metadata.ts
 *
 * ⚠ APPLE SINIRI (ölçüldü, 409 ile öğrenildi): IAP yerelleştirmesinde
 * `description` EN FAZLA 45 KARAKTER, `name` en fazla 30. İlk denemede uzun
 * pazarlama metinleri yazıldı ve Apple hepsini
 * `ENTITY_ERROR.ATTRIBUTE.INVALID.TOO_LONG` ile reddetti. Uzun hukuki
 * cümleler (sanal içerik / gerçek paraya dönüştürülemez) zaten uygulamanın
 * disclaimer'ında ve mağaza açıklamasında yaşıyor; burada yeri yok.
 *
 * Idempotent: metin zaten doğruysa dokunmaz, `tr` zaten varsa güncellemez.
 */

import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const BUNDLE_ID = 'com.pcs.cryptohighway';

type Loc = { locale: string; name: string; description: string };
type Target = { productId: string; referenceName: string; localizations: Loc[] };

/** Kaynak: `src/seed/topup.seed.json` (canlı miktarlar) + `docs/asc-product-metadata.md`. */
const TARGETS: Target[] = [
  {
    productId: 'com.cryptohighway.gold_tier_1',
    referenceName: '1,000 GOLD',
    localizations: [
      {
        locale: 'en-US',
        name: '1,000 Gold',
        description: '1,000 in-game Gold for Forge upgrades.',
      },
      {
        locale: 'tr',
        name: '1.000 Gold',
        description: 'Forge yükseltmeleri için 1.000 Gold.',
      },
    ],
  },
  {
    // 🔴 ASIL DÜZELTME: 5.000 → 7.500 (sunucu bunu veriyor).
    productId: 'com.cryptohighway.gold_tier2',
    referenceName: '7,500 GOLD',
    localizations: [
      {
        locale: 'en-US',
        name: '7,500 Gold',
        description: '7,500 Gold — 1.5x the rate of 1,000.',
      },
      {
        locale: 'tr',
        name: '7.500 Gold',
        description: '7.500 Gold — 1.000\'liğe göre 1,5× kur.',
      },
    ],
  },
  {
    productId: 'com.cryptohighway.gold_tier3',
    referenceName: '25,000 GOLD',
    localizations: [
      {
        locale: 'en-US',
        name: '25,000 Gold',
        description: '25,000 Gold — best rate of the three.',
      },
      {
        locale: 'tr',
        name: '25.000 Gold',
        description: '25.000 Gold — üç paketin en iyi kuru.',
      },
    ],
  },
];

function token(): string {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    console.error('🔴 ASC_KEY_ID / ASC_ISSUER_ID gerekli (Team Key, App Manager).');
    process.exit(1);
  }
  const keyPath = path.resolve(
    process.cwd(),
    process.env.ASC_KEY_PATH ?? `secrets/AuthKey_${keyId}.p8`,
  );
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
  const app = apps.json.data.find((a: any) => a.attributes.bundleId === BUNDLE_ID);
  const iaps = await call(t, 'GET', `/v1/apps/${app.id}/inAppPurchasesV2?limit=200`);
  console.log(`MOD: ${write ? 'YAZMA' : 'DRY RUN'}\n`);

  for (const target of TARGETS) {
    const iap = iaps.json.data.find((p: any) => p.attributes.productId === target.productId);
    if (!iap) {
      console.log(`⚠  ${target.productId} — ASC'de YOK, atlandı`);
      continue;
    }
    console.log(`■ ${target.productId}`);

    // 1) Referans adı (ASC listesinde görünen ad)
    if (iap.attributes.name !== target.referenceName) {
      console.log(`   referans adı: ${JSON.stringify(iap.attributes.name)} → ${JSON.stringify(target.referenceName)}`);
      if (write) {
        const r = await call(t, 'PATCH', `/v2/inAppPurchases/${iap.id}`, {
          data: { type: 'inAppPurchases', id: iap.id, attributes: { name: target.referenceName } },
        });
        console.log(`   ${r.status === 200 ? '✅' : '🔴'} referans adı (${r.status})`);
      }
    } else {
      console.log('   referans adı: zaten doğru');
    }

    // 2) Yerelleştirmeler
    const locs = await call(t, 'GET', `/v2/inAppPurchases/${iap.id}/inAppPurchaseLocalizations?limit=20`);
    const have = new Map<string, any>(
      (locs.json?.data ?? []).map((l: any) => [l.attributes.locale, l]),
    );

    for (const loc of target.localizations) {
      const existing = have.get(loc.locale);
      if (!existing) {
        console.log(`   + ${loc.locale} yerelleştirmesi EKLENECEK`);
        if (write) {
          const r = await call(t, 'POST', '/v1/inAppPurchaseLocalizations', {
            data: {
              type: 'inAppPurchaseLocalizations',
              attributes: { locale: loc.locale, name: loc.name, description: loc.description },
              relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: iap.id } } },
            },
          });
          console.log(`   ${r.status === 201 ? '✅' : '🔴'} ${loc.locale} eklendi (${r.status})` +
            (r.status !== 201 ? ' ' + JSON.stringify(r.json).slice(0, 220) : ''));
        }
        continue;
      }
      const same =
        existing.attributes.name === loc.name && existing.attributes.description === loc.description;
      if (same) {
        console.log(`   ${loc.locale}: zaten doğru`);
        continue;
      }
      console.log(`   ~ ${loc.locale}: ${JSON.stringify(existing.attributes.name)} → ${JSON.stringify(loc.name)}`);
      if (write) {
        const r = await call(t, 'PATCH', `/v1/inAppPurchaseLocalizations/${existing.id}`, {
          data: {
            type: 'inAppPurchaseLocalizations',
            id: existing.id,
            attributes: { name: loc.name, description: loc.description },
          },
        });
        console.log(`   ${r.status === 200 ? '✅' : '🔴'} ${loc.locale} güncellendi (${r.status})` +
          (r.status !== 200 ? ' ' + JSON.stringify(r.json).slice(0, 220) : ''));
      }
    }
  }

  if (!write) console.log('\nDRY RUN bitti. Yazmak için ALLOW_WRITE=1 ekle.');
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
