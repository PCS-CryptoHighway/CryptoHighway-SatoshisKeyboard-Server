import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import {
  VIP_PERK_KINDS,
  accrueVipPoints,
  getVipStatus,
  getVipCosmetics,
  grantMonthlyStipend,
} from '../../src/features/vip/vip.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * FAZ-5 VIP — guardrail + servis testleri:
 *  - POWER perk YASAK (VIP_PERK_KINDS)
 *  - VipPoints idempotent birikim (source,refId) + tier lifetime (yükselir)
 *  - lifetime rank sub-expire sonrası korunur; activePerksEnabled sub'a bağlı
 *  - getVipCosmetics yalnız {tier,frameMotif,color} (leaderboard-score-safe)
 *  - stipend: aktif sub VIP'e Gold; idempotent; sub yoksa yok
 */

const USER_SUB = 'faz5VipSubUser000001';
const USER_EXPIRED = 'faz5VipExpUser000001';
const USER_FREE = 'faz5VipFreeUser00001';
const NOW = new Date('2026-07-21T12:00:00Z');

let goldItemId: string;

async function setVipFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'VIP_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'VIP_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

async function goldBalance(userId: string): Promise<number> {
  const ui = await prisma.userItem.findFirst({ where: { userId, itemId: goldItemId }, select: { quantity: true } });
  return ui?.quantity ?? 0;
}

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
  await createMemoryCore(id);
}

beforeAll(async () => {
  await resetDatabase();
  const gold = await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'faz5-item-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'Gold (test)',
      status: 'ACTIVE',
      consumable: true,
    },
  });
  goldItemId = gold.id;

  await createUser(USER_SUB);
  await createUser(USER_EXPIRED);
  await createUser(USER_FREE);

  // VIP tier config (küçük eşikler + stipend) — active:true (test).
  await prisma.vipTierConfig.createMany({
    data: [
      { tier: 0, name: 'Standard', minPoints: 0, monthlyStipendGold: 0, active: true },
      { tier: 1, name: 'VIP Bronze', minPoints: 100, frameMotif: 'paragon', color: 'CD7F32', monthlyStipendGold: 50, active: true },
      { tier: 2, name: 'VIP Silver', minPoints: 500, frameMotif: 'ancient', color: 'C0C0C0', monthlyStipendGold: 100, active: true },
    ],
  });

  // USER_SUB → ACTIVE abonelik; USER_EXPIRED → EXPIRED.
  const role = await prisma.role.create({ data: { name: 'faz5-vip-role', status: 'ACTIVE' } });
  const plan = await prisma.subscriptionPlan.create({
    data: { name: 'Faz5 VIP Plan', roleToAssignId: role.id, tierLevel: 1 },
  });
  await prisma.userSubscription.create({
    data: { userId: USER_SUB, subscriptionPlanId: plan.id, platform: 'APPLE', status: 'ACTIVE', expiresAt: null },
  });
  await prisma.userSubscription.create({
    data: { userId: USER_EXPIRED, subscriptionPlanId: plan.id, platform: 'APPLE', status: 'EXPIRED', expiresAt: new Date('2026-06-01T00:00:00Z') },
  });
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await setVipFlag(true);
});

describe('vip — guardrail: pay-to-win yok', () => {
  it('VIP_PERK_KINDS POWER içermez (yalnız COSMETIC/CONVENIENCE/STIPEND)', () => {
    expect(VIP_PERK_KINDS).not.toContain('POWER');
    expect([...VIP_PERK_KINDS].sort()).toEqual(['CONVENIENCE', 'COSMETIC', 'STIPEND']);
  });
});

