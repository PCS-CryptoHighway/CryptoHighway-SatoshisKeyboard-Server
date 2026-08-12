/**
 * MONEY IN guardrail — StoreProduct.defaultPrice USD backfill'i.
 *
 *   npx tsx scripts/backfill-store-prices.ts
 *
 * Neden: spendVelocityFlag hesabı defaultPrice'a dayanır ama fiyatlar hiç
 * seed'lenmemişti (hepsi 0) → savunmasız-kullanıcı baskılaması FİİLEN
 * çalışmıyordu. Kaynak: docs/asc-product-metadata.md (App Store Connect
 * gerçek fiyatları). appleProductId→USD MUTLAK set — idempotent, rerun
 * güvenli (founder seed'in `update:{}` tuzağı yok).
 *
 * DİKKAT: dahili priceTier etiketi USD'ye eşlenemez (premium sub tier_2 =
 * $1.99 ama gold_tier2 = $4.99) — bu yüzden ürün-kimliği haritası şart.
 */

import prisma from '../src/core/config/db';
// 2026-08-12 — harita BURADAN ÇIKARILDI. Seeder de bu script de aynı listeye
// bakmak zorunda; iki ayrı kopya olduğu sürece ayrışmaları an meselesiydi ve
// prod'da bir kez ayrıştılar (fiyatı 0 olan aktif SKU). Tek gerçek kaynak:
import { USD_BY_APPLE_PRODUCT_ID } from '../src/features/store-product/catalog-prices.config';

async function main() {
  let updated = 0;
  for (const [appleProductId, usd] of Object.entries(USD_BY_APPLE_PRODUCT_ID)) {
    const res = await prisma.storeProduct.updateMany({
      where: { appleProductId },
      data: { defaultPrice: usd, defaultPriceCurrency: 'USD' },
    });
    if (res.count === 0) {
      console.warn(`UYARI: StoreProduct bulunamadı: ${appleProductId}`);
    }
    updated += res.count;
  }

  const rows = await prisma.storeProduct.findMany({
    where: { appleProductId: { in: Object.keys(USD_BY_APPLE_PRODUCT_ID) } },
    select: { appleProductId: true, defaultPrice: true, defaultPriceCurrency: true },
    orderBy: { appleProductId: 'asc' },
  });
  console.log(`Backfill tamam: ${updated} satır güncellendi.`);
  for (const r of rows) {
    console.log(`  ${r.appleProductId} → ${r.defaultPrice} ${r.defaultPriceCurrency}`);
  }
}

main()
  .catch(e => {
    console.error('BACKFILL HATASI:', e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit();
  });
