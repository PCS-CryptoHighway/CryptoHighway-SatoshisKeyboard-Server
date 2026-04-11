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
import { PositionSide, PositionStatus } from '@prisma/client';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { signInAs, bearerToken, TestAuthSession } from '../helpers/auth';
import { getCurrentPrice } from '../../src/features/leverage/binance/binance.service';

const USER_1_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';
const GOLD_ITEM_ID = 'leverage-fee-gold-item';

const mockedGetCurrentPrice = getCurrentPrice as jest.MockedFunction<typeof getCurrentPrice>;

const priceMap: Record<string, string> = {
  BTCUSDT: '100',
  ETHUSDT: '100',
};

function setPrice(symbol: string, price: string) {
  priceMap[symbol] = price;
}

async function getMemoryCore(userId: string) {
  const memoryCore = await prisma.memoryCore.findUnique({
    where: { userId },
    include: { poolBalances: true },
  });
  if (!memoryCore) throw new Error(`memoryCore not found for user ${userId}`);
  const mainPool = memoryCore.poolBalances.find(p => p.pool === 'MAIN');
  if (!mainPool) throw new Error(`MAIN pool not found for memoryCore ${memoryCore.id}`);
  return {
    ...memoryCore,
    usdBalance: mainPool.usdBalance,
    usdReserved: mainPool.usdReserved,
  };
}

async function getPoolState(userId: string, pool: 'MAIN' | 'ACTIVITY' | 'TERMINAL' | 'MARKET') {
  const memoryCore = await prisma.memoryCore.findUnique({
    where: { userId },
    include: { poolBalances: true },
  });
  if (!memoryCore) throw new Error(`memoryCore not found for user ${userId}`);
  const poolBalance = memoryCore.poolBalances.find(p => p.pool === pool);
  if (!poolBalance) throw new Error(`${pool} pool not found for memoryCore ${memoryCore.id}`);
  return poolBalance;
}

async function setIsolatedMarketOnlyBalance(userId: string, marketBalance: number) {
  const memoryCore = await prisma.memoryCore.findUnique({
    where: { userId },
    include: { poolBalances: true },
  });
  if (!memoryCore) throw new Error(`memoryCore not found for user ${userId}`);

  await prisma.memoryCore.update({
    where: { id: memoryCore.id },
    data: { mode: 'ISOLATED' },
  });

  for (const pb of memoryCore.poolBalances) {
    await prisma.memoryCorePoolBalance.update({
      where: { memoryCoreId_pool: { memoryCoreId: memoryCore.id, pool: pb.pool } },
      data: {
        usdBalance: pb.pool === 'MARKET' ? marketBalance : 0,
        usdReserved: 0,
      },
    });
  }
}

async function getGoldQty(userId: string) {
  const item = await prisma.userItem.findUnique({
    where: {
      user_item_unique_user_item: {
        userId,
        itemId: GOLD_ITEM_ID,
        level: 0,
      },
    },
  });
  return item?.quantity ?? 0;
}

async function seedGoldForUser(userId: string, quantity: number) {
  await prisma.item.upsert({
    where: { id: GOLD_ITEM_ID },
    update: {},
    create: {
      id: GOLD_ITEM_ID,
      name: 'Gold Fee Item',
      imageUrl: 'https://example.com/gold.png',
      itemCode: 'GOLD',
      consumable: false,
      description: 'Fee item for leverage tests',
      status: 'ACTIVE',
    },
  });

  await prisma.userItem.upsert({
    where: {
      user_item_unique_user_item: {
        userId,
        itemId: GOLD_ITEM_ID,
        level: 0,
      },
    },
    update: { quantity },
    create: {
      userId,
      itemId: GOLD_ITEM_ID,
      quantity,
      level: 0,
    },
  });
}

const ALL_POOLS = ['MAIN', 'ACTIVITY', 'TERMINAL', 'MARKET'] as const;

