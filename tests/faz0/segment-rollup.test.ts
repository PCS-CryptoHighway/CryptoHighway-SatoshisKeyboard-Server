import prisma from '../../src/core/config/db';
import { rollupUserSegments } from '../../src/features/analytics/segment.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * MONEY IN guardrail — spendVelocityFlag rollup'ının GERÇEK çalıştığının
 * kanıtı (önceden fiyat verisi 0 + PACK/abonelik hariçti → bayrak süstü).
 * Üç USD bacağı: TOPUP(defaultPrice) + PACK(priceUsd) + SUBSCRIPTION
 * (grant log; lifetime hariç) + 7 gün penceresi.
 */

const USER_HOT = 'segRollupHotUser00001'; // 7g içinde >=100 USD → flag true
const USER_COLD = 'segRollupColdUser0001'; // eski harcama → flag false
const USER_LIFE = 'segRollupLifeUser0001'; // yalnız lifetime grant → 0 USD

const DAY = 24 * 60 * 60 * 1000;

async function createUser(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  for (const u of [USER_HOT, USER_COLD, USER_LIFE]) await createUser(u);

  // ── Fiyatlı ürünler ────────────────────────────────────────────────
  const goldProduct = await prisma.storeProduct.create({
    data: {
      googleProductId: 'test.gold.60',
      appleProductId: 'test.gold.60',
      priceTier: 'tier_x',
      defaultPrice: 60,
      defaultPriceCurrency: 'USD',
    },
  });
  const topup = await prisma.topUp.create({
    data: { storeProductId: goldProduct.id, currency: 'GOLD', amount: 1000 },
  });

  const pack = await prisma.packDefinition.create({
    data: {
      key: 'seg_test_pack',
      appleProductId: 'test.pack.50',
      googleProductId: 'test.pack.50',
      name: 'Seg Test Pack',
      gold: 1,
      priceUsd: 50,
      active: true,
    },
  });

  const subProduct = await prisma.storeProduct.create({
    data: {
      googleProductId: 'test.sub.4499',
      appleProductId: 'test.sub.4499',
      priceTier: 'tier_y',
      defaultPrice: 44.99,
      defaultPriceCurrency: 'USD',
    },
  });
  const role = await prisma.role.create({ data: { name: 'seg-test-role', status: 'ACTIVE' } });
  const plan = await prisma.subscriptionPlan.create({
    data: {
      name: 'Seg Test Plan',
      roleToAssignId: role.id,
      tierLevel: 4,
      storeProductId: subProduct.id,
    },
  });

  // ── USER_HOT: 7g içinde TOPUP(60) + PACK(50) = 110 → flag TRUE ─────
  await prisma.purchase.create({
    data: {
      userId: USER_HOT,
      provider: 'APPLE',
      transactionId: 'seg-hot-topup-1',
      status: 'COMPLETED',
      type: 'TOPUP',
      topupId: topup.id,
    },
  });
  await prisma.purchase.create({
    data: {
      userId: USER_HOT,
      provider: 'APPLE',
      transactionId: 'seg-hot-pack-1',
      status: 'COMPLETED',
      type: 'PACK',
      packId: pack.id,
    },
  });

  // ── USER_COLD: 9 gün önce sub ödemesi (44.99) — lifetime'a girer,
  //    7g penceresine GİRMEZ → flag false ─────────────────────────────
  const coldSub = await prisma.userSubscription.create({
    data: {
      userId: USER_COLD,
      subscriptionPlanId: plan.id,
      storeProductId: subProduct.id,
      originalTransactionId: 'seg-cold-orig-1', // GERÇEK ödeme işareti
      platform: 'APPLE',
    },
  });
  await prisma.subscriptionGrantLog.create({
    data: {
      userId: USER_COLD,
      subscriptionId: coldSub.id,
      reason: 'FIRST_PURCHASE',
      monthIndex: 0,
      tierLevel: 4,
      grantedAt: new Date(Date.now() - 9 * DAY),
    },
  });

  // ── USER_LIFE: lifetime/early-adopter (originalTransactionId NULL) —
  //    grant log'u ödeme DEĞİLDİR, toplama hiç girmez ─────────────────
  const lifeSub = await prisma.userSubscription.create({
    data: {
      userId: USER_LIFE,
      subscriptionPlanId: plan.id,
      storeProductId: subProduct.id,
      originalTransactionId: null,
      platform: 'APPLE',
    },
  });
  await prisma.subscriptionGrantLog.create({
    data: {
      userId: USER_LIFE,
      subscriptionId: lifeSub.id,
      reason: 'MONTHLY_RENEWAL',
      monthIndex: 1,
      tierLevel: 4,
      grantedAt: new Date(),
    },
  });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('spendVelocityFlag rollup — gerçek USD üç bacaktan', () => {
  it('TOPUP+PACK 7g içinde eşiği aşınca flag true; lifetime doğru', async () => {
    const { updated } = await rollupUserSegments();
    expect(updated).toBeGreaterThanOrEqual(2);

    const hot = await prisma.userSegment.findUnique({ where: { userId: USER_HOT } });
    expect(hot).not.toBeNull();
    expect(Number(hot!.lifetimeSpendUsd)).toBeCloseTo(110, 1);
    expect(hot!.spendVelocityFlag).toBe(true);
  });

  it('9 gün önceki abonelik ödemesi: lifetime sayılır, 7g penceresi DEĞİL → flag false', async () => {
    const cold = await prisma.userSegment.findUnique({ where: { userId: USER_COLD } });
    expect(cold).not.toBeNull();
    expect(Number(cold!.lifetimeSpendUsd)).toBeCloseTo(44.99, 1);
    expect(cold!.spendVelocityFlag).toBe(false);
  });

  it('lifetime/early-adopter grant (originalTransactionId null) hiç toplanmaz', async () => {
    const life = await prisma.userSegment.findUnique({ where: { userId: USER_LIFE } });
    // Hiç ödemesi yok → segment satırı ya yoktur ya 0'dır.
    if (life) {
      expect(Number(life.lifetimeSpendUsd)).toBe(0);
      expect(life.spendVelocityFlag).toBe(false);
    } else {
      expect(life).toBeNull();
    }
  });
});
