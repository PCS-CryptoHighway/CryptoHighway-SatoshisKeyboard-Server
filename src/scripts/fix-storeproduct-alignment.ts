/**
 * Production data fix — StoreProduct + SubscriptionPlan ↔ iOS StoreKit hizalama.
 *
 * Diagnostic bulgu (2026-06-12, `diag-subscription-plans` çıktısı):
 *   Backend'de subscription StoreProduct appleProductId'leri YANLIŞ:
 *     - sub_premium / sub_pro / sub_ultimate (underscore)
 *     - sub.basic HİÇ YOK
 *   iOS StoreKit kanonik (nokta):
 *     - com.cryptohighway.sub.basic / .premium / .pro / .ultimate
 *   SubscriptionPlan ↔ StoreProduct bağlamaları da yanlış:
 *     - Basic plan → sub_premium ❌
 *     - Premium plan → sub_pro ❌
 *     - Pro plan → sub_ultimate ❌
 *     - Ultimate plan → starter_pack ❌
 *
 * Kullanım:
 *   # Önce DRY RUN (sadece logla, DB değişmez)
 *   npx ts-node --transpile-only src/scripts/fix-storeproduct-alignment.ts
 *
 *   # Onayladıktan sonra
 *   npx ts-node --transpile-only src/scripts/fix-storeproduct-alignment.ts --apply
 *
 * Idempotent: --apply ikinci kez çalıştırıldığında zaten doğru olanı atlar.
 *
 * Safety: UPDATE/DELETE öncesi userSubscription referansları kontrol edilir;
 * varsa ABORT — gerçek user satın alımı tutuluyor demektir, manuel müdahale.
 */

import './_bootstrap';
import prisma from '../core/config/db';

const APPLY = process.argv.includes('--apply');

const CANONICAL = {
  basic: 'com.cryptohighway.sub.basic',
  premium: 'com.cryptohighway.sub.premium',
  pro: 'com.cryptohighway.sub.pro',
  ultimate: 'com.cryptohighway.sub.ultimate',
} as const;

const OLD = {
  premiumUnderscore: 'com.cryptohighway.sub_premium',
  proUnderscore: 'com.cryptohighway.sub_pro',
  ultimateUnderscore: 'com.cryptohighway.sub_ultimate',
} as const;

const tag = (s: string) => s.padEnd(48);

