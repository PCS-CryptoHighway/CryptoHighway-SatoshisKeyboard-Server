/**
 * Production data fix — StoreProduct + SubscriptionPlan ↔ iOS StoreKit hizalama.
 *
 * V2 (2026-06-12): UNIQUE constraint (SubscriptionPlan.storeProductId bire-bir)
 * sorununu aşmak için CLEAN-SLATE re-link stratejisi: tüm sub plan'larının
 * storeProductId'sini önce NULL'a set et, sonra doğru target'a bağla. Postgres
 * default NULL allows multiple → conflict yok.
 *
 * Kullanım:
 *   npx ts-node --transpile-only src/scripts/fix-storeproduct-alignment.ts          # DRY-RUN
 *   npx ts-node --transpile-only src/scripts/fix-storeproduct-alignment.ts --apply  # APPLY
 *
 * Idempotent: kısmi state'ten devam edebilir.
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
  console.log(`\n=== StoreProduct + SubscriptionPlan Fix V2 (${APPLY ? 'APPLY' : 'DRY-RUN'}) ===\n`);

  // ─── 0. userSubscription detay ──────────────────────────
  const userSubs = await prisma.userSubscription.findMany({
    include: { subscriptionPlan: true, storeProduct: true, user: true },
  });
  console.log(`userSubscription row count: ${userSubs.length}`);
  for (const s of userSubs) {
    console.log(
      `  ${s.id} user=${s.user.email ?? s.userId} plan=${s.subscriptionPlan?.name ?? '?'} ` +
        `(${s.subscriptionPlanId}) sp=${s.storeProduct?.appleProductId ?? '?'} status=${s.status}`,
    );
  }
  console.log('');

  // ─── 1. sub.basic CREATE (idempotent) ────────────────────
  console.log('1) sub.basic StoreProduct ensure:');
  const existingBasic = await prisma.storeProduct.findUnique({
    where: { appleProductId: CANONICAL.basic },
  });
  if (existingBasic) {
    console.log(`   skip — zaten var id=${existingBasic.id}`);
  } else if (APPLY) {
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
    console.log(`   [dry-run] CREATE`);
  }

  // ─── 2. Underscore → nokta rename (idempotent) ───────────
  console.log('\n2) Underscore → nokta rename:');
  for (const [oldId, newId] of [
    [OLD.premiumUnderscore, CANONICAL.premium],
    [OLD.proUnderscore, CANONICAL.pro],
  ] as const) {
    const old = await prisma.storeProduct.findUnique({ where: { appleProductId: oldId } });
    if (!old) {
      console.log(`   ${tag(`skip ${oldId}`)} (yok)`);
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

  // ─── 3. CLEAN-SLATE: tüm sub plan storeProductId = null ──
  // UNIQUE constraint bypass: önce hepsini boşalt, sonra doğru hedefe bağla.
  console.log('\n3) CLEAN SLATE — tüm SubscriptionPlan.storeProductId = NULL:');
  const allPlans = await prisma.subscriptionPlan.findMany();
  if (APPLY) {
    const cleared = await prisma.subscriptionPlan.updateMany({
      where: { storeProductId: { not: null } },
      data: { storeProductId: null },
    });
    console.log(`   ✅ cleared ${cleared.count} plan(s) (${allPlans.length} total)`);
  } else {
    console.log(`   [dry-run] CLEAR ${allPlans.length} plan(s) storeProductId → NULL`);
  }

  // ─── 4. Plan re-link (canonical mapping) ─────────────────
  console.log('\n4) Re-link plans → canonical StoreProduct:');
  type Target = { contains: string; tierLevel: number; appleProductId: string; label: string };
  const targets: Target[] = [
    { contains: 'Basic', tierLevel: 1, appleProductId: CANONICAL.basic, label: 'Basic' },
    { contains: 'Premium', tierLevel: 2, appleProductId: CANONICAL.premium, label: 'Premium' },
    { contains: 'Pro', tierLevel: 3, appleProductId: CANONICAL.pro, label: 'Pro' },
    // Ultimate: aktif plan `subscription-ultimate` (Ultimate Monthly).
    // subscription-ultimate-monthly duplicate, adım 5'te migrate edilecek.
    { contains: 'Ultimate', tierLevel: 4, appleProductId: CANONICAL.ultimate, label: 'Ultimate' },
  ];

  for (const t of targets) {
    const targetSp = await prisma.storeProduct.findUnique({ where: { appleProductId: t.appleProductId } });
    if (!targetSp) {
      console.log(`   ❌ target ${t.appleProductId} yok, ${t.label} atlandı`);
      continue;
    }
    // Tier-based unique selection — duplicate'lar arasında 'monthly' suffix'siz
    // canonical id'yi tercih et (subscription-basic-monthly, subscription-premium,
    // subscription-pro, subscription-ultimate).
    const candidates = await prisma.subscriptionPlan.findMany({
      where: { name: { contains: t.contains }, tierLevel: t.tierLevel },
    });
    // canonical = subscription-{label.toLowerCase()} veya -basic-monthly
    const canonicalId =
      t.label === 'Basic'
        ? 'subscription-basic-monthly'
        : `subscription-${t.label.toLowerCase()}`;
    const canonical = candidates.find(c => c.id === canonicalId) ?? candidates[0];
    if (!canonical) {
      console.log(`   ⚠️  ${t.label}: hiç plan bulunamadı (name contains "${t.contains}", tier=${t.tierLevel})`);
      continue;
    }
    if (APPLY) {
      await prisma.subscriptionPlan.update({
        where: { id: canonical.id },
        data: { storeProductId: targetSp.id },
      });
      console.log(`   🔗 ${canonical.id} (${canonical.name}) → ${t.appleProductId}`);
    } else {
      console.log(`   [dry-run] LINK ${canonical.id} (${canonical.name}) → ${t.appleProductId}`);
    }
  }

  // ─── 5. Duplicate Ultimate plan: userSubscription migrate + DELETE ──
  console.log('\n5) Duplicate subscription-ultimate-monthly cleanup:');
  const dupPlan = await prisma.subscriptionPlan.findUnique({
    where: { id: 'subscription-ultimate-monthly' },
  });
  const targetPlan = await prisma.subscriptionPlan.findUnique({
    where: { id: 'subscription-ultimate' },
  });
  if (!dupPlan) {
    console.log('   skip — subscription-ultimate-monthly zaten yok');
  } else if (!targetPlan) {
    console.log('   ⚠️  subscription-ultimate plan'i yok, migrate atlandı.');
  } else {
    const refs = await prisma.userSubscription.count({ where: { subscriptionPlanId: dupPlan.id } });
    if (APPLY) {
      // Migrate userSubscription'ı subscription-ultimate'a (aynı tier 4, ekonomik denk)
      if (refs > 0) {
        const migrated = await prisma.userSubscription.updateMany({
          where: { subscriptionPlanId: dupPlan.id },
          data: { subscriptionPlanId: targetPlan.id },
        });
        console.log(`   🔄 ${migrated.count} userSubscription migrated subscription-ultimate-monthly → subscription-ultimate`);
      }
      await prisma.subscriptionPlan.delete({ where: { id: dupPlan.id } });
      console.log(`   ✅ deleted subscription-ultimate-monthly`);
    } else {
      console.log(`   [dry-run] MIGRATE ${refs} userSub + DELETE subscription-ultimate-monthly`);
    }
  }

  // ─── 6. Eski sub_ultimate (store-product-006) DELETE ─────
  console.log('\n6) Eski sub_ultimate (underscore) StoreProduct DELETE:');
  const dupSp = await prisma.storeProduct.findUnique({ where: { appleProductId: OLD.ultimateUnderscore } });
  if (!dupSp) {
    console.log('   skip — yok');
  } else {
    const refs = await prisma.subscriptionPlan.count({ where: { storeProductId: dupSp.id } });
    if (refs > 0) {
      console.log(`   ⚠️  hâlâ ${refs} plan bağlı, DELETE atlandı (inceleme gerek)`);
    } else if (APPLY) {
      await prisma.storeProduct.delete({ where: { id: dupSp.id } });
      console.log(`   ✅ deleted ${dupSp.id} (${OLD.ultimateUnderscore})`);
    } else {
      console.log(`   [dry-run] DELETE ${dupSp.id}`);
    }
  }

  // ─── 7. userSubscription.storeProductId hizala ───────────
  console.log('\n7) userSubscription.storeProductId hizala (plan üzerinden):');
  if (APPLY) {
    const subs = await prisma.userSubscription.findMany({ include: { subscriptionPlan: true } });
    for (const s of subs) {
      const planSpId = s.subscriptionPlan?.storeProductId;
      if (planSpId && s.storeProductId !== planSpId) {
        await prisma.userSubscription.update({ where: { id: s.id }, data: { storeProductId: planSpId } });
        console.log(`   🔗 ${s.id} → storeProductId=${planSpId}`);
      } else {
        console.log(`   skip ${s.id} (zaten doğru)`);
      }
    }
  } else {
    console.log('   [dry-run] check + align');
  }

  // ─── 8. Son durum dump + backfill lookup test ────────────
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