async function ensureMemoryCorePoolState(memoryCore: {
  id: string;
  usdBalance?: string | number;
  usdReserved?: string | number;
}) {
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

describe('Leverage MemoryCore Flow API', () => {
  let user: TestAuthSession;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockedGetCurrentPrice.mockImplementation(async symbol => {
      const price = priceMap[symbol] ?? '100';
      return new Decimal(price);
    });

    await resetDatabase();
    await seed();
    await seedMemoryCoreForUser(USER_1_ID);
    await seedGoldForUser(USER_1_ID, 1000);
    user = await signInAs('user@cryptohighway.com');

    setPrice('BTCUSDT', '100');
    setPrice('ETHUSDT', '100');
  }, 60000);

  it('LIMIT (<100x) should reserve/release USD and not consume GOLD', async () => {
    const beforeMemoryCore = await getMemoryCore(USER_1_ID);
    const beforeGold = await getGoldQty(USER_1_ID);

    const createRes = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'BTCUSDT',
        side: 'LONG',
        type: 'LIMIT',
        mode: 'MARKET',
        price: '100',
        marginUsd: '100',
        leverage: 50,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe('PENDING');

    const midMemoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(midMemoryCore.usdBalance)).toBe(Number(beforeMemoryCore.usdBalance) - 100);
    expect(Number(midMemoryCore.usdReserved)).toBe(Number(beforeMemoryCore.usdReserved) + 100);
    expect(await getGoldQty(USER_1_ID)).toBe(beforeGold);

    const closeRes = await request(app)
      .post(`/orders/${createRes.body.data.id}/close`)
      .set('Authorization', bearerToken(user.idToken));

    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.status).toBe('CANCELED');

    const afterMemoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(afterMemoryCore.usdBalance)).toBe(Number(beforeMemoryCore.usdBalance));
    expect(Number(afterMemoryCore.usdReserved)).toBe(Number(beforeMemoryCore.usdReserved));
    expect(await getGoldQty(USER_1_ID)).toBe(beforeGold);
  });

  it('LIMIT (>=100x) should consume fee, and cancel should refund fee + release reserve', async () => {
    const beforeMemoryCore = await getMemoryCore(USER_1_ID);
    const beforeGold = await getGoldQty(USER_1_ID);

    const createRes = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'BTCUSDT',
        side: 'LONG',
        type: 'LIMIT',
        mode: 'MARKET',
        price: '100',
        marginUsd: '150',
        leverage: 100,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe('PENDING');

    const midMemoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(midMemoryCore.usdBalance)).toBe(Number(beforeMemoryCore.usdBalance) - 150);
    expect(Number(midMemoryCore.usdReserved)).toBe(Number(beforeMemoryCore.usdReserved) + 150);
    expect(await getGoldQty(USER_1_ID)).toBe(beforeGold - 1);

    const closeRes = await request(app)
      .post(`/orders/${createRes.body.data.id}/close`)
      .set('Authorization', bearerToken(user.idToken));

    expect(closeRes.status).toBe(200);

    const afterMemoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(afterMemoryCore.usdBalance)).toBe(Number(beforeMemoryCore.usdBalance));
    expect(Number(afterMemoryCore.usdReserved)).toBe(Number(beforeMemoryCore.usdReserved));
    expect(await getGoldQty(USER_1_ID)).toBe(beforeGold);
  });

  it('LIMIT should return clear INSUFFICIENT_USD when USD is not enough', async () => {
    const beforeMemoryCore = await getMemoryCore(USER_1_ID);
    const beforeGold = await getGoldQty(USER_1_ID);

    const res = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'BTCUSDT',
        side: 'LONG',
        type: 'LIMIT',
        mode: 'MARKET',
        price: '100',
        marginUsd: '5000',
        leverage: 100,
      });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INSUFFICIENT_USD');

    const afterMemoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(afterMemoryCore.usdBalance)).toBe(Number(beforeMemoryCore.usdBalance));
    expect(Number(afterMemoryCore.usdReserved)).toBe(Number(beforeMemoryCore.usdReserved));
    expect(await getGoldQty(USER_1_ID)).toBe(beforeGold);
  });

  it('LIMIT should return clear INSUFFICIENT_GOLD when fee item is not enough', async () => {
    await seedGoldForUser(USER_1_ID, 0);
    const beforeMemoryCore = await getMemoryCore(USER_1_ID);

    const res = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'BTCUSDT',
        side: 'LONG',
        type: 'LIMIT',
        mode: 'MARKET',
        price: '100',
        marginUsd: '100',
        leverage: 100,
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INSUFFICIENT_GOLD');

    const afterMemoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(afterMemoryCore.usdBalance)).toBe(Number(beforeMemoryCore.usdBalance));
    expect(Number(afterMemoryCore.usdReserved)).toBe(Number(beforeMemoryCore.usdReserved));
  });

  it('MARKET should open position and reduce balance (reserved drained), then close with profit', async () => {
    const beforeMemoryCore = await getMemoryCore(USER_1_ID);
    const beforeGold = await getGoldQty(USER_1_ID);

    setPrice('BTCUSDT', '100');
    const createRes = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'BTCUSDT',
        side: 'LONG',
        type: 'MARKET',
        mode: 'MARKET',
        marginUsd: '200',
        leverage: 100,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe('FILLED');

    const openedMemoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(openedMemoryCore.usdBalance)).toBe(Number(beforeMemoryCore.usdBalance) - 200);
    expect(Number(openedMemoryCore.usdReserved)).toBe(0);
    expect(await getGoldQty(USER_1_ID)).toBe(beforeGold - 1);

    const position = await prisma.position.findUnique({
      where: { orderId: createRes.body.data.id },
    });
    expect(position).toBeTruthy();

    setPrice('BTCUSDT', '120');
    const closeRes = await request(app)
      .post(`/positions/${position!.id}/close`)
      .set('Authorization', bearerToken(user.idToken));

    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.status).toBe('CLOSED');

    const afterMemoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(afterMemoryCore.usdReserved)).toBe(0);
    expect(Number(afterMemoryCore.usdBalance)).toBe(5000);
  });

  it('MARKET should close with loss and keep only post-open balance when refund becomes zero', async () => {
    setPrice('BTCUSDT', '100');

    const createRes = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'BTCUSDT',
        side: 'LONG',
        type: 'MARKET',
        mode: 'MARKET',
        marginUsd: '200',
        leverage: 100,
      });
    expect(createRes.status).toBe(201);

    const position = await prisma.position.findUnique({
      where: { orderId: createRes.body.data.id },
    });
    expect(position).toBeTruthy();

    setPrice('BTCUSDT', '99');
    const closeRes = await request(app)
      .post(`/positions/${position!.id}/close`)
      .set('Authorization', bearerToken(user.idToken));

    expect(closeRes.status).toBe(200);

    const afterMemoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(afterMemoryCore.usdBalance)).toBe(800);
    expect(Number(afterMemoryCore.usdReserved)).toBe(0);
  });

  it('MARKET should return INSUFFICIENT_USD when margin cannot be reserved', async () => {
    const beforeMemoryCore = await getMemoryCore(USER_1_ID);
    const beforeGold = await getGoldQty(USER_1_ID);

    const res = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'BTCUSDT',
        side: 'LONG',
        type: 'MARKET',
        mode: 'MARKET',
        marginUsd: '5000',
        leverage: 100,
      });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INSUFFICIENT_USD');

    const afterMemoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(afterMemoryCore.usdBalance)).toBe(Number(beforeMemoryCore.usdBalance));
    expect(Number(afterMemoryCore.usdReserved)).toBe(Number(beforeMemoryCore.usdReserved));
    expect(await getGoldQty(USER_1_ID)).toBe(beforeGold);
  });

  it('MARKET should return INSUFFICIENT_GOLD when fee item is missing', async () => {
    await seedGoldForUser(USER_1_ID, 0);
    const beforeMemoryCore = await getMemoryCore(USER_1_ID);

    const res = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'BTCUSDT',
        side: 'LONG',
        type: 'MARKET',
        mode: 'MARKET',
        marginUsd: '100',
        leverage: 100,
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INSUFFICIENT_GOLD');

    const afterMemoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(afterMemoryCore.usdBalance)).toBe(Number(beforeMemoryCore.usdBalance));
    expect(Number(afterMemoryCore.usdReserved)).toBe(Number(beforeMemoryCore.usdReserved));
  });

  it('1000x leverage should apply fee rule (10 GOLD) for LIMIT and MARKET', async () => {
    const beforeGold = await getGoldQty(USER_1_ID);

    const limitRes = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'BTCUSDT',
        side: 'LONG',
        type: 'LIMIT',
        mode: 'MARKET',
        price: '100',
        marginUsd: '10',
        leverage: 1000,
      });
    expect(limitRes.status).toBe(201);
    expect(await getGoldQty(USER_1_ID)).toBe(beforeGold - 10);

    await request(app)
      .post(`/orders/${limitRes.body.data.id}/close`)
      .set('Authorization', bearerToken(user.idToken))
      .expect(200);
    expect(await getGoldQty(USER_1_ID)).toBe(beforeGold);

    const marketRes = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'ETHUSDT',
        side: 'LONG',
        type: 'MARKET',
        mode: 'MARKET',
        marginUsd: '10',
        leverage: 1000,
      });
    expect(marketRes.status).toBe(201);
    expect(await getGoldQty(USER_1_ID)).toBe(beforeGold - 10);
  });

  it('should list orders and positions with status/source filters', async () => {
    const limitRes = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'BTCUSDT',
        side: 'LONG',
        type: 'LIMIT',
        mode: 'MARKET',
        price: '100',
        marginUsd: '50',
        leverage: 50,
      });
    expect(limitRes.status).toBe(201);

    const marketRes = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'ETHUSDT',
        side: 'SHORT',
        type: 'MARKET',
        mode: 'MARKET',
        marginUsd: '60',
        leverage: 50,
      });
    expect(marketRes.status).toBe(201);

    const openedPosition = await prisma.position.findUnique({
      where: { orderId: marketRes.body.data.id },
    });
    expect(openedPosition).toBeTruthy();

    const closePositionRes = await request(app)
      .post(`/positions/${openedPosition!.id}/close`)
      .set('Authorization', bearerToken(user.idToken));
    expect(closePositionRes.status).toBe(200);

    const pendingOrders = await request(app)
      .get('/orders?query=status==PENDING')
      .set('Authorization', bearerToken(user.idToken));
    expect(pendingOrders.status).toBe(200);
    expect(pendingOrders.body.data.every((o: any) => o.status === 'PENDING')).toBe(true);

    const filledOrders = await request(app)
      .get('/orders?query=status==FILLED')
      .set('Authorization', bearerToken(user.idToken));
    expect(filledOrders.status).toBe(200);
    expect(filledOrders.body.data.every((o: any) => o.status === 'FILLED')).toBe(true);

    const openPositions = await request(app)
      .get('/positions?query=status==OPEN')
      .set('Authorization', bearerToken(user.idToken));
    expect(openPositions.status).toBe(200);
    expect(openPositions.body.data.every((p: any) => p.status === 'OPEN')).toBe(true);

    const closedPositions = await request(app)
      .get('/positions?query=status==CLOSED')
      .set('Authorization', bearerToken(user.idToken));
    expect(closedPositions.status).toBe(200);
    expect(closedPositions.body.data.every((p: any) => p.status === 'CLOSED')).toBe(true);

    const sourceFiltered = await request(app)
      .get('/positions?query=source==MARKETPLACE')
      .set('Authorization', bearerToken(user.idToken));
    expect(sourceFiltered.status).toBe(200);
    expect(sourceFiltered.body.data.length).toBeGreaterThan(0);
    expect(sourceFiltered.body.data.every((p: any) => p.source === 'MARKETPLACE')).toBe(true);
  });

  it('close-all should support all, LONG(bull) and SHORT(bear) flows with memoryCore side effects', async () => {
    const create = async (symbol: string, side: PositionSide, marginUsd: string) =>
      request(app).post('/orders').set('Authorization', bearerToken(user.idToken)).send({
        symbol,
        side,
        type: 'MARKET',
        mode: 'MARKET',
        marginUsd,
        leverage: 50,
      });

    const r1 = await create('BTCUSDT', 'LONG', '100');
    const r2 = await create('ETHUSDT', 'SHORT', '100');
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);

    const memoryCoreAfterOpen = await getMemoryCore(USER_1_ID);
    expect(Number(memoryCoreAfterOpen.usdBalance)).toBe(800);
    expect(Number(memoryCoreAfterOpen.usdReserved)).toBe(0);

    const closeLongRes = await request(app)
      .delete('/positions/close-all?side=LONG')
      .set('Authorization', bearerToken(user.idToken));
    expect(closeLongRes.status).toBe(204);

    const positionsAfterLongClose = await prisma.position.findMany({
      where: { userId: USER_1_ID },
      orderBy: { openedAt: 'asc' },
    });
    expect(positionsAfterLongClose.filter(p => p.side === 'LONG')[0].status).toBe(
      PositionStatus.CLOSED,
    );
    expect(positionsAfterLongClose.filter(p => p.side === 'SHORT')[0].status).toBe(
      PositionStatus.OPEN,
    );

    const memoryCoreAfterLongClose = await getMemoryCore(USER_1_ID);
    expect(Number(memoryCoreAfterLongClose.usdBalance)).toBe(900);

    const closeShortRes = await request(app)
      .delete('/positions/close-all?side=SHORT')
      .set('Authorization', bearerToken(user.idToken));
    expect(closeShortRes.status).toBe(204);

    const finalPositions = await prisma.position.findMany({ where: { userId: USER_1_ID } });
    expect(finalPositions.every(p => p.status === PositionStatus.CLOSED)).toBe(true);

    const memoryCoreAfterAllClose = await getMemoryCore(USER_1_ID);
    expect(Number(memoryCoreAfterAllClose.usdBalance)).toBe(1000);
    expect(Number(memoryCoreAfterAllClose.usdReserved)).toBe(0);
  });

  it('should use MARKET pool for leverage flow in ISOLATED mode', async () => {
    await setIsolatedMarketOnlyBalance(USER_1_ID, 1000);

    const marketBefore = await getPoolState(USER_1_ID, 'MARKET');
    const mainBefore = await getPoolState(USER_1_ID, 'MAIN');

    const createRes = await request(app)
      .post('/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        symbol: 'BTCUSDT',
        side: 'LONG',
        type: 'LIMIT',
        mode: 'MARKET',
        price: '100',
        marginUsd: '100',
        leverage: 50,
      });

    expect(createRes.status).toBe(201);

    const marketAfter = await getPoolState(USER_1_ID, 'MARKET');
    const mainAfter = await getPoolState(USER_1_ID, 'MAIN');

    expect(Number(marketAfter.usdBalance)).toBe(Number(marketBefore.usdBalance) - 100);
    expect(Number(marketAfter.usdReserved)).toBe(Number(marketBefore.usdReserved) + 100);
    expect(Number(mainAfter.usdBalance)).toBe(Number(mainBefore.usdBalance));
    expect(Number(mainAfter.usdReserved)).toBe(Number(mainBefore.usdReserved));
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });
});
