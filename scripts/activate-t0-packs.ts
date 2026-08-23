/**
 * T0-1/2 AKTİVASYON — ASC ürünleri doğduktan SONRA tek komut.
 *
 * Ön-koşul (kullanıcı adımı): App Store Connect'te iki ürün "Ready to
 * Submit"/onaylı olmalı — docs/asc-product-metadata.md §9-10:
 *   - com.cryptohighway.pack.starter099        (Non-Consumable, Tier 1)
 *   - com.cryptohighway.pack.hpremium.s1 (Non-Consumable, Tier 2)
 *
 * Ne yapar (idempotent):
 *   1. İki PackDefinition için StoreProduct satırı upsert eder
 *      (kalkanın "satılabilir ürünü yok" ihlalini kapatır).
 *   2. PackDefinition.active=true yapar (ölü-buton D1 kapısı açılır,
 *      offers rail starter_099 kartı satmaya başlar).
 *   3. Vitrin denetimini yeniden koşar ve sonucu basar — hedef: 0 ihlal
 *      → /health "degraded"dan "ok"a döner.
 *
 * Çalıştırma (sunucuda repo kökünden):
 *   dry-run (varsayılan):  npx ts-node scripts/activate-t0-packs.ts
 *   gerçek:                ALLOW_ACTIVATE=1 npx ts-node scripts/activate-t0-packs.ts
 *
 * ASC ürünleri YOKKEN çalıştırma: buton canlanır ama StoreKit ürünü
 * bulamaz — "Pack not found or inactive" sınıfının ikizi doğar. Sıra:
 * önce ASC, sonra bu script.
 */
import prisma from '../src/core/config/db';
import { runStorefrontAudit } from '../src/features/purchase/storefront-guard';

// 2026-08-13 — SEZON 2 EKLENDİ. Sebep: Sezon 1'in premium'u "kimse
// istemedi" diye değil, SATILAMADIĞI için 0 sattı. Sezon 2 aynı yola
// giriyordu (sezon SCHEDULED, premiumPackKey dolu, PackDefinition YOK).
// Anahtar burada durursa 19 Ağustos'ta kimsenin hatırlaması gerekmez:
// tek komut üçünü birden denetler ve kalkan ASC hazır değilse ihlali görür.
// 2026-08-23 — SEZON 3 EKLENDİ, ve bu kez liste bir NÖBETLE çivili.
// Sezon 2 eklenirken yukarıdaki yorum "anahtar burada durursa kimsenin
// hatırlaması gerekmez" diyordu. Sezon 3'te hatırlanmadı: ürün ASC'de
// yaratıldı, paket tohumlandı, ve bu liste GÜNCELLENMEDİ — yani "tek
// komut üçünü denetler" cümlesi dördüncü sezonda sessizce yanlışa döndü.
// Bir listenin kendini güncellemesini UMMAK bir mekanizma değildir;
// `tests/store-product/sezon-aktivasyon-kapsami.test.ts` artık her
// `<code>__premium_pass` paketinin burada olmasını ŞART koşuyor.
const TARGET_KEYS = [
  'starter_099',
  'season_launch_1__premium_pass',
  'season_2__premium_pass',
  'season_3__premium_pass',
];
const PRICE_TIER: Record<string, string> = {
  starter_099: '1',
  season_launch_1__premium_pass: '2',
  season_2__premium_pass: '2',
  season_3__premium_pass: '2',
};

