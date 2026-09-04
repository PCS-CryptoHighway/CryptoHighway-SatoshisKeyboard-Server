import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { getVipStatus } from '../../src/features/vip/vip.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * İÇ-A10 (2026-09-04) — VIP kademe merdiveni KAPISI (getVipStatus.tiers).
 *
 * Neden ayrı dosya: vip.test.ts sıra-bağımlı (birikim → tier); bu kapı kendi
 * tohumuyla bağımsız kalır ve mutasyon hedefi tek yerdir.
 *
 * İddialar:
 *  1. Bayrak açık → tiers yalnız active:true kademeler, tier ARTAN, minPoints
 *     ARTAN (kapalı kademe "yakında" diye SIZMAZ — karanlık vaat yasağı).
 *  2. Basamak alan kümesi TAM {tier,name,minPoints,frameMotif,color,
 *     monthlyStipendGold} — id/active/createdAt taşınmaz.
 *  3. Bayrak kapalı → tiers YOK (available:false ile birlikte).
 *  4. Merdiven ile tekil alanlar tutarlı (tiers[tier].name === tierName).
 *
 * Tohum KASITLI karışık sırada yazılır (2 → 0 → 3 → 1): orderBy kaldırılırsa
 * ekleme sırası döner ve kapı kızarır; 'desc' de kızarır.
 */

const USER = 'faz5VipLadderUser0001';

async function setVipFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'VIP_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'VIP_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

beforeAll(async () => {
  await resetDatabase();
  await prisma.user.create({
    data: {
      id: USER,
      username: USER.toLowerCase(),
      email: `${USER.toLowerCase()}@cryptohighway.com`,
      name: USER,
      identities: { email: [`${USER.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });

  // Karışık ekleme sırası — sıralama iddiası DB'nin heap sırasına yaslanmasın.
  await prisma.vipTierConfig.createMany({
    data: [
      { tier: 2, name: 'VIP Silver', minPoints: 500, frameMotif: 'paragon', color: 'C0C0C0', monthlyStipendGold: 100, active: true },
      { tier: 0, name: 'Standard', minPoints: 0, frameMotif: null, color: null, monthlyStipendGold: 0, active: true },
      // KAPALI kademe — merdivende görünmemeli (karanlık).
      { tier: 3, name: 'VIP Gold', minPoints: 900, frameMotif: 'ancient', color: 'FFD700', monthlyStipendGold: 200, active: false },
      { tier: 1, name: 'VIP Bronze', minPoints: 100, frameMotif: 'paragon', color: 'CD7F32', monthlyStipendGold: 50, active: true },
    ],
  });
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await setVipFlag(true);
});

describe('vip — kademe merdiveni (İÇ-A10)', () => {
  it('bayrak açık → yalnız açık kademeler, tier ve minPoints ARTAN', async () => {
    const st = await getVipStatus(USER);
    expect(st.available).toBe(true);
    expect(st.tiers).toBeDefined();
    const tiers = st.tiers ?? [];

    // Kapalı 3 SIZMAZ; sıra alttan üste.
    expect(tiers.map(t => t.tier)).toEqual([0, 1, 2]);
    expect(tiers.some(t => t.tier === 3)).toBe(false);

    // minPoints kesin artan (eşik tek kaynak: sunucu).
    for (let i = 1; i < tiers.length; i++) {
      expect(tiers[i].minPoints).toBeGreaterThan(tiers[i - 1].minPoints);
    }
    expect(tiers.map(t => t.minPoints)).toEqual([0, 100, 500]);
  });

  it('basamak alan kümesi TAM — id/active/createdAt taşınmaz', async () => {
    const st = await getVipStatus(USER);
    for (const row of st.tiers ?? []) {
      expect(Object.keys(row).sort()).toEqual(
        ['color', 'frameMotif', 'minPoints', 'monthlyStipendGold', 'name', 'tier'],
      );
    }
    // Kozmetik + stipend değerleri sunucudan olduğu gibi gelir.
    const silver = (st.tiers ?? []).find(t => t.tier === 2);
    expect(silver).toEqual({
      tier: 2,
      name: 'VIP Silver',
      minPoints: 500,
      frameMotif: 'paragon',
      color: 'C0C0C0',
      monthlyStipendGold: 100,
    });
  });

  it('merdiven ile tekil alanlar tutarlı — tiers[tier].name === tierName', async () => {
    const st = await getVipStatus(USER);
    const mine = (st.tiers ?? []).find(t => t.tier === st.tier);
    expect(mine).toBeDefined();
    expect(mine?.name).toBe(st.tierName);
  });

  it('bayrak kapalı → tiers YOK', async () => {
    await setVipFlag(false);
    const st = await getVipStatus(USER);
    expect(st.available).toBe(false);
    expect(st.tiers).toBeUndefined();
  });
});
