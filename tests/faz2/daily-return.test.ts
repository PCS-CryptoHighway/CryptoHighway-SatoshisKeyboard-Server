import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { claimDaily, getDailyHome } from '../../src/features/daily-return/daily-return.service';
import { DAILY_RETURN_CALENDAR } from '../../src/features/daily-return/daily-return.config';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * FAZ-2 Daily Return — çekirdek akış testleri (plan §2h #1-10).
 * Gün sınırı server UTC; `now` yalnız test enjeksiyonu içindir.
 */

const USER_A = 'faz2DailyUserA0000001';
const USER_WRAP = 'faz2DailyUserWrap0001';

const D = (s: string) => new Date(s);

async function setDailyFlag(enabled: boolean, rolloutPercent = 100) {
  await prisma.featureFlag.upsert({
    where: { key: 'DAILY_ENABLED' },
    update: { enabled, rolloutPercent },
    create: { key: 'DAILY_ENABLED', enabled, rolloutPercent },
  });
  // Test ortamında Redis kapalı olabilir — cache zaten yoksa temizlik no-op
  // (loadAllFlags hatada DB'ye düşer; correctness cache'e bağlı değil).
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
  await createMemoryCore(id);
}

async function goldOf(userId: string): Promise<number> {
  const row = await prisma.userItem.findFirst({
    where: { userId, item: { itemCode: 'GOLD' }, level: 0 },
  });
  return row?.quantity ?? 0;
}

beforeAll(async () => {
  await resetDatabase();

  for (const def of [
    { id: 'faz2-item-gold', itemCode: 'GOLD', name: 'Gold', consumable: true },
    { id: 'faz2-item-boost', itemCode: 'REFINEMENT_BOOST_SCROLL', name: 'Boost Scroll', consumable: true },
    { id: 'faz2-item-copy', itemCode: 'REFINEMENT_COPY_SCROLL', name: 'Copy Scroll', consumable: true },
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

  // Seed script ile aynı kaynak: takvim sabiti → slot tablosu.
  for (const slot of DAILY_RETURN_CALENDAR) {
    await prisma.dailyReturnSlot.upsert({
      where: { day: slot.day },
      update: { gold: slot.gold, itemsJson: slot.items, milestone: slot.milestone },
      create: { day: slot.day, gold: slot.gold, itemsJson: slot.items, milestone: slot.milestone },
    });
  }

  await createUser(USER_A);
  await createUser(USER_WRAP);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Daily Return — flag kapalı (dark-launch)', () => {
  it('#1 home available:false döner, track sızmaz; claim 403 + SIFIR yan etki', async () => {
    await setDailyFlag(false);

    const home = await getDailyHome(USER_A, D('2026-07-18T10:00:00Z'));
    expect(home.available).toBe(false);
    expect(home.track).toBeUndefined();
    expect(home.streak).toBeUndefined();
    expect(home.today).toBeUndefined();

    await expect(claimDaily(USER_A, D('2026-07-18T10:00:00Z'))).rejects.toMatchObject({
      statusCode: 403,
      code: 'NOT_AVAILABLE',
    });

    expect(await prisma.dailyReturnClaim.count()).toBe(0);
    expect(
      await prisma.economyMutation.count({ where: { kind: 'DAILY_RETURN_REWARD' } }),
    ).toBe(0);
  });
});

describe('Daily Return — çekirdek akış (flag açık)', () => {
  beforeAll(async () => {
    await setDailyFlag(true);
  });

  it('#2 ilk claim: streak=1, day=1, Gold grant fasaddan, deltaP1x=0', async () => {
    const res = await claimDaily(USER_A, D('2026-07-18T10:00:00Z'));
    expect(res.claimed).toBe(true);
    expect(res.alreadyClaimed).toBe(false);
    expect(res.day).toBe(1);
    expect(res.streak.current).toBe(1);
    expect(res.reward.gold).toBe(DAILY_RETURN_CALENDAR[0].gold);

    expect(await goldOf(USER_A)).toBe(DAILY_RETURN_CALENDAR[0].gold);

    const mutation = await prisma.economyMutation.findUnique({
      where: { idempotencyKey: `daily-return:${USER_A}:2026-07-18` },
    });
    expect(mutation).not.toBeNull();
    expect(mutation!.kind).toBe('DAILY_RETURN_REWARD');
    expect(mutation!.source).toBe('SYSTEM');
    expect(Number(mutation!.deltaP1x)).toBe(0); // P1X ASLA
  });

  it('#3 aynı gün ikinci claim: alreadyClaimed, bakiye değişmez, tek satır', async () => {
    const before = await goldOf(USER_A);
    const res = await claimDaily(USER_A, D('2026-07-18T22:00:00Z'));
    expect(res.claimed).toBe(false);
    expect(res.alreadyClaimed).toBe(true);
    expect(res.day).toBe(1);
    expect(await goldOf(USER_A)).toBe(before);
    expect(await prisma.dailyReturnClaim.count({ where: { userId: USER_A } })).toBe(1);
  });

  it('#4 ertesi gün: streak=2, cycleDay=2', async () => {
    const res = await claimDaily(USER_A, D('2026-07-19T05:00:00Z'));
    expect(res.claimed).toBe(true);
    expect(res.day).toBe(2);
    expect(res.streak.current).toBe(2);
  });

  it('#5 gün kaçırma: streak 1e döner, cycleDay İLERLER, longest korunur', async () => {
    // 20-21 Temmuz kaçırıldı; 22'sinde dönüş.
    const res = await claimDaily(USER_A, D('2026-07-22T09:00:00Z'));
    expect(res.claimed).toBe(true);
    expect(res.day).toBe(3); // cycleDay sıfırlanMADI
    expect(res.streak.current).toBe(1); // seri koptu
    expect(res.streak.longest).toBe(2); // tarih korunur

    const home = await getDailyHome(USER_A, D('2026-07-22T10:00:00Z'));
    expect(home.streak).toEqual({ current: 1, longest: 2 });
    expect(home.today!.claimed).toBe(true);
    expect(home.today!.nextClaimAt).toBe('2026-07-23T00:00:00.000Z');
  });

  it('#6 milestone günü item grant eder (gün 7 → BOOST scroll)', async () => {
    // USER_A gün 4,5,6,7'yi ardışık claim'ler (23-26 Temmuz).
    await claimDaily(USER_A, D('2026-07-23T08:00:00Z')); // day 4
    await claimDaily(USER_A, D('2026-07-24T08:00:00Z')); // day 5
    await claimDaily(USER_A, D('2026-07-25T08:00:00Z')); // day 6
    const res = await claimDaily(USER_A, D('2026-07-26T08:00:00Z')); // day 7 milestone
    expect(res.day).toBe(7);
    expect(res.milestone).toBe(true);
    expect(res.reward.items).toEqual([
      { itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 1, level: 0 },
    ]);

    const boost = await prisma.userItem.findFirst({
      where: { userId: USER_A, item: { itemCode: 'REFINEMENT_BOOST_SCROLL' } },
    });
    expect(boost?.quantity).toBe(1);
  });

  it('#7 28→1 sarımı: 29. claim cycleDay=1, streak=29; home taze tur gösterir', async () => {
    // USER_WRAP 28 gün ardışık claim (1-28 Ağustos), 29. gün sarım.
    for (let i = 0; i < 28; i++) {
      const day = String(i + 1).padStart(2, '0');
      await claimDaily(USER_WRAP, D(`2026-08-${day}T12:00:00Z`));
    }
    const wrap = await claimDaily(USER_WRAP, D('2026-08-29T12:00:00Z'));
    expect(wrap.day).toBe(1); // sardı
    expect(wrap.streak.current).toBe(29); // seri sürüyor

    // Ertesi gün home: gün 2 'next', gün 1 'claimed' (yeni turda lastCycleDay=1).
    const home = await getDailyHome(USER_WRAP, D('2026-08-30T09:00:00Z'));
    expect(home.today!.cycleDay).toBe(2);
    expect(home.track!.find(t => t.day === 1)!.state).toBe('claimed');
    expect(home.track!.find(t => t.day === 2)!.state).toBe('next');
    expect(home.track!.find(t => t.day === 28)!.state).toBe('upcoming');
  });

  it('#8 UTC sınırı: 23:30 + ertesi 00:30 iki ayrı gün; aynı gün içi ikinci deneme alreadyClaimed', async () => {
    const user = 'faz2DailyUserUtc00001';
    await createUser(user);

    const first = await claimDaily(user, D('2026-09-01T23:30:00Z'));
    expect(first.claimed).toBe(true);
    const second = await claimDaily(user, D('2026-09-02T00:30:00Z'));
    expect(second.claimed).toBe(true); // yeni UTC günü
    expect(second.streak.current).toBe(2);

    const third = await claimDaily(user, D('2026-09-02T22:00:00Z'));
    expect(third.alreadyClaimed).toBe(true);
  });

  it('#9 getDailyHome salt-okurdur: satır sayıları değişmez', async () => {
    const claims = await prisma.dailyReturnClaim.count();
    const mutations = await prisma.economyMutation.count();
    await getDailyHome(USER_A, D('2026-09-03T10:00:00Z'));
    await getDailyHome(USER_WRAP, D('2026-09-03T10:00:00Z'));
    expect(await prisma.dailyReturnClaim.count()).toBe(claims);
    expect(await prisma.economyMutation.count()).toBe(mutations);
  });

  it('#10 seed doğrulama: 28 slot, milestone günleri {7,14,21,28}', async () => {
    expect(await prisma.dailyReturnSlot.count()).toBe(28);
    const milestones = await prisma.dailyReturnSlot.findMany({
      where: { milestone: true },
      orderBy: { day: 'asc' },
    });
    expect(milestones.map(m => m.day)).toEqual([7, 14, 21, 28]);
  });
});
