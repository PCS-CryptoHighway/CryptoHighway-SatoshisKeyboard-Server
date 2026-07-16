import { Prisma } from '@prisma/client';
import prisma from '../../src/core/config/db';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * FAZ-0 EconomyService fasadı — master plan §1.1 çekirdek invariant testleri.
 *
 *  1. P1X-SATILMAZ: source ∈ {IAP, TOPUP, CARAVAN} + deltaP1x > 0 → REJECT.
 *     (CI gate: bu test kırmızıysa ekonomi ihlal edilmiş demektir.)
 *  2. IDEMPOTENCY: aynı idempotencyKey ile ikinci çağrı iş yapmaz —
 *     bakiye BİR kez artar, replayed=true döner.
 *  3. Grant delegasyonu: P1X depositFunds'a, Gold item grant'ine düşer.
 */

const USER_ID = 'faz0EconomyTestUser0001';

beforeAll(async () => {
  await resetDatabase();

  await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'faz0-test-item-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'Gold (test)',
      status: 'ACTIVE',
      consumable: true,
    },
  });

  await prisma.user.create({
    data: {
      id: USER_ID,
      username: 'faz0economyuser',
      email: 'faz0economy@cryptohighway.com',
      name: 'faz0economyuser',
      identities: { email: ['faz0economy@cryptohighway.com'] },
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

async function activityBalance(): Promise<Prisma.Decimal> {
  // Pool sistemi legacy — tüm operasyonlar unified MemoryCore.p1xBalance'a düşer.
  const core = await prisma.memoryCore.findUnique({ where: { userId: USER_ID } });
  return core?.p1xBalance ?? new Prisma.Decimal(-1);
}

describe('FAZ-0 EconomyService.applyMutation', () => {
  it('REJECTS positive P1X from purchase sources (P1X-not-for-sale invariant)', async () => {
    for (const source of ['IAP', 'TOPUP', 'CARAVAN'] as const) {
      await expect(
        applyMutation({
          userId: USER_ID,
          kind: 'IAP_GRANT',
          source,
          deltaP1x: 100,
          idempotencyKey: `test:invariant:${source}`,
        }),
      ).rejects.toMatchObject({ statusCode: 422 });
    }
    // Hiçbir audit kaydı düşmemeli
    const count = await prisma.economyMutation.count({ where: { userId: USER_ID } });
    expect(count).toBe(0);
  });

  it('allows positive P1X from GAMEPLAY and applies exactly once (idempotency)', async () => {
    const before = await activityBalance();

    const first = await applyMutation({
      userId: USER_ID,
      kind: 'LFA_HARVEST',
      source: 'GAMEPLAY',
      deltaP1x: 250,
      idempotencyKey: 'test:harvest:1',
    });
    expect(first.replayed).toBe(false);

    const replay = await applyMutation({
      userId: USER_ID,
      kind: 'LFA_HARVEST',
      source: 'GAMEPLAY',
      deltaP1x: 250,
      idempotencyKey: 'test:harvest:1',
    });
    expect(replay.replayed).toBe(true);
    expect(replay.mutationId).toBe(first.mutationId);

    const after = await activityBalance();
    expect(after.minus(before).toString()).toBe('250');

    const audits = await prisma.economyMutation.count({
      where: { idempotencyKey: 'test:harvest:1' },
    });
    expect(audits).toBe(1);
  });

  it('grants Gold as item via IAP source (Gold satılabilir; P1X değil)', async () => {
    await applyMutation({
      userId: USER_ID,
      kind: 'IAP_GRANT',
      source: 'IAP',
      deltaGold: 1000,
      idempotencyKey: 'test:iap:gold:1',
    });

    const gold = await prisma.userItem.findFirst({
      where: { userId: USER_ID, item: { itemCode: 'GOLD' }, level: 0 },
    });
    expect(gold?.quantity).toBe(1000);
  });
});
