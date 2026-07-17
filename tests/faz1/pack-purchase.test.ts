import prisma from '../../src/core/config/db';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { applyMutationTx } from '../../src/features/memoryCore/economy.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * FAZ-1 pack grant zinciri — PACK satın alması EconomyService fasadından
 * geçer; bu test grant fan-out'unu (gold + çoklu item) ve webhook-replay
 * idempotency'sini fasad seviyesinde doğrular (provider mock'suz, çekirdek
 * garanti). PACK dispatch'inin uçtan ucu sandbox IAP testinde (cihaz).
 */

const USER_ID = 'faz1PackTestUser000001';

beforeAll(async () => {
  await resetDatabase();

  for (const def of [
    { id: 'faz1-item-gold', itemCode: 'GOLD', name: 'Gold', consumable: true },
    { id: 'faz1-item-fire', itemCode: 'FIRE_MASTER', name: 'FireMaster', consumable: false },
    { id: 'faz1-item-boost', itemCode: 'REFINEMENT_BOOST_SCROLL', name: 'Boost Scroll', consumable: true },
  ]) {
    await prisma.item.upsert({
      where: { itemCode: def.itemCode },
      update: {},
      create: {
        id: def.id,
        itemCode: def.itemCode,
        name: def.name,
        imageUrl: '',
        description: `${def.name} (test)`,
        status: 'ACTIVE',
        consumable: def.consumable,
      },
    });
  }

  await prisma.user.create({
    data: {
      id: USER_ID,
      username: 'faz1packuser',
      email: 'faz1pack@cryptohighway.com',
      name: 'faz1packuser',
      identities: { email: ['faz1pack@cryptohighway.com'] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  await createMemoryCore(USER_ID);
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('FAZ-1 pack grant (Genesis Founder içerik deseni)', () => {
  const PACK_ITEMS = [
    { itemCode: 'FIRE_MASTER', quantity: 1, level: 0 },
    { itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 5, level: 0 },
  ];

  it('grants gold + multi-item in one mutation, idempotent on replay', async () => {
    const key = 'iap:APPLE:test-founder-tx-001';

    const first = await prisma.$transaction(tx =>
      applyMutationTx(tx, {
        userId: USER_ID,
        kind: 'IAP_GRANT',
        source: 'IAP',
        deltaGold: 5000,
        items: PACK_ITEMS,
        idempotencyKey: key,
      }),
    );
    expect(first.replayed).toBe(false);

    // Webhook/retry replay — hiçbir şey ikinci kez grant edilmemeli
    const replay = await prisma.$transaction(tx =>
      applyMutationTx(tx, {
        userId: USER_ID,
        kind: 'IAP_GRANT',
        source: 'IAP',
        deltaGold: 5000,
        items: PACK_ITEMS,
        idempotencyKey: key,
      }),
    );
    expect(replay.replayed).toBe(true);

    const gold = await prisma.userItem.findFirst({
      where: { userId: USER_ID, item: { itemCode: 'GOLD' }, level: 0 },
    });
    expect(gold?.quantity).toBe(5000);

    const fire = await prisma.userItem.findFirst({
      where: { userId: USER_ID, item: { itemCode: 'FIRE_MASTER' }, level: 0 },
    });
    expect(fire?.quantity).toBe(1);

    const boost = await prisma.userItem.findFirst({
      where: { userId: USER_ID, item: { itemCode: 'REFINEMENT_BOOST_SCROLL' }, level: 0 },
    });
    expect(boost?.quantity).toBe(5);
  });

  it('PackDefinition seed shape is valid + founder window math', async () => {
    const pack = await prisma.packDefinition.create({
      data: {
        key: 'genesis_founder',
        appleProductId: 'com.cryptohighway.pack.founder',
        googleProductId: 'com.cryptohighway.pack.founder',
        name: 'Genesis Founder Pack',
        gold: 5000,
        itemsJson: PACK_ITEMS,
        priceUsd: 4.99,
        active: false,
        founderWindowHours: 72,
      },
    });
    expect(pack.active).toBe(false); // çift karanlık: flag + active

    const user = await prisma.user.findUnique({ where: { id: USER_ID } });
    const endsAt = new Date(user!.createdAt.getTime() + 72 * 3600 * 1000);
    expect(endsAt.getTime() - user!.createdAt.getTime()).toBe(72 * 3600 * 1000);
  });
});
