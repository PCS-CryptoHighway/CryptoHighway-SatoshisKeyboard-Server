import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import {
  getEventCalendar,
  enrollEvent,
  tickEventScore,
  getEventLeaderboard,
  settleEvent,
  reconcileEvents,
} from '../../src/features/events/events.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * FAZ-4 Live Events — servis + reconciler testleri:
 *  - dark-launch (EVENTS_ENABLED kapalı → available:false; enroll 404)
 *  - enroll: idempotent; yalnız ACTIVE; SCHEDULED enroll 409
 *  - skor: yalnız ENROLL edilmiş kullanıcıya + eşleşen metric + ACTIVE
 *  - leaderboard: score desc sıralama + rank + me
 *  - settlement: deterministik rank-based + idempotent Gold grant; yalnız SETTLING
 *  - reconciler: SCHEDULED→ACTIVE→SETTLING→settle→ENDED
 */

const USER_A = 'faz4EventUserA000001';
const USER_B = 'faz4EventUserB000001';
const USER_C = 'faz4EventUserC000001';
const NOW = new Date('2026-07-21T12:00:00Z');

let goldItemId: string;

async function setEventsFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'EVENTS_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'EVENTS_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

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

async function createEvent(code: string, overrides: Record<string, unknown> = {}) {
  return prisma.liveEvent.create({
    data: {
      code,
      title: code.toUpperCase(),
      type: 'LFA_TOURNAMENT',
      scoreMetric: 'OMEGATSU_COMPLETE',
      status: 'ACTIVE',
      active: true,
      startsAt: new Date('2026-07-20T00:00:00Z'),
      endsAt: new Date('2026-07-25T00:00:00Z'),
      rewardConfigJson: [
        { rankStart: 1, rankEnd: 1, gold: 1000 },
        { rankStart: 2, rankEnd: 3, gold: 400 },
      ],
      ...overrides,
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  const gold = await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'faz4-item-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'Gold (test)',
      status: 'ACTIVE',
      consumable: true,
    },
  });
  goldItemId = gold.id;
  await createUser(USER_A);
  await createUser(USER_B);
  await createUser(USER_C);
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await setEventsFlag(true);
});

describe('events — dark launch', () => {
  it('EVENTS_ENABLED kapalıyken calendar available:false + enroll 404', async () => {
    await createEvent('ev_dark');
    await setEventsFlag(false);
    const cal = await getEventCalendar(USER_A, NOW);
    expect(cal.available).toBe(false);
    await expect(enrollEvent(USER_A, 'ev_dark')).rejects.toMatchObject({ statusCode: 404 });
    await prisma.liveEvent.deleteMany({ where: { code: 'ev_dark' } });
  });
});