describe('vip — VipPoints birikim (idempotent, lifetime)', () => {
  it('aynı source+refId ikinci kez → puan BİR kez; tier lifetime yükselir', async () => {
    await accrueVipPoints(USER_SUB, 600, 'PACK', 'tx-vip-1'); // ≥500 → tier 2
    await accrueVipPoints(USER_SUB, 600, 'PACK', 'tx-vip-1'); // idempotent
    const s = await prisma.userVipStatus.findUnique({ where: { userId: USER_SUB } });
    expect(s?.lifetimePoints).toBe(600);
    expect(s?.tier).toBe(2);

    const ledger = await prisma.vipPointsLedger.count({ where: { userId: USER_SUB } });
    expect(ledger).toBe(1); // tek kayıt
  });

  it('negatif/sıfır points no-op', async () => {
    const before = await prisma.userVipStatus.findUnique({ where: { userId: USER_SUB } });
    await accrueVipPoints(USER_SUB, 0, 'PACK', 'tx-vip-zero');
    const after = await prisma.userVipStatus.findUnique({ where: { userId: USER_SUB } });
    expect(after?.lifetimePoints).toBe(before?.lifetimePoints);
  });
});

describe('vip — status + lifetime rank vs active perks', () => {
  it('flag kapalı → available:false', async () => {
    await setVipFlag(false);
    const st = await getVipStatus(USER_SUB, NOW);
    expect(st.available).toBe(false);
  });

  it('aktif sub → activePerksEnabled true; tier + nextTier', async () => {
    const st = await getVipStatus(USER_SUB, NOW);
    expect(st.available).toBe(true);
    expect(st.tier).toBe(2);
    expect(st.tierName).toBe('VIP Silver');
    expect(st.activePerksEnabled).toBe(true);
    expect(st.nextTier).toBeNull(); // tier 2 en yüksek
  });

  it('lifetime rank sub-expire sonrası KORUNUR; activePerksEnabled false', async () => {
    await accrueVipPoints(USER_EXPIRED, 150, 'PACK', 'tx-exp-1'); // tier 1
    const st = await getVipStatus(USER_EXPIRED, NOW);
    expect(st.tier).toBe(1); // lifetime rank korunur
    expect(st.activePerksEnabled).toBe(false); // sub EXPIRED → Active Perk yok
  });
});

describe('vip — cosmetics (leaderboard-score-safe)', () => {
  it('yalnız {tier,frameMotif,color} döner (puan/skor alanı YOK)', async () => {
    const cos = await getVipCosmetics(USER_FREE, [USER_SUB, USER_EXPIRED, USER_FREE]);
    // USER_SUB tier 2, USER_EXPIRED tier 1, USER_FREE tier 0 (dahil değil)
    expect(cos[USER_SUB]).toEqual({ tier: 2, frameMotif: 'ancient', color: 'C0C0C0' });
    expect(cos[USER_EXPIRED].tier).toBe(1);
    expect(cos[USER_FREE]).toBeUndefined(); // tier 0 → kozmetik yok
    // invariant: hiçbir kozmetik nesnesi skor/puan sızdırmaz
    for (const v of Object.values(cos)) {
      expect(Object.keys(v).sort()).toEqual(['color', 'frameMotif', 'tier']);
    }
  });

  it('flag kapalı → boş kozmetik', async () => {
    await setVipFlag(false);
    const cos = await getVipCosmetics(USER_FREE, [USER_SUB]);
    expect(cos).toEqual({});
  });
});

describe('vip — monthly stipend (Active Perk)', () => {
  it('aktif sub VIP Gold alır; idempotent; sub yoksa yok', async () => {
    const subBefore = await goldBalance(USER_SUB);
    const expBefore = await goldBalance(USER_EXPIRED);

    const granted = await grantMonthlyStipend(NOW);
    expect(granted).toBe(1); // yalnız USER_SUB (tier 2 → 100 Gold)
    expect(await goldBalance(USER_SUB)).toBe(subBefore + 100);
    expect(await goldBalance(USER_EXPIRED)).toBe(expBefore); // sub yok → yok

    // idempotent — aynı ay ikinci run 0
    const again = await grantMonthlyStipend(NOW);
    expect(again).toBe(0);
    expect(await goldBalance(USER_SUB)).toBe(subBefore + 100); // double YOK
  });
});
