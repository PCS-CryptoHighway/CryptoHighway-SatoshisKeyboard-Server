import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import {
  tickOrderContribution,
  recordOrderFeedEvent,
  getOrderStandings,
  settleConvergence,
  utcWeekKey,
  __resetOrderCache,
} from '../../src/features/orders/orders.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * COMMUNITY — Doctrine Orders testleri:
 *  - dark (ORDERS_ENABLED kapalı → available:false; tick no-op)
 *  - Order türetme SERVER-AUTHORITATIVE (sahip olunan identity item'larından)
 *  - katkı yalnız Order'ı olan kullanıcıya (aidiyet kazanılır)
 *  - standings: per-order toplam + üye + PER-CAPITA (azınlık doktrin cezalanmaz)
 *  - me rank
 */

const USER_B = 'ordUserBushido00001';  // 3 BUSHIDO item
const USER_T1 = 'ordUserTempest0001';  // 2 TEMPEST item
const USER_T2 = 'ordUserTempest0002';  // 1 TEMPEST item
const USER_NONE = 'ordUserNoLine00001'; // kimlik item yok
const NOW = new Date('2026-07-21T12:00:00Z'); // Salı → weekKey Pazartesi 2026-07-20

async function setOrdersFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'ORDERS_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'ORDERS_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

async function goldBalance(userId: string): Promise<number> {
  const ui = await prisma.userItem.findFirst({
    where: { userId, item: { itemCode: 'GOLD' } },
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
}

async function createIdentityItem(itemCode: string): Promise<string> {
  const it = await prisma.item.create({
    data: {
      itemCode,
      name: itemCode,
      imageUrl: '',
      description: itemCode,
      status: 'ACTIVE',
      consumable: false,
    },
  });
  return it.id;
}

async function giveItem(userId: string, itemId: string) {
  await prisma.userItem.create({ data: { userId, itemId, quantity: 1, level: 0 } });
}

beforeAll(async () => {
  await resetDatabase();
  for (const u of [USER_B, USER_T1, USER_T2, USER_NONE]) await createUser(u);

  // identity item'ları
  const b1 = await createIdentityItem('BUSHIDO_ZANSHIN_BLADE');
  const b2 = await createIdentityItem('BUSHIDO_ENSO_BRUSH');
  const b3 = await createIdentityItem('BUSHIDO_MUSHIN_KEYS');
  const t1 = await createIdentityItem('TEMPEST_SUSANOO_BANNER');
  const t2 = await createIdentityItem('TEMPEST_RAIJIN_KEYS');

  // USER_B → 3 BUSHIDO → BUSHIDO
  await giveItem(USER_B, b1);
  await giveItem(USER_B, b2);
  await giveItem(USER_B, b3);
  // USER_T1 → 2 TEMPEST, USER_T2 → 1 TEMPEST → TEMPEST
  await giveItem(USER_T1, t1);
  await giveItem(USER_T1, t2);
  await giveItem(USER_T2, t1);
  // USER_NONE → hiçbiri
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await setOrdersFlag(true);
  __resetOrderCache();
});

describe('orders — dark launch', () => {
  it('ORDERS_ENABLED kapalıyken standings available:false + tick no-op', async () => {
    await setOrdersFlag(false);
    const st = await getOrderStandings(USER_B, NOW);
    expect(st.available).toBe(false);
    await tickOrderContribution(USER_B, 'OMEGATSU_COMPLETE', NOW);
    const rows = await prisma.orderContribution.count();
    expect(rows).toBe(0);
  });
});

describe('orders — katkı + türetme', () => {
  it('katkı yalnız Order sahibi kullanıcıya; NONE no-op', async () => {
    await tickOrderContribution(USER_B, 'OMEGATSU_COMPLETE', NOW); // BUSHIDO +1
    await tickOrderContribution(USER_B, 'LFA_DROP', NOW); // BUSHIDO +2 → 3
    await tickOrderContribution(USER_NONE, 'OMEGATSU_COMPLETE', NOW); // Order yok → no-op

    const weekKey = utcWeekKey(NOW);
    const b = await prisma.orderContribution.findUnique({
      where: { order_weekKey_userId: { order: 'BUSHIDO', weekKey, userId: USER_B } },
    });
    expect(b?.points).toBe(3);
    const none = await prisma.orderContribution.count({ where: { userId: USER_NONE } });
    expect(none).toBe(0);
  });
});

describe('orders — standings (per-capita normalize)', () => {
  it('per-order toplam + üye + per-capita; azınlık doktrin per-capita ile lider olabilir', async () => {
    await prisma.orderContribution.deleteMany({}); // temiz senaryo (önceki testten bağımsız)
    // BUSHIDO: USER_B tek üye, 100 puan → per-capita 100
    await prisma.orderContribution.create({
      data: { order: 'BUSHIDO', weekKey: utcWeekKey(NOW), userId: USER_B, points: 100 },
    });
    // TEMPEST: 2 üye toplam 120 → per-capita 60 (toplam yüksek ama per-capita düşük)
    await prisma.orderContribution.create({
      data: { order: 'TEMPEST', weekKey: utcWeekKey(NOW), userId: USER_T1, points: 80 },
    });
    await prisma.orderContribution.create({
      data: { order: 'TEMPEST', weekKey: utcWeekKey(NOW), userId: USER_T2, points: 40 },
    });

    const st = await getOrderStandings(USER_T1, NOW);
    expect(st.available).toBe(true);
    const bushido = st.orders!.find(o => o.order === 'BUSHIDO')!;
    const tempest = st.orders!.find(o => o.order === 'TEMPEST')!;
    expect(bushido).toMatchObject({ points: 100, members: 1, perCapita: 100 });
    expect(tempest).toMatchObject({ points: 120, members: 2, perCapita: 60 });
    // Convergence lideri (sort) = BUSHIDO (per-capita 100 > 60) — azınlık kazanır
    expect(st.orders![0].order).toBe('BUSHIDO');
    // me = USER_T1 (TEMPEST, 80 puan, rank 1 kendi order'ında)
    expect(st.me).toMatchObject({ order: 'TEMPEST', points: 80, rank: 1 });
  });
});

describe('orders — feed + vanguard (Faz 2)', () => {
  it('feed rezonanslı anları döner; vanguard top katkıcı (isMe)', async () => {
    await prisma.orderFeedEvent.deleteMany({});
    await prisma.orderContribution.deleteMany({});
    await prisma.orderContribution.create({
      data: { order: 'BUSHIDO', weekKey: utcWeekKey(NOW), userId: USER_B, points: 200 },
    });
    await recordOrderFeedEvent(USER_B, 'CHAIN', '500-chain', NOW);
    await recordOrderFeedEvent(USER_B, 'DROP', 'Ancient drop', NOW);

    const st = await getOrderStandings(USER_B, NOW); // USER_B = BUSHIDO
    expect(st.feed?.length).toBe(2);
    expect(st.feed?.map(f => f.label)).toEqual(expect.arrayContaining(['500-chain', 'Ancient drop']));
    expect(st.vanguard?.[0]).toMatchObject({ rank: 1, points: 200, isMe: true });
  });
});

describe('orders — joined feed (yeni üye karşılama)', () => {
  const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
  it('ilk katkıda membership + JOIN feed; ikinci katkıda yeni JOIN yok', async () => {
    __resetOrderCache();
    await prisma.orderMembership.deleteMany({});
    await prisma.orderFeedEvent.deleteMany({});

    await tickOrderContribution(USER_B, 'OMEGATSU_COMPLETE', NOW); // ilk → join
    await wait(60); // recordOrderFeedEvent fire-and-forget settle
    const mem = await prisma.orderMembership.findUnique({ where: { userId: USER_B } });
    expect(mem?.order).toBe('BUSHIDO');
    expect(await prisma.orderFeedEvent.count({ where: { kind: 'JOIN' } })).toBe(1);

    __resetOrderCache(); // cache temizle ama membership DB'de kalıcı
    await tickOrderContribution(USER_B, 'OMEGATSU_COMPLETE', NOW); // ikinci → join YOK
    await wait(60);
    expect(await prisma.orderFeedEvent.count({ where: { kind: 'JOIN' } })).toBe(1);
  });
});

describe('orders — Convergence settlement (Faz 3)', () => {
  const PAST_WEEK = '2026-07-06';
  beforeAll(async () => {
    await prisma.item.upsert({
      where: { itemCode: 'GOLD' },
      update: {},
      create: {
        id: 'ord-gold', itemCode: 'GOLD', name: 'Gold', imageUrl: '',
        description: 'g', status: 'ACTIVE', consumable: true,
      },
    });
  });

  it('per-capita kazanan üyeleri capped Gold alır; idempotent; lastWin', async () => {
    // BUSHIDO: USER_B 100 (1 üye) → per-capita 100 (KAZANIR)
    await prisma.orderContribution.create({ data: { order: 'BUSHIDO', weekKey: PAST_WEEK, userId: USER_B, points: 100 } });
    // TEMPEST: 2 üye toplam 120 → per-capita 60
    await prisma.orderContribution.create({ data: { order: 'TEMPEST', weekKey: PAST_WEEK, userId: USER_T1, points: 80 } });
    await prisma.orderContribution.create({ data: { order: 'TEMPEST', weekKey: PAST_WEEK, userId: USER_T2, points: 40 } });

    const before = await goldBalance(USER_B);
    const rewarded = await settleConvergence(PAST_WEEK, NOW);
    expect(rewarded).toBe(1); // BUSHIDO kazandı (per-capita 100 > 60), 1 üye
    expect(await goldBalance(USER_B)).toBe(before + 250);
    expect(await goldBalance(USER_T1)).toBe(0); // TEMPEST kaybetti → yok

    // idempotent — ikinci settle no-op, double yok
    const again = await settleConvergence(PAST_WEEK, NOW);
    expect(again).toBe(0);
    expect(await goldBalance(USER_B)).toBe(before + 250);

    // Crest kazanıldı (satılmaz onur) — kazanan üye
    const crest = await prisma.userOrderCrest.findUnique({
      where: { userId_weekKey: { userId: USER_B, weekKey: PAST_WEEK } },
    });
    expect(crest?.order).toBe('BUSHIDO');
    // TEMPEST üyesine crest YOK (kaybetti)
    const loserCrest = await prisma.userOrderCrest.count({ where: { userId: USER_T1 } });
    expect(loserCrest).toBe(0);

    // lastWin + crests — USER_B (BUSHIDO) standings'te
    const st = await getOrderStandings(USER_B, NOW);
    expect(st.lastWin).toMatchObject({ order: 'BUSHIDO', weekKey: PAST_WEEK });
    expect(st.crests).toBe(1);
  });
});
