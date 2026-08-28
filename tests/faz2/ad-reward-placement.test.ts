import prisma from '../../src/core/config/db';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { processAdReward } from '../../src/features/caravan/ad-reward/caravan.ad-reward.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * FAZ-2 rewarded-ads placement SSV — master plan §97-106. Doğrulanan sözleşme:
 *  1. Currency placement (daily_wheel) → server-tanımlı Gold grant (client değil).
 *  2. IDEMPOTENCY: aynı transaction_id → ödül BİR kez (idempotencyKey `ad:<tx>`).
 *  3. GÜNLÜK CAP: placement.dailyCap aşılınca sessiz no-op (UTC gün sayımı).
 *  4. ABONE-SUPPRESS: subscriberSuppressed currency placement aboneye VERİLMEZ.
 *  5. GAMEPLAY-ONLY (rewardGold 0): Gold basmaz ama cap+idempotency kaydı bırakır.
 *  6. GÜVENLİK: tanınmayan placement kodu → no-op (generic P1X mint'e DÜŞMEZ).
 *  7. GERİYE-UYUM: custom_data=userId (kolonsuz) → eski generic P1X yolu.
 */

const USER = 'faz2AdRewardUser000001';
const USER_SUB = 'faz2AdRewardSubUser01';
const USER_LEGACY = 'faz2AdRewardLegacy001';

// Sabit UTC gün — cap testleri deterministik olsun diye.
const DAY = new Date('2026-07-20T12:00:00Z');
const SAME_DAY_LATER = new Date('2026-07-20T20:00:00Z');
const NEXT_DAY = new Date('2026-07-21T09:00:00Z');

let goldItemId: string;

async function goldBalance(userId: string): Promise<number> {
  const ui = await prisma.userItem.findFirst({
    where: { userId, itemId: goldItemId },
    select: { quantity: true },
  });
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
  // ⚠ ADS_ENABLED ZEMİNE ALINDI (2026-08-28). Bu süitin konusu cap /
  // abone-bastırma / grant yolu — BAYRAK DEĞİL. Bayrak açılmazsa
  // `getAdPlacementStatuses` boş liste döner ve süit sessizce KONUSUNU
  // değiştirir. (Bayrak kapısının kendi nöbeti: tests/caravan/ads-bayrak-kapisi.)
  await prisma.featureFlag.upsert({
    where: { key: 'ADS_ENABLED' },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key: 'ADS_ENABLED', description: 'test', enabled: true, rolloutPercent: 100 },
  });

  const gold = await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'faz2-ad-item-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'Gold (test)',
      status: 'ACTIVE',
      consumable: true,
    },
  });
  goldItemId = gold.id;

  await createUser(USER);
  await createUser(USER_SUB);
  await createUser(USER_LEGACY);

  // USER_SUB → ACTIVE, süresiz (lifetime) abonelik.
  const role = await prisma.role.create({
    data: { name: 'faz2-ad-role', status: 'ACTIVE' },
  });
  const plan = await prisma.subscriptionPlan.create({
    data: { name: 'Faz2 Ad Plan', roleToAssignId: role.id, tierLevel: 1 },
  });
  await prisma.userSubscription.create({
    data: {
      userId: USER_SUB,
      subscriptionPlanId: plan.id,
      platform: 'APPLE',
      status: 'ACTIVE',
      expiresAt: null,
    },
  });
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('FAZ-2 rewarded-ads placement SSV', () => {
  it('currency placement (daily_wheel) → sunucu-tanımlı Gold grant + audit', async () => {
    const before = await goldBalance(USER);
    await processAdReward({ transaction_id: 'tx-wheel-1', custom_data: `${USER}:daily_wheel` } as never, DAY);
    expect(await goldBalance(USER)).toBe(before + 200);

    const mut = await prisma.economyMutation.findUnique({
      where: { idempotencyKey: 'ad:tx-wheel-1' },
      select: { source: true, refId: true, kind: true, deltaGold: true },
    });
    expect(mut).toMatchObject({ source: 'AD_SSV', refId: 'daily_wheel', kind: 'AD_REWARD', deltaGold: 200 });
  });

  it('idempotency: aynı transaction_id ikinci kez → ödül BİR kez', async () => {
    const before = await goldBalance(USER);
    await processAdReward({ transaction_id: 'tx-wheel-1', custom_data: `${USER}:daily_wheel` } as never, DAY);
    expect(await goldBalance(USER)).toBe(before); // artış YOK
  });

  it('günlük cap: daily_wheel cap=1 → aynı gün ikinci run (farklı tx) no-op', async () => {
    const before = await goldBalance(USER);
    await processAdReward({ transaction_id: 'tx-wheel-2', custom_data: `${USER}:daily_wheel` } as never, SAME_DAY_LATER);
    expect(await goldBalance(USER)).toBe(before); // cap dolu → grant yok
  });

  it('cap ertesi gün sıfırlanır → yeni UTC günde tekrar grant', async () => {
    // EconomyMutation.createdAt DB-now'dır (mock `now` değil). Testi gerçek
    // takvim gününden BAĞIMSIZ kılmak için önceki daily_wheel grant'lerini
    // DAY tarihine geri-tarihle → NEXT_DAY penceresi (UTC gün) onları HARİÇ
    // tutar, cap sıfırlanır. (Prod'da now==gerçek-zaman olduğu için sorun yok.)
    await prisma.economyMutation.updateMany({
      where: { userId: USER, source: 'AD_SSV', refId: 'daily_wheel' },
      data: { createdAt: DAY },
    });
    const before = await goldBalance(USER);
    await processAdReward({ transaction_id: 'tx-wheel-3', custom_data: `${USER}:daily_wheel` } as never, NEXT_DAY);
    expect(await goldBalance(USER)).toBe(before + 200);
  });

  it('abone-suppress: subscriberSuppressed currency placement aboneye verilmez', async () => {
    const before = await goldBalance(USER_SUB);
    await processAdReward({ transaction_id: 'tx-dbl-sub', custom_data: `${USER_SUB}:reward_double` } as never, DAY);
    expect(await goldBalance(USER_SUB)).toBe(before); // abone → suppress
    const mut = await prisma.economyMutation.findUnique({ where: { idempotencyKey: 'ad:tx-dbl-sub' } });
    expect(mut).toBeNull(); // hiç kayıt yok
  });

  it('abone olmayan reward_double alır (suppress yalnız aboneye)', async () => {
    const before = await goldBalance(USER);
    await processAdReward({ transaction_id: 'tx-dbl-free', custom_data: `${USER}:reward_double` } as never, DAY);
    expect(await goldBalance(USER)).toBe(before + 100);
  });

  it('gameplay-only (forge_boost rewardGold 0): Gold basmaz AMA cap/idempotency kaydı bırakır', async () => {
    const before = await goldBalance(USER);
    await processAdReward({ transaction_id: 'tx-forge-1', custom_data: `${USER}:forge_boost` } as never, DAY);
    expect(await goldBalance(USER)).toBe(before); // currency yok
    const mut = await prisma.economyMutation.findUnique({
      where: { idempotencyKey: 'ad:tx-forge-1' },
      select: { deltaGold: true, refId: true, source: true },
    });
    expect(mut).toMatchObject({ deltaGold: 0, refId: 'forge_boost', source: 'AD_SSV' });
  });

  it('GÜVENLİK: tanınmayan placement kodu → no-op (generic P1X mint DÜŞMEZ)', async () => {
    const coreBefore = await prisma.memoryCore.findUnique({ where: { userId: USER } });
    await processAdReward({ transaction_id: 'tx-bad', custom_data: `${USER}:garbage_code` } as never, DAY);
    const coreAfter = await prisma.memoryCore.findUnique({ where: { userId: USER } });
    expect(coreAfter?.p1xBalance.toString()).toBe(coreBefore?.p1xBalance.toString()); // P1X değişmedi
    const mut = await prisma.economyMutation.findUnique({ where: { idempotencyKey: 'ad:tx-bad' } });
    expect(mut).toBeNull();
    // generic AD_REWARD tx de düşmemeli
    const generic = await prisma.memoryCoreTransaction.findFirst({
      where: { referenceId: 'tx-bad', referenceType: 'AD_REWARD' },
    });
    expect(generic).toBeNull();
  });

  it('GERİYE-UYUM: kolonsuz custom_data=userId → eski generic P1X yolu', async () => {
    const coreBefore = await prisma.memoryCore.findUnique({ where: { userId: USER_LEGACY } });
    await processAdReward({ transaction_id: 'tx-legacy-1', custom_data: USER_LEGACY } as never, DAY);
    const coreAfter = await prisma.memoryCore.findUnique({ where: { userId: USER_LEGACY } });
    // P1X arttı (generic depositFunds)
    expect(Number(coreAfter?.p1xBalance)).toBeGreaterThan(Number(coreBefore?.p1xBalance));
    const generic = await prisma.memoryCoreTransaction.findFirst({
      where: { referenceId: 'tx-legacy-1', referenceType: 'AD_REWARD' },
    });
    expect(generic).not.toBeNull();
  });
});
