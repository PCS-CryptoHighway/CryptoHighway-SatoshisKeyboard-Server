/**
 * Diag — SubscriptionPlan + StoreProduct durumu.
 *
 * Reviewer setup'ta "basicPlanMissing" yüzünden Basic sub backfill
 * yapılamıyordu. Bu script DB'deki gerçeği gösterir:
 *   - Kaç SubscriptionPlan row var, hangileri storeProduct'a bağlı, hangileri null
 *   - 'com.cryptohighway.sub.basic' appleProductId'li StoreProduct var mı
 *   - Bağlama doğru mu
 *
 * Kullanım:
 *   npx ts-node --transpile-only src/scripts/diag-subscription-plans.ts
 *
 * --fix flag verildiğinde, name'i "Basic Monthly" olan plan'ın
 * storeProductId'sini com.cryptohighway.sub.basic'e bağlar (idempotent).
 */

import './_bootstrap';
import prisma from '../core/config/db';

const APPLY_FIX = process.argv.includes('--fix');

async function main() {
  console.log('\n=== StoreProduct (subscription tipleri) ===');
  const storeProducts = await prisma.storeProduct.findMany({
    where: { productType: 'SUBSCRIPTION' },
  });
  for (const sp of storeProducts) {
    console.log(`  ${sp.id.padEnd(22)} ${sp.appleProductId.padEnd(40)} ${sp.managementName ?? ''}`);
  }
  console.log(`  TOPLAM: ${storeProducts.length}`);

  console.log('\n=== SubscriptionPlan ===');
  const plans = await prisma.subscriptionPlan.findMany({ include: { storeProduct: true } });
  for (const p of plans) {
    const tag = p.storeProduct?.appleProductId ?? 'NULL (UNLINKED)';
    console.log(`  ${p.id.padEnd(26)} ${p.name.padEnd(20)} tier=${p.tierLevel} → ${tag}`);
  }
  console.log(`  TOPLAM: ${plans.length}`);

  console.log("\n=== Backfill lookup test (com.cryptohighway.sub.basic) ===");
  const basicPlan = await prisma.subscriptionPlan.findFirst({
    where: { storeProduct: { appleProductId: 'com.cryptohighway.sub.basic' } },
  });
  if (basicPlan) {
    console.log(`  ✅ Basic plan bulundu: id=${basicPlan.id}, name="${basicPlan.name}"`);
  } else {
    console.log('  ❌ Basic plan bulunamadı — reviewer backfill başarısız oluyor');
  }

  if (APPLY_FIX) {
    console.log('\n=== --fix flag verildi, eksik storeProductId yamaları uygulanıyor ===');
    const basicStoreProduct = await prisma.storeProduct.findFirst({
      where: { appleProductId: 'com.cryptohighway.sub.basic' },
    });
    if (!basicStoreProduct) {
      console.log('  ❌ StoreProduct yok, önce seedStoreProducts çalıştır. Fix atlandı.');
    } else {
      const orphans = await prisma.subscriptionPlan.findMany({
        where: { storeProductId: null, name: { contains: 'Basic' } },
      });
      console.log(`  Bağlanmamış Basic-isimli plan sayısı: ${orphans.length}`);
      for (const o of orphans) {
        await prisma.subscriptionPlan.update({
          where: { id: o.id },
          data: { storeProductId: basicStoreProduct.id },
        });
        console.log(`  🔗 Updated ${o.id} → storeProductId=${basicStoreProduct.id}`);
      }
      // Premium/Pro/Ultimate için de aynı bağlamayı dene
      const tierMap: Record<string, string> = {
        Premium: 'com.cryptohighway.sub.premium',
        Pro: 'com.cryptohighway.sub.pro',
        Ultimate: 'com.cryptohighway.sub.ultimate',
      };
      for (const [tierName, appleProductId] of Object.entries(tierMap)) {
        const sp = await prisma.storeProduct.findFirst({ where: { appleProductId } });
        if (!sp) continue;
        const planOrphans = await prisma.subscriptionPlan.findMany({
          where: { storeProductId: null, name: { contains: tierName } },
        });
        for (const o of planOrphans) {
          await prisma.subscriptionPlan.update({
            where: { id: o.id },
            data: { storeProductId: sp.id },
          });
          console.log(`  🔗 Updated ${o.id} (${tierName}) → storeProductId=${sp.id}`);
        }
      }
    }
  } else {
    console.log("\n(Tip: sorun gözükürse `--fix` flag ile yeniden çalıştır → eksik storeProductId yamaları uygulanır)");
  }
}

main()
  .catch(e => {
    console.error('Diag failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
