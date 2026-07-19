import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import {
  getQuestHome,
  tickQuest,
  claimQuest,
} from '../../src/features/quest/quest.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * Dalga 11 (FAZ-2 quest-engine v1) testleri:
 *  - dark-launch (flag kapalı → available:false; tanım pasif → boş)
 *  - günün seti deterministik + atama idempotent
 *  - tick progress + hedefte completed (fire-and-forget sözleşmesi)
 *  - claim: tamamlanmadan reddedilir; idempotent (çift claim tek grant);
 *    Gold economy fasadından iner (memoryCore mutation)
 *  - UTC gün sınırı: yeni günde atamalar taze
 */

const USER_A = 'questUserA0000000001';
const USER_B = 'questUserB0000000001';

const T0 = new Date('2026-07-21T10:00:00Z');
const NEXT_DAY = new Date('2026-07-22T10:00:00Z');

async function setQuestsFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'QUESTS_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'QUESTS_ENABLED', enabled, rolloutPercent: 100 },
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

async function createQuest(code: string, overrides: Record<string, unknown> = {}) {
  return prisma.questDefinition.create({
    data: {
      code,
      title: code.toUpperCase(),
      metric: 'OMEGATSU_COMPLETE',
      target: 2,
      rewardGold: 100,
      cadence: 'DAILY',
      active: true,
      ...overrides,
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  // Economy fasadı Gold'u GOLD item'ı olarak grant eder — test kataloğu.
  await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'quest-item-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'Gold (test)',
      status: 'ACTIVE',
      consumable: true,
    },
  });
  await createUser(USER_A);
  await createUser(USER_B);
});

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await prisma.userQuestAssignment.deleteMany();
  await prisma.questDefinition.deleteMany();
  await setQuestsFlag(true);
});

describe('quest home — dark launch + deterministik set', () => {
  it('flag kapalıyken available:false', async () => {
    await createQuest('q_off');
    await setQuestsFlag(false);
    const home = await getQuestHome(USER_A, T0);
    expect(home.available).toBe(false);
  });

  it('aktif tanım yoksa available:false', async () => {
    await createQuest('q_passive', { active: false });
    const home = await getQuestHome(USER_A, T0);
    expect(home.available).toBe(false);
  });

  it('günün seti deterministik ve atama idempotent (çift çağrı tek atama)', async () => {
    await createQuest('q_a');
    await createQuest('q_b');
    const h1 = await getQuestHome(USER_A, T0);
    const h2 = await getQuestHome(USER_A, T0);
    expect(h1.quests!.map(q => q.code)).toEqual(h2.quests!.map(q => q.code));
    const assignments = await prisma.userQuestAssignment.findMany({
      where: { userId: USER_A },
    });
    expect(assignments).toHaveLength(2);
  });
});

describe('quest tick + claim', () => {
  it('tick progress artırır, hedefte completed olur; flag kapalıyken no-op', async () => {
    await createQuest('q_tick', { target: 2 });

    await tickQuest(USER_A, 'OMEGATSU_COMPLETE', 1, T0);
    let home = await getQuestHome(USER_A, T0);
    expect(home.quests![0].progress).toBe(1);
    expect(home.quests![0].completed).toBe(false);

    await tickQuest(USER_A, 'OMEGATSU_COMPLETE', 1, T0);
    home = await getQuestHome(USER_A, T0);
    expect(home.quests![0].progress).toBe(2);
    expect(home.quests![0].completed).toBe(true);

    await setQuestsFlag(false);
    await tickQuest(USER_A, 'OMEGATSU_COMPLETE', 1, T0);
    await setQuestsFlag(true);
    const after = await prisma.userQuestAssignment.findFirst({
      where: { userId: USER_A },
    });
    expect(after!.progress).toBe(2); // kapalıyken artmadı
  });

  it('tamamlanmadan claim reddedilir', async () => {
    await createQuest('q_early', { target: 3 });
    await tickQuest(USER_A, 'OMEGATSU_COMPLETE', 1, T0);
    await expect(claimQuest(USER_A, 'q_early', T0)).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('claim Gold grant eder ve İDEMPOTENT: ikinci claim yeni grant üretmez', async () => {
    await createQuest('q_claim', { target: 1, rewardGold: 250 });
    await tickQuest(USER_B, 'OMEGATSU_COMPLETE', 1, T0);

    const first = await claimQuest(USER_B, 'q_claim', T0);
    expect(first.claimed).toBe(true);
    expect(first.reward?.gold).toBe(250);

    const second = await claimQuest(USER_B, 'q_claim', T0);
    expect(second.claimed).toBe(false);
    expect(second.alreadyClaimed).toBe(true);

    const mutations = await prisma.economyMutation.findMany({
      where: { idempotencyKey: `quest:${USER_B}:q_claim:2026-07-21` },
    });
    expect(mutations).toHaveLength(1);
  });

  it('UTC gun siniri: yeni gunde atama taze, dunun progresi tasinmaz', async () => {
    await createQuest('q_day', { target: 1 });
    await tickQuest(USER_A, 'OMEGATSU_COMPLETE', 1, T0);
    const today = await getQuestHome(USER_A, T0);
    expect(today.quests![0].progress).toBe(1);

    const tomorrow = await getQuestHome(USER_A, NEXT_DAY);
    expect(tomorrow.quests![0].progress).toBe(0);
  });
});