describe('events — enroll', () => {
  it('ACTIVE event enroll idempotent; SCHEDULED enroll 409', async () => {
    await createEvent('ev_enroll');
    const r1 = await enrollEvent(USER_A, 'ev_enroll');
    expect(r1.enrolled).toBe(true);
    await enrollEvent(USER_A, 'ev_enroll'); // idempotent — tek entry
    const count = await prisma.userLiveEventEntry.count({
      where: { userId: USER_A, event: { code: 'ev_enroll' } },
    });
    expect(count).toBe(1);

    await createEvent('ev_sched', { status: 'SCHEDULED' });
    await expect(enrollEvent(USER_A, 'ev_sched')).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe('events — score (server-authoritative)', () => {
  it('yalnız enroll edilmiş kullanıcıya + eşleşen metric skor işler', async () => {
    const ev = await createEvent('ev_score');
    await enrollEvent(USER_A, 'ev_score');
    // USER_B enroll DEĞİL
    await tickEventScore(USER_A, 'OMEGATSU_COMPLETE', 1, NOW);
    await tickEventScore(USER_A, 'OMEGATSU_COMPLETE', 1, NOW);
    await tickEventScore(USER_B, 'OMEGATSU_COMPLETE', 1, NOW); // entry yok → no-op
    await tickEventScore(USER_A, 'TRADE_COMPLETE', 1, NOW); // metric uyumsuz → no-op

    const a = await prisma.userLiveEventEntry.findUnique({
      where: { userId_eventId: { userId: USER_A, eventId: ev.id } },
    });
    expect(a?.score).toBe(2);
    const b = await prisma.userLiveEventEntry.findUnique({
      where: { userId_eventId: { userId: USER_B, eventId: ev.id } },
    });
    expect(b).toBeNull();
  });
});

describe('events — leaderboard', () => {
  it('score desc sıralama + rank + me', async () => {
    const ev = await createEvent('ev_lb');
    for (const u of [USER_A, USER_B, USER_C]) await enrollEvent(u, 'ev_lb');
    await prisma.userLiveEventEntry.update({
      where: { userId_eventId: { userId: USER_A, eventId: ev.id } },
      data: { score: 30 },
    });
    await prisma.userLiveEventEntry.update({
      where: { userId_eventId: { userId: USER_B, eventId: ev.id } },
      data: { score: 50 },
    });
    await prisma.userLiveEventEntry.update({
      where: { userId_eventId: { userId: USER_C, eventId: ev.id } },
      data: { score: 10 },
    });
    const lb = await getEventLeaderboard(USER_A, 'ev_lb');
    expect(lb.entries.map(e => e.userId)).toEqual([USER_B, USER_A, USER_C]);
    expect(lb.entries[0].rank).toBe(1);
    expect(lb.me?.rank).toBe(2); // USER_A ikinci
    expect(lb.me?.score).toBe(30);
  });
});

describe('events — settlement', () => {
  it('deterministik rank-based idempotent Gold grant; yalnız SETTLING', async () => {
    const ev = await createEvent('ev_settle', { status: 'SETTLING' });
    for (const u of [USER_A, USER_B, USER_C]) await prisma.userLiveEventEntry.create({
      data: { userId: u, eventId: ev.id, score: u === USER_B ? 100 : u === USER_A ? 60 : 20 },
    });
    const bBefore = await goldBalance(USER_B);
    const aBefore = await goldBalance(USER_A);

    const rewarded = await settleEvent(ev.id, NOW);
    expect(rewarded).toBe(3); // 1: B(1000), 2-3: A(400), C(400)
    expect(await goldBalance(USER_B)).toBe(bBefore + 1000); // rank 1
    expect(await goldBalance(USER_A)).toBe(aBefore + 400); // rank 2

    const ended = await prisma.liveEvent.findUnique({ where: { id: ev.id } });
    expect(ended?.status).toBe('ENDED');

    // idempotent — event ENDED, tekrar settle no-op (0)
    const again = await settleEvent(ev.id, NOW);
    expect(again).toBe(0);
    expect(await goldBalance(USER_B)).toBe(bBefore + 1000); // double YOK
  });
});

describe('events — reconciler', () => {
  it('SCHEDULED→ACTIVE, süresi geçen ACTIVE→SETTLING→settle→ENDED', async () => {
    const sched = await createEvent('ev_rec_sched', {
      status: 'SCHEDULED',
      startsAt: new Date('2026-07-20T00:00:00Z'),
      endsAt: new Date('2026-09-01T00:00:00Z'),
    });
    const expiring = await createEvent('ev_rec_exp', {
      status: 'ACTIVE',
      startsAt: new Date('2026-07-01T00:00:00Z'),
      endsAt: new Date('2026-07-10T00:00:00Z'), // NOW'dan önce → SETTLING→ENDED
      rewardConfigJson: [{ rankStart: 1, rankEnd: 1, gold: 500 }],
    });

    await reconcileEvents(NOW);

    const s = await prisma.liveEvent.findUnique({ where: { id: sched.id } });
    const e = await prisma.liveEvent.findUnique({ where: { id: expiring.id } });
    expect(s?.status).toBe('ACTIVE');
    expect(e?.status).toBe('ENDED'); // ACTIVE→SETTLING→settle→ENDED tek turda
  });

  /**
   * N-26 (2026-08-11) — BAŞ-HATTI TIKANMASI.
   *
   * `reconcileEvents` settle döngüsü tek bir DIŞ `try` içindeydi: ilk
   * etkinliğin settle'ı fırlarsa `catch` yutuyor ve KALAN etkinlikler hiç
   * settle edilmiyordu. Tur saatlik olduğu için, kalıcı bir arıza kuyruğu
   * kalıcı olarak kilitliyordu — bozuk TEK etkinlik, sağlam olanların
   * ödüllerini süresiz erteliyordu.
   *
   * Senaryo: bozuk bir etkinlik (rewardConfigJson geçersiz tipte) ile
   * sağlam bir etkinlik AYNI turda settle olmayı bekliyor. Bozuk olan
   * ALFABETİK/oluşturma sırasıyla ÖNDE. Sağlam olan yine de ENDED olmalı.
   */
  it('BOZUK ETKİNLİK KUYRUĞU KİLİTLEMEZ — sağlam olan yine settle olur', async () => {
    const broken = await createEvent('ev_broken_first', {
      status: 'ACTIVE',
      startsAt: new Date('2026-07-01T00:00:00Z'),
      endsAt: new Date('2026-07-10T00:00:00Z'),
      // Ödül yapılandırması BOZUK: settle sırasında fırlatır.
      rewardConfigJson: { notAnArray: true },
    });
    const healthy = await createEvent('ev_healthy_second', {
      status: 'ACTIVE',
      startsAt: new Date('2026-07-01T00:00:00Z'),
      endsAt: new Date('2026-07-10T00:00:00Z'),
      rewardConfigJson: [{ rankStart: 1, rankEnd: 1, gold: 300 }],
    });

    await reconcileEvents(NOW);

    const h = await prisma.liveEvent.findUnique({ where: { id: healthy.id } });
    // Eski hâlde bozuk olan fırlatınca bu ekran SETTLING'de kalırdı.
    expect(h?.status).toBe('ENDED');

    // Bozuk olan kendi hâlinde kalır (bir sonraki tur yine dener) — ama
    // kimseyi bloklamaz.
    const b = await prisma.liveEvent.findUnique({ where: { id: broken.id } });
    expect(b?.status).not.toBe('ENDED');
  });
});
