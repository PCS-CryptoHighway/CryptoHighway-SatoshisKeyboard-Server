jest.mock('bullmq', () => ({
  Queue: class {
    add = jest.fn().mockResolvedValue(undefined);
    addBulk = jest.fn().mockResolvedValue(undefined);
  },
  Worker: class {},
}));

jest.mock('../../src/core/config/redis', () => ({
  publisher: {
    publish: jest.fn().mockResolvedValue(1),
  },
}));

jest.mock('../../src/features/leaderboard/leaderboard.queue', () => ({
  LEADERBOARD_QUEUE_NAME: 'leaderboard_entry',
  leaderboardQueue: {
    add: jest.fn().mockResolvedValue(undefined),
    addBulk: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../src/features/leverage/binance/binance.service', () => ({
  getCurrentPrice: jest.fn(),
}));

import request from 'supertest';
import { Decimal } from '@prisma/client/runtime/library';
import { OrderSource, PositionStatus } from '@prisma/client';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { bearerToken, signInAs, TestAuthSession } from '../helpers/auth';
import { getCurrentPrice } from '../../src/features/leverage/binance/binance.service';
import { reserveFunds } from '../../src/features/memoryCore/memoryCore.service';

const USER_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';

const mockedGetCurrentPrice = getCurrentPrice as jest.MockedFunction<typeof getCurrentPrice>;

async function getSignalOpenPositions() {
  return prisma.position.findMany({
    where: {
      userId: USER_ID,
      source: OrderSource.SIGNAL,
      status: PositionStatus.OPEN,
    },
    orderBy: { symbol: 'asc' },
  });
}

async function getSignalClosedPositionsCount() {
  return prisma.position.count({
    where: {
      userId: USER_ID,
      source: OrderSource.SIGNAL,
      status: PositionStatus.CLOSED,
    },
  });
}

async function increaseMainBalance(userId: string, amount: number) {
  const memoryCore = await prisma.memoryCore.findUnique({
    where: { userId },
    include: { poolBalances: true },
  });
  if (!memoryCore) throw new Error('memoryCore not found');
  const main = memoryCore.poolBalances.find(pb => pb.pool === 'MAIN');
  if (!main) throw new Error('main pool not found');

  await prisma.memoryCorePoolBalance.update({
    where: { memoryCoreId_pool: { memoryCoreId: memoryCore.id, pool: 'MAIN' } },
    data: {
      usdBalance: main.usdBalance.plus(amount),
    },
  });
}

async function increasePoolBalance(userId: string, pool: 'MAIN' | 'ACTIVITY', amount: number) {
  const memoryCore = await prisma.memoryCore.findUnique({
    where: { userId },
    include: { poolBalances: true },
  });
  if (!memoryCore) throw new Error('memoryCore not found');
  const target = memoryCore.poolBalances.find(pb => pb.pool === pool);
  if (!target) throw new Error(`${pool.toLowerCase()} pool not found`);

  await prisma.memoryCorePoolBalance.update({
    where: { memoryCoreId_pool: { memoryCoreId: memoryCore.id, pool } },
    data: {
      usdBalance: target.usdBalance.plus(amount),
    },
  });
}

async function createSignalAsAdmin(idToken: string, assets: Array<{ symbol: string; percentage: number }>) {
  return request(app)
    .post('/signals')
    .set('Authorization', bearerToken(idToken))
    .send({
      truePositionLabel: 'LONG',
      currentMarket: 'BULLISH',
      marketTrend: 'UPTREND',
      trendValue: 0.8,
      mediumTermProbability: 'HIGH',
      mtpiValue: 0.75,
      longTermProbability: 'HIGH',
      ltpiValue: 0.7,
      description: 'Signal test payload',
      assets,
    });
}

const ALL_POOLS = ['MAIN', 'ACTIVITY', 'TERMINAL', 'MARKET'] as const;

async function ensureMemoryCorePoolState(memoryCore: { id: string; usdBalance?: number; usdReserved?: number }) {
  const mainBalance = memoryCore.usdBalance ?? 0;
  const mainReserved = memoryCore.usdReserved ?? 0;

  for (const pool of ALL_POOLS) {
    await prisma.memoryCorePoolBalance.upsert({
      where: {
        memoryCoreId_pool: {
          memoryCoreId: memoryCore.id,
          pool,
        },
      },
      update: {},
      create: {
        memoryCoreId: memoryCore.id,
        pool,
        usdBalance: pool === 'MAIN' ? mainBalance : 0,
        usdReserved: pool === 'MAIN' ? mainReserved : 0,
      },
    });

    await prisma.memoryCoreDistribution.upsert({
      where: {
        memoryCoreId_pool: {
          memoryCoreId: memoryCore.id,
          pool,
        },
      },
      update: {},
      create: {
        memoryCoreId: memoryCore.id,
        pool,
        percentage: pool === 'MAIN' ? 100 : 0,
      },
    });
  }
}

async function seedMemoryCoreForUser(userId: string) {
  const memoryCore = await prisma.memoryCore.upsert({
    where: { userId },
    update: {},
    create: {
      id: `memoryCore-${userId}`,
      userId,
      mode: 'CROSS',
      distributionType: 'MANUAL',
    },
  });

  await ensureMemoryCorePoolState({
    id: memoryCore.id,
    usdBalance: 1000,
    usdReserved: 0,
  });
}

async function setIsolatedActivityOnlyBalance(userId: string, activityBalance: number) {
  const memoryCore = await prisma.memoryCore.findUnique({
    where: { userId },
    include: { poolBalances: true },
  });
  if (!memoryCore) throw new Error('memoryCore not found');

  await prisma.memoryCore.update({
    where: { id: memoryCore.id },
    data: { mode: 'ISOLATED' },
  });

  for (const pb of memoryCore.poolBalances) {
    const nextBalance = pb.pool === 'ACTIVITY' ? activityBalance : 0;
    await prisma.memoryCorePoolBalance.update({
      where: { memoryCoreId_pool: { memoryCoreId: memoryCore.id, pool: pb.pool } },
      data: { usdBalance: nextBalance, usdReserved: 0 },
    });
  }
}

async function reserveFromPool(userId: string, amount: number, pool: 'MAIN' | 'ACTIVITY') {
  await prisma.$transaction(async tx => {
    await reserveFunds(tx, {
      userId,
      amount: new Decimal(amount),
      pool,
    });
  });
}

describe('Signal Apply Flow API', () => {
  let user: TestAuthSession;
  let admin: TestAuthSession;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockedGetCurrentPrice.mockResolvedValue(new Decimal('100'));

    await resetDatabase();
    await seed();
    await seedMemoryCoreForUser(USER_ID);

    user = await signInAs('user@cryptohighway.com');
    admin = await signInAs('adminuser@cryptohighway.com');

    const signalRes = await createSignalAsAdmin(admin.idToken, [
      { symbol: 'BTCUSDT', percentage: 55 },
      { symbol: 'ETHUSDT', percentage: 30 },
      { symbol: 'SOLUSDT', percentage: 15 },
    ]);
    expect(signalRes.status).toBe(201);
  }, 60000);

  it('should open signal positions once and return no-op when re-applied with same signal', async () => {
    const firstApply = await request(app)
      .post('/signals/apply')
      .set('Authorization', bearerToken(user.idToken));

    expect(firstApply.status).toBe(200);
    expect(firstApply.body.data.applied).toBe(true);

    const firstPositions = await getSignalOpenPositions();
    expect(firstPositions.length).toBeGreaterThan(0);

    const secondApply = await request(app)
      .post('/signals/apply')
      .set('Authorization', bearerToken(user.idToken));

    expect(secondApply.status).toBe(200);
    expect(secondApply.body.data.applied).toBe(false);
    expect(secondApply.body.data.action).toBe('NOOP_ALREADY_APPLIED');

    const secondPositions = await getSignalOpenPositions();
    expect(secondPositions.map(p => p.id)).toEqual(firstPositions.map(p => p.id));
  });

  it('should scale existing signal positions when new balance is added', async () => {
    await request(app).post('/signals/apply').set('Authorization', bearerToken(user.idToken)).expect(200);

    const before = await getSignalOpenPositions();
    const beforeTotalMargin = before.reduce((sum, p) => sum + Number(p.marginUsd), 0);

    await increaseMainBalance(USER_ID, 500);

    const applyAfterTopup = await request(app)
      .post('/signals/apply')
      .set('Authorization', bearerToken(user.idToken));

    expect(applyAfterTopup.status).toBe(200);
    expect(applyAfterTopup.body.data.applied).toBe(true);
    expect(applyAfterTopup.body.data.action).toBe('SCALED_WITH_NEW_BALANCE');

    const after = await getSignalOpenPositions();
    const afterTotalMargin = after.reduce((sum, p) => sum + Number(p.marginUsd), 0);

    expect(after.length).toBe(before.length);
    expect(after.map(p => p.id)).toEqual(before.map(p => p.id));
    expect(afterTotalMargin).toBeGreaterThan(beforeTotalMargin);
  });

  it('should use MAIN (cross shared pool) when memoryCore mode is CROSS even if signal sends ACTIVITY pool', async () => {
    await request(app).post('/signals/apply').set('Authorization', bearerToken(user.idToken)).expect(200);

    const beforePositions = await getSignalOpenPositions();
    const beforeTotalMargin = beforePositions.reduce((sum, p) => sum + Number(p.marginUsd), 0);

    await increasePoolBalance(USER_ID, 'ACTIVITY', 500);

    const applyAfterActivityTopup = await request(app)
      .post('/signals/apply')
      .set('Authorization', bearerToken(user.idToken));

    expect(applyAfterActivityTopup.status).toBe(200);
    expect(applyAfterActivityTopup.body.data.applied).toBe(false);
    expect(applyAfterActivityTopup.body.data.action).toBe('NOOP_ALREADY_APPLIED');

    await increasePoolBalance(USER_ID, 'MAIN', 500);

    const applyAfterMainTopup = await request(app)
      .post('/signals/apply')
      .set('Authorization', bearerToken(user.idToken));

    expect(applyAfterMainTopup.status).toBe(200);
    expect(applyAfterMainTopup.body.data.applied).toBe(true);
    expect(applyAfterMainTopup.body.data.action).toBe('SCALED_WITH_NEW_BALANCE');

    const afterPositions = await getSignalOpenPositions();
    const afterTotalMargin = afterPositions.reduce((sum, p) => sum + Number(p.marginUsd), 0);

    expect(afterTotalMargin).toBeGreaterThan(beforeTotalMargin);
  });

  it('should rotate positions on signal composition change and keep history endpoint available to user', async () => {
    await request(app).post('/signals/apply').set('Authorization', bearerToken(user.idToken)).expect(200);

    const beforeClosedCount = await getSignalClosedPositionsCount();

    const createSignalResponse = await createSignalAsAdmin(admin.idToken, [
      { symbol: 'BTCUSDT', percentage: 100 },
    ]);

    expect(createSignalResponse.status).toBe(201);

    const rotateApply = await request(app)
      .post('/signals/apply')
      .set('Authorization', bearerToken(user.idToken));

    expect(rotateApply.status).toBe(200);
    expect(rotateApply.body.data.applied).toBe(true);
    expect(rotateApply.body.data.action).toBe('ROTATED_TO_NEW_SIGNAL');

    const afterClosedCount = await getSignalClosedPositionsCount();
    expect(afterClosedCount).toBeGreaterThan(beforeClosedCount);

    const historyRes = await request(app)
      .get('/signals/history')
      .set('Authorization', bearerToken(user.idToken));

    expect(historyRes.status).toBe(200);
    expect(Array.isArray(historyRes.body.data)).toBe(true);

    const includeCurrentRes = await request(app)
      .get('/signals/history?includeCurrent=true')
      .set('Authorization', bearerToken(user.idToken));

    expect(includeCurrentRes.status).toBe(200);
    expect(includeCurrentRes.body.data.length).toBeGreaterThanOrEqual(historyRes.body.data.length);
  });

  it('should return warning when manually closing a signal position', async () => {
    await request(app).post('/signals/apply').set('Authorization', bearerToken(user.idToken)).expect(200);

    const [position] = await getSignalOpenPositions();
    expect(position).toBeTruthy();

    const closeRes = await request(app)
      .post(`/positions/${position.id}/close`)
      .set('Authorization', bearerToken(user.idToken));

    expect(closeRes.status).toBe(200);
    expect(closeRes.body.warning).toBe('Sinyallerin dışında hareket ediyorsunuz. Bu oyun deneyimi size aittir.');
  });

  it('should use ACTIVITY pool when memoryCore mode is ISOLATED', async () => {
    await setIsolatedActivityOnlyBalance(USER_ID, 1000);

    const memoryCoreBefore = await prisma.memoryCore.findUnique({
      where: { userId: USER_ID },
      include: { poolBalances: true },
    });
    const mainBefore = memoryCoreBefore!.poolBalances.find(pb => pb.pool === 'MAIN')!;
    const activityBefore = memoryCoreBefore!.poolBalances.find(pb => pb.pool === 'ACTIVITY')!;

    const applyRes = await request(app)
      .post('/signals/apply')
      .set('Authorization', bearerToken(user.idToken));

    expect(applyRes.status).toBe(200);
    expect(applyRes.body.data.applied).toBe(true);

    const memoryCoreAfter = await prisma.memoryCore.findUnique({
      where: { userId: USER_ID },
      include: { poolBalances: true },
    });
    const mainAfter = memoryCoreAfter!.poolBalances.find(pb => pb.pool === 'MAIN')!;
    const activityAfter = memoryCoreAfter!.poolBalances.find(pb => pb.pool === 'ACTIVITY')!;

    expect(Number(mainAfter.usdBalance)).toBe(Number(mainBefore.usdBalance));
    expect(Number(activityAfter.usdBalance)).toBeLessThan(Number(activityBefore.usdBalance));
  });

  it('should not treat reserved movement as topup in ISOLATED ACTIVITY mode', async () => {
    await setIsolatedActivityOnlyBalance(USER_ID, 1000);
    await request(app).post('/signals/apply').set('Authorization', bearerToken(user.idToken)).expect(200);

    const beforePositions = await getSignalOpenPositions();
    const beforeTotalMargin = beforePositions.reduce((sum, p) => sum + Number(p.marginUsd), 0);

    await reserveFromPool(USER_ID, 1, 'ACTIVITY');

    const applyAfterReserve = await request(app)
      .post('/signals/apply')
      .set('Authorization', bearerToken(user.idToken));

    expect(applyAfterReserve.status).toBe(200);
    expect(applyAfterReserve.body.data.applied).toBe(false);
    expect(applyAfterReserve.body.data.action).toBe('NOOP_ALREADY_APPLIED');

    const afterPositions = await getSignalOpenPositions();
    const afterTotalMargin = afterPositions.reduce((sum, p) => sum + Number(p.marginUsd), 0);

    expect(afterTotalMargin).toBe(beforeTotalMargin);
    expect(afterPositions.map(p => p.id)).toEqual(beforePositions.map(p => p.id));
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });
});