async function main() {
  const execute = process.env.ALLOW_ACTIVATE === '1';
  console.log(execute ? '== GERÇEK KOŞUM ==' : '== DRY-RUN (ALLOW_ACTIVATE=1 ile gerçek) ==');

  for (const key of TARGET_KEYS) {
    const pack = await prisma.packDefinition.findUnique({ where: { key } });
    if (!pack) {
      console.error(`!! PackDefinition yok: ${key} — durduruldu`);
      process.exit(1);
    }
    console.log(`\n[${key}] apple=${pack.appleProductId} price=$${pack.priceUsd} active=${pack.active}`);

    // 🔴 BİTMİŞ SEZONUN PASS'İ GERİ AÇILMAZ (2026-08-23, koşulmadan önce yakalandı).
    //
    // Bu liste sezon paketlerini KÖR biçimde açıyordu. Sezon 3 için koşmaya
    // hazırlanırken ön kontrol `season_launch_1__premium_pass` (ENDED sezon)
    // için de "[dry] active=true yapılacak" dedi — yani rutin bir aktivasyon,
    // BİTMİŞ bir sezonun pass'ini satılabilir hâle getirecekti.
    //
    // O paketin kapalılığı bir EKSİKLİK DEĞİL, bir KARAR: `season.service.ts`
    // birebir yazıyor — *"bitmiş sezonun paketi devirde `active: false`
    // yapılır"*. iOS tarafı `premiumPurchasable: !isArchived` ile korunuyor,
    // ama koruma TEK KATMAN olamaz: paket açılırsa StoreKit kataloğunda
    // satılabilir bir ürün doğar ve arşiv sezonun şeridi idempotent grant
    // yüzünden hiçbir şey teslim etmez — oyuncu öder, karşılığında hiçbir şey
    // almaz. Bu, `hpremium` ailesinde bir kez yaşanmış Consumable hatasının
    // aynı sınıfı.
    //
    // Kural: `<code>__premium_pass` paketleri YALNIZ sezonu ENDED değilken
    // açılır. Ölçülemezse açılmaz — sessizce geçmek yanlış yöne düşmektir.
    const sezonEki = key.match(/^(.+)__premium_pass$/);
    if (sezonEki) {
      const sezon = await prisma.seasonDefinition.findUnique({
        where: { code: sezonEki[1] },
        select: { status: true, endsAt: true },
      });
      if (!sezon) {
        console.error(`  🔴 ÖLÇÜLEMEDİ: '${sezonEki[1]}' sezonu yok — atlanıyor (körlemesine açılmaz).`);
        continue;
      }
      if (sezon.status === 'ENDED') {
        console.log(`  ⏭  ATLANDI: sezon ENDED (${sezon.endsAt.toISOString()}) — bitmiş şerit satılamaz.`);
        continue;
      }
      console.log(`  · sezon durumu ${sezon.status} — açılabilir`);
    }

    const existingSp = await prisma.storeProduct.findUnique({
      where: { appleProductId: pack.appleProductId },
    });
    if (existingSp) {
      console.log(`  StoreProduct zaten var (${existingSp.status}) — dokunulmayacak`);
    } else if (execute) {
      const sp = await prisma.storeProduct.create({
        data: {
          appleProductId: pack.appleProductId,
          googleProductId: pack.googleProductId,
          productType: 'NON_CONSUMABLE',
          status: 'ACTIVE',
          priceTier: PRICE_TIER[key],
          defaultPrice: pack.priceUsd,
          managementName: pack.name,
        },
      });
      console.log(`  StoreProduct yaratıldı: ${sp.id}`);
    } else {
      console.log(`  [dry] StoreProduct yaratılacak (NON_CONSUMABLE, tier ${PRICE_TIER[key]}, $${pack.priceUsd})`);
    }

    if (pack.active) {
      console.log('  PackDefinition zaten aktif');
    } else if (execute) {
      await prisma.packDefinition.update({ where: { key }, data: { active: true } });
      console.log('  PackDefinition.active=true yapıldı');
    } else {
      console.log('  [dry] PackDefinition.active=true yapılacak');
    }
  }

  if (execute) {
    const audit = await runStorefrontAudit();
    console.log(`\n== VİTRİN DENETİMİ: ${audit.violations.length} ihlal ==`);
    for (const v of audit.violations) console.log(`   [${v.kind}] ${v.surface}/${v.id}: ${v.detail}`);
    if (audit.violations.length === 0) {
      console.log('HEDEF TAMAM — /health birkaç saniye içinde "ok" dönmeli.');
    }
  } else {
    console.log('\n[dry] gerçek koşumda vitrin denetimi yeniden koşulup ihlal sayısı basılacak');
  }
  await prisma.$disconnect();
}

main().catch(e => {
  console.error('HATA:', e);
  process.exit(1);
});
