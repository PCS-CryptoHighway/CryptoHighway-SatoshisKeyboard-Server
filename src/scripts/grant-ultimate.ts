/**
 * Grant Ultimate ("Satoshi's Sword") subscription to one account, given by e-mail.
 * Idempotent — safe to re-run. Local-DB only (uses .env DATABASE_URL).
 *
 * Apple productId: com.cryptohighway.sub.ultimate
 * SubscriptionPlan.tierLevel: 4
 * Plan name (drives iOS card title): "Ultimate"
 *
 * Run: npx ts-node src/scripts/grant-ultimate.ts <email>
 *  or: GRANT_ULTIMATE_EMAIL=<email> npx ts-node src/scripts/grant-ultimate.ts
 */
import prisma from '../core/config/db';
import { PaymentProvider, SubscriptionStatus } from '@prisma/client';

const TARGET_EMAIL = (process.argv[2] ?? process.env.GRANT_ULTIMATE_EMAIL ?? '').trim();
const APPLE_PRODUCT_ID = 'com.cryptohighway.sub.ultimate';
const GOOGLE_PRODUCT_ID = 'com.cryptohighway.sub.ultimate';
const TIER_LEVEL = 4;
const PLAN_NAME = 'Ultimate';
const STORE_PRODUCT_ID = 'store-product-ultimate';
const PLAN_ID = 'subscription-ultimate-monthly';

async function main() {
  if (!TARGET_EMAIL) {
    throw new Error('Target e-mail missing: pass it as the first argument or set GRANT_ULTIMATE_EMAIL');
  }
  const user = await prisma.user.findUnique({
    where: { email: TARGET_EMAIL },
    select: { id: true, username: true, email: true },
  });
  if (!user) throw new Error(`User not found for ${TARGET_EMAIL}`);
  console.log(`User: ${user.username} (${user.id})`);

  const role = await prisma.role.findFirst({ where: { name: 'USER' } });
  if (!role) throw new Error('Role "USER" not found — seed roles first');

  const storeProduct = await prisma.storeProduct.upsert({
    where: { appleProductId: APPLE_PRODUCT_ID },
    update: {},
    create: {
      id: STORE_PRODUCT_ID,
      appleProductId: APPLE_PRODUCT_ID,
      googleProductId: GOOGLE_PRODUCT_ID,
      productType: 'SUBSCRIPTION',
      managementName: "ULTIMATE - Satoshi's Sword",
      status: 'ACTIVE',
      priceTier: 'TIER_44',
      defaultPrice: 44.99,
      defaultPriceCurrency: 'USD',
    },
  });
  console.log(`StoreProduct: ${storeProduct.id}`);

  const plan = await prisma.subscriptionPlan.upsert({
    where: { id: PLAN_ID },
    update: {
      name: PLAN_NAME,
      tierLevel: TIER_LEVEL,
      storeProductId: storeProduct.id,
      roleToAssignId: role.id,
    },
    create: {
      id: PLAN_ID,
      name: PLAN_NAME,
      duration: 'MONTHLY',
      tierLevel: TIER_LEVEL,
      storeProductId: storeProduct.id,
      roleToAssignId: role.id,
    },
  });
  console.log(`SubscriptionPlan: ${plan.id} (tier ${plan.tierLevel})`);

  // Cancel any pre-existing ACTIVE subscriptions on this user to avoid
  // the "active subscription" picker grabbing the wrong tier.
  await prisma.userSubscription.updateMany({
    where: { userId: user.id, status: SubscriptionStatus.ACTIVE },
    data: { status: SubscriptionStatus.CANCELED, cancelledAt: new Date() },
  });

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 30);

  const sub = await prisma.userSubscription.create({
    data: {
      userId: user.id,
      subscriptionPlanId: plan.id,
      storeProductId: storeProduct.id,
      // null originalTransactionId → iOS treats this as Early Adopter grant.
      // Card will show "gift.fill" chip with "Early Adopter" label.
      originalTransactionId: null,
      latestTransactionId: null,
      platform: PaymentProvider.APPLE,
      status: SubscriptionStatus.ACTIVE,
      startsAt: new Date(),
      expiresAt,
      isAutoRenewing: true,
    },
    include: { subscriptionPlan: true },
  });
  console.log(`UserSubscription: ${sub.id}  expires ${sub.expiresAt?.toISOString()}`);

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    update: {},
    create: { userId: user.id, roleId: role.id },
  });

  console.log("\nDONE — Ultimate (Satoshi's Sword) granted.");
  console.log('Open Terminal tab → Premium tab to see the takeover card.');
}

main()
  .catch(e => { console.error('ERROR:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