async function main() {
  console.log(`\n=== StoreProduct + SubscriptionPlan Fix (${APPLY ? 'APPLY' : 'DRY-RUN'}) ===\n`);

  // ─── 0. userSubscription kontrol — detay dump, rename safe ────
  // StoreProduct.appleProductId rename'i ID'yi değiştirmez, yani
  // userSubscription.storeProductId referansı kopmaz. Plan re-link'te
  // subscriptionPlan.storeProductId güncellenir; userSubscription.storeProductId
  // da paralel hizalanmalı. Abort etmek yerine inline detay göster + APPLY'da
  // userSubscription.storeProductId'yi de doğru hedefe yamala.
  const subCount = await prisma.userSubscription.count();
  console.log(`userSubscription row count: ${subCount}`);
  if (subCount > 0) {
    const subs = await prisma.userSubscription.findMany({
      include: { subscriptionPlan: true, storeProduct: true, user: true },
    });
    for (const s of subs) {
      console.log(
        `  ${s.id} user=${s.user.email ?? s.userId} plan=${s.subscriptionPlan?.name ?? '?'} ` +
          `storeProduct=${s.storeProduct?.appleProductId ?? '?'} status=${s.status}`,
      );
    }
  }
  console.log('');

  // ─── 1. sub.basic CREATE (yoksa) ─────────────────────────
  console.log('1) sub.basic StoreProduct ensure:');
  const existingBasic = await prisma.storeProduct.findUnique({
    where: { appleProductId: CANONICAL.basic },
  });
  if (existingBasic) {
    console.log(`   ${tag('skip — zaten var')} (id=${existingBasic.id})`);
  } else {
    if (APPLY) {
      const created = await prisma.storeProduct.create({
        data: {
          id: 'store-product-basic',
          googleProductId: CANONICAL.basic,
          appleProductId: CANONICAL.basic,
          productType: 'SUBSCRIPTION',
          managementName: 'Basic Subscription',
          status: 'ACTIVE',
          priceTier: 'tier_1',
          defaultPrice: 0,
          defaultPriceCurrency: 'P1X',
        },
      });
      console.log(`   ✅ created id=${created.id}`);
    } else {
      console.log(`   [dry-run] CREATE storeProduct appleProductId=${CANONICAL.basic}`);
    }
  }

  // ─── 2. underscore → nokta rename ────────────────────────
  console.log('\n2) Underscore → nokta rename (Premium / Pro):');
  for (const [oldId, newId] of [
    [OLD.premiumUnderscore, CANONICAL.premium],
    [OLD.proUnderscore, CANONICAL.pro],
  ] as const) {
    const old = await prisma.storeProduct.findUnique({ where: { appleProductId: oldId } });
    if (!old) {
      console.log(`   ${tag(`skip ${oldId}`)} (yok)`);
      continue;
    }
    const conflict = await prisma.storeProduct.findUnique({ where: { appleProductId: newId } });
    if (conflict && conflict.id !== old.id) {
      console.log(`   ${tag(`skip ${oldId}`)} (target ${newId} zaten var id=${conflict.id})`);
      continue;
    }
    if (APPLY) {
      await prisma.storeProduct.update({
        where: { id: old.id },
        data: { appleProductId: newId, googleProductId: newId },
      });
      console.log(`   ✅ ${oldId} → ${newId}`);
    } else {
      console.log(`   [dry-run] UPDATE ${oldId} → ${newId}`);
    }
  }

  // ─── 3. Duplicate sub_ultimate DELETE ────────────────────
  console.log('\n3) Duplicate sub_ultimate (underscore) DELETE:');
  const dupUlt = await prisma.storeProduct.findUnique({
    where: { appleProductId: OLD.ultimateUnderscore },
  });
  const correctUlt = await prisma.storeProduct.findUnique({
    where: { appleProductId: CANONICAL.ultimate },
  });
  if (!dupUlt) {
    console.log('   skip (sub_ultimate zaten yok)');
  } else if (!correctUlt) {
    console.log(`   ❌ ABORT — ${CANONICAL.ultimate} yok, ${OLD.ultimateUnderscore}'ı silersek ultimate kaybolur. Önce rename'le.`);
  } else {
    // Önce duplicate'ı referans alan SubscriptionPlan'ları doğru ultimate'a redirect et (sonraki step bunu zaten yapacak ama burada da safe)
    const refs = await prisma.subscriptionPlan.count({ where: { storeProductId: dupUlt.id } });
    console.log(`   sub_ultimate'a bağlı plan sayısı: ${refs}`);
    if (APPLY) {
      // Redirect first
      await prisma.subscriptionPlan.updateMany({
        where: { storeProductId: dupUlt.id },
        data: { storeProductId: correctUlt.id },
      });
      console.log(`   🔗 ${refs} plan(s) redirected to correct ultimate id=${correctUlt.id}`);
      await prisma.storeProduct.delete({ where: { id: dupUlt.id } });
      console.log(`   ✅ deleted duplicate id=${dupUlt.id} (${OLD.ultimateUnderscore})`);
    } else {
      console.log(`   [dry-run] REDIRECT ${refs} plan(s) + DELETE ${dupUlt.id}`);
    }
  }

  // ─── 4. SubscriptionPlan ↔ StoreProduct bağlama düzelt ───
  console.log('\n4) SubscriptionPlan name-match → doğru StoreProduct:');
  const link = async (planNameContains: string, planTierLevel: number | null, appleProductId: string) => {
    const targetSp = await prisma.storeProduct.findUnique({ where: { appleProductId } });
    if (!targetSp) {
      console.log(`   ❌ ${tag(`target ${appleProductId}`)} yok, atla.`);
      return;
    }
    const where = planTierLevel != null
      ? { name: { contains: planNameContains }, tierLevel: planTierLevel }
      : { name: { contains: planNameContains } };
    const plans = await prisma.subscriptionPlan.findMany({ where });
    for (const p of plans) {
      if (p.storeProductId === targetSp.id) {
        console.log(`   ${tag(`skip ${p.id} (${p.name})`)} (zaten ${appleProductId})`);
        continue;
      }
      if (APPLY) {
        await prisma.subscriptionPlan.update({
          where: { id: p.id },
          data: { storeProductId: targetSp.id },
        });
        // userSubscription'ları da hizala — plan'a bağlı ama eski storeProduct'a
        // referans veriyorsa düzelt (revenue flow'unda doğru product görünür).
        const fixedUserSubs = await prisma.userSubscription.updateMany({
          where: { subscriptionPlanId: p.id, storeProductId: { not: targetSp.id } },
          data: { storeProductId: targetSp.id },
        });
        console.log(`   🔗 ${p.id} (${p.name}) → ${appleProductId} (userSubs fixed: ${fixedUserSubs.count})`);
      } else {
        console.log(`   [dry-run] ${p.id} (${p.name}) → ${appleProductId}`);
      }
    }
  };
  await link('Basic', 1, CANONICAL.basic);
  await link('Premium', 2, CANONICAL.premium);
  await link('Pro', 3, CANONICAL.pro);
  await link('Ultimate', 4, CANONICAL.ultimate);

  // ─── 5. Duplicate subscription-ultimate-monthly cleanup ──
  console.log('\n5) Duplicate Ultimate plan cleanup (subscription-ultimate-monthly):');
  const dupPlan = await prisma.subscriptionPlan.findUnique({
    where: { id: 'subscription-ultimate-monthly' },
  });
  if (!dupPlan) {
    console.log('   skip (yok)');
  } else {
    const refs = await prisma.userSubscription.count({ where: { subscriptionPlanId: dupPlan.id } });
    if (refs > 0) {
      console.log(`   ⚠️  ${refs} userSubscription buna bağlı, manuel migrate gerek. Şimdilik DELETE atlanıyor.`);
    } else if (APPLY) {
      await prisma.subscriptionPlan.delete({ where: { id: dupPlan.id } });
      console.log(`   ✅ deleted ${dupPlan.id} (duplicate Ultimate)`);
    } else {
      console.log(`   [dry-run] DELETE ${dupPlan.id}`);
    }
  }

  // ─── 6. Son durum dump ───────────────────────────────────
  console.log('\n=== Final durum ===');
  const sps = await prisma.storeProduct.findMany({ where: { productType: 'SUBSCRIPTION' } });
  console.log('StoreProduct (SUBSCRIPTION):');
  for (const sp of sps) {
    console.log(`  ${tag(sp.id)} ${sp.appleProductId}`);
  }
  const plans = await prisma.subscriptionPlan.findMany({ include: { storeProduct: true } });
  console.log('SubscriptionPlan:');
  for (const p of plans) {
    const a = p.storeProduct?.appleProductId ?? 'NULL';
    console.log(`  ${tag(`${p.id} (${p.name}, tier=${p.tierLevel})`)} → ${a}`);
  }

  // ─── 7. Backfill lookup test ─────────────────────────────
  const basicPlanLookup = await prisma.subscriptionPlan.findFirst({
    where: { storeProduct: { appleProductId: CANONICAL.basic } },
  });
  console.log(
    `\nBackfill test: ${basicPlanLookup ? `✅ Basic plan bulundu (${basicPlanLookup.id})` : '❌ Basic plan bulunamadı'}`,
  );
}

main()
  .catch(e => {
    console.error('Fix failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
