import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { getFounderOffer } from '../../src/features/store-offer/store-offer.service';
import { resetDatabase } from '../utils/resetDatabase';
import { gercekSaatte } from '../utils/gercek-saat';

/**
 * MONEY IN — founder teklifi servis testleri:
 *  - dark-launch (flag kapalı → unavailable)
 *  - spendVelocityFlag SUPPRESS (guardrail #6)
 *  - pack-spesifik non-consumable: starter_099 alımı founder'ı BOZMAZ,
 *    founder'ın kendi alımı BOZAR (packId köprüsü).
 */

const USER_A = 'founderOfferUserA0001';
const USER_VELOCITY = 'founderOfferUserV0001';
const USER_STARTER = 'founderOfferUserS0001';
const USER_OWNED = 'founderOfferUserO0001';

async function setOffersFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'OFFERS_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'OFFERS_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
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
}

let founderPackId = '';
let starterPackId = '';

beforeAll(async () => {
  await resetDatabase();
  for (const u of [USER_A, USER_VELOCITY, USER_STARTER, USER_OWNED]) await createUser(u);

  const founder = await prisma.packDefinition.create({
    data: {
      key: 'genesis_founder',
      appleProductId: 'com.cryptohighway.pack.founder',
      googleProductId: 'com.cryptohighway.pack.founder',
      name: 'Genesis Founder Pack',
      gold: 5000,
      priceUsd: 4.99,
      active: true,
      founderWindowHours: 72,
    },
  });
  founderPackId = founder.id;

  const starter = await prisma.packDefinition.create({
    data: {
      key: 'starter_099',
      appleProductId: 'com.cryptohighway.pack.starter099',
      googleProductId: 'com.cryptohighway.pack.starter099',
      name: 'First Step Pack',
      gold: 500,
      priceUsd: 0.99,
      active: true,
      founderWindowHours: null,
    },
  });
  starterPackId = starter.id;

  await setOffersFlag(true);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Founder teklifi — guardrail + pack-spesifik kontrol', () => {
  it('taze kullanıcı: available:true + gerçek pencere', async () => {
    const offer = await getFounderOffer(USER_A);
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(offer.available).toBe(true);
      expect(offer.pack?.key).toBe('genesis_founder');
      expect(offer.windowEndsAt).toBeTruthy();
    });
  });

  it('GUARDRAIL #6: spendVelocityFlag yüksek → teklif BASTIRILIR', async () => {
    await prisma.userSegment.upsert({
      where: { userId: USER_VELOCITY },
      update: { spendVelocityFlag: true },
      create: { userId: USER_VELOCITY, spendVelocityFlag: true, lifetimeSpendUsd: 500 },
    });
    const offer = await getFounderOffer(USER_VELOCITY);
    expect(offer.available).toBe(false);
    expect(offer.pack).toBeUndefined();
  });

  it('starter_099 alımı founder hakkını YAKMAZ (pack-spesifik kontrol)', async () => {
    await prisma.purchase.create({
      data: {
        userId: USER_STARTER,
        provider: 'APPLE',
        transactionId: 'founder-test-starter-1',
        status: 'COMPLETED',
        type: 'PACK',
        packId: starterPackId,
      },
    });
    const offer = await getFounderOffer(USER_STARTER);
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(offer.available).toBe(true); // founder hâlâ teklif edilir
    });
  });

  it("founder'ın kendi alımı → unavailable (non-consumable)", async () => {
    await prisma.purchase.create({
      data: {
        userId: USER_OWNED,
        provider: 'APPLE',
        transactionId: 'founder-test-owned-1',
        status: 'COMPLETED',
        type: 'PACK',
        packId: founderPackId,
      },
    });
    const offer = await getFounderOffer(USER_OWNED);
    expect(offer.available).toBe(false);
  });

  it('flag kapalı → herkese unavailable (dark-launch)', async () => {
    await setOffersFlag(false);
    try {
      const offer = await getFounderOffer(USER_A);
      expect(offer.available).toBe(false);
    } finally {
      await setOffersFlag(true);
    }
  });
});
