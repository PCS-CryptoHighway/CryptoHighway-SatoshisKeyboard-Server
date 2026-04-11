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
  subscriber: {
    subscribe: jest.fn().mockResolvedValue(undefined),
    unsubscribe: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/features/leaderboard/leaderboard.queue', () => ({
  LEADERBOARD_QUEUE_NAME: 'leaderboard_entry',
  leaderboardQueue: {
    add: jest.fn().mockResolvedValue(undefined),
    addBulk: jest.fn().mockResolvedValue(undefined),
  },
}));

import request from 'supertest';
import { PositionCloseReason, PositionStatus } from '@prisma/client';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { signInAs, bearerToken, TestAuthSession } from '../helpers/auth';
import { OrderWorker } from '../../src/workers/order.worker';
import { PositionWorker } from '../../src/workers/position.worker';
import { createPositionWithEvent } from '../../src/features/leverage/position/position.service';

const USER_1_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';
const GOLD_ITEM_ID = 'leverage-worker-gold-item';

const logger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  debug: jest.fn(),
};

const pub = {
  publish: jest.fn().mockResolvedValue(1),
};

const sub = {
  subscribe: jest.fn().mockResolvedValue(undefined),
  unsubscribe: jest.fn().mockResolvedValue(undefined),
};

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

async function waitFor<T>(fn: () => Promise<T>, check: (v: T) => boolean, maxTry = 20, ms = 100) {
  for (let i = 0; i < maxTry; i++) {
    const val = await fn();
    if (check(val)) return val;
    await new Promise(res => setTimeout(res, ms));
  }
  return fn();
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
      description: 'Fee item for worker leverage tests',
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

describe('Leverage Worker MemoryCore Flow', () => {
  let user: TestAuthSession;

  beforeEach(async () => {
    jest.clearAllMocks();
    await resetDatabase();
    await seed();
    await seedMemoryCoreForUser(USER_1_ID);
    await seedGoldForUser(USER_1_ID, 1000);
    user = await signInAs('user@cryptohighway.com');
  }, 60000);

  it('LIMIT order should be auto-filled by OrderWorker and move reserved -> position', async () => {
    const memoryCoreBefore = await getMemoryCore(USER_1_ID);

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
    const orderId = createRes.body.data.id;

    const memoryCoreAfterCreate = await getMemoryCore(USER_1_ID);
    expect(Number(memoryCoreAfterCreate.usdBalance)).toBe(Number(memoryCoreBefore.usdBalance) - 100);
    expect(Number(memoryCoreAfterCreate.usdReserved)).toBe(Number(memoryCoreBefore.usdReserved) + 100);

    const orderWorker = new OrderWorker({
      prisma,
      logger,
      publisher: pub,
      subscriber: sub,
      createPositionWithEvent,
    });

    await (orderWorker as any).loadPendingLimitOrders();
    await (orderWorker as any).handlePriceMessage({
      s: 'BTCUSDT',
      b: '99',
      a: '99',
    });

    const order = await waitFor(
      () => prisma.order.findUnique({ where: { id: orderId } }),
      o => !!o && o.status === 'FILLED',
    );
    expect(order?.status).toBe('FILLED');

    const position = await prisma.position.findUnique({ where: { orderId } });
    expect(position).toBeTruthy();
    expect(position?.status).toBe('OPEN');

    const memoryCoreAfterFill = await getMemoryCore(USER_1_ID);
    expect(Number(memoryCoreAfterFill.usdBalance)).toBe(900);
    expect(Number(memoryCoreAfterFill.usdReserved)).toBe(0);
  });

  it('PositionWorker should auto-close on TAKE_PROFIT and increase memoryCore', async () => {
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
        leverage: 100,
      });
    expect(createRes.status).toBe(201);
    const orderId = createRes.body.data.id;

    const orderWorker = new OrderWorker({
      prisma,
      logger,
      publisher: pub,
      subscriber: sub,
      createPositionWithEvent,
    });
    await (orderWorker as any).loadPendingLimitOrders();
    await (orderWorker as any).handlePriceMessage({ s: 'BTCUSDT', b: '100', a: '100' });

    const position = await waitFor(
      () => prisma.position.findUnique({ where: { orderId } }),
      p => !!p && p.status === 'OPEN',
    );
    expect(position).toBeTruthy();

    const addTpRes = await request(app)
      .put(`/positions/${position!.id}`)
      .set('Authorization', bearerToken(user.idToken))
      .send({ takeProfitPrice: '110' });
    expect(addTpRes.status).toBe(200);

    const positionWorker = new PositionWorker({
      prisma,
      logger,
      publisher: pub,
      subscriber: sub,
    });
    await (positionWorker as any).loadOpenPositions();
    (positionWorker as any).handlePriceMessage({ s: 'BTCUSDT', b: '110', a: '110' });

    const closed = await waitFor(
      () => prisma.position.findUnique({ where: { id: position!.id } }),
      p => !!p && p.status === PositionStatus.CLOSED,
    );

    expect(closed?.status).toBe(PositionStatus.CLOSED);
    expect(closed?.closeReason).toBe(PositionCloseReason.TAKE_PROFIT);

    const memoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(memoryCore.usdReserved)).toBe(0);
    expect(Number(memoryCore.usdBalance)).toBeGreaterThan(900);
  });

  it('PositionWorker should auto-close on STOP_LOSS and memoryCore should reflect loss', async () => {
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
        leverage: 100,
      });
    expect(createRes.status).toBe(201);
    const orderId = createRes.body.data.id;

    const orderWorker = new OrderWorker({
      prisma,
      logger,
      publisher: pub,
      subscriber: sub,
      createPositionWithEvent,
    });
    await (orderWorker as any).loadPendingLimitOrders();
    await (orderWorker as any).handlePriceMessage({ s: 'BTCUSDT', b: '100', a: '100' });

    const position = await waitFor(
      () => prisma.position.findUnique({ where: { orderId } }),
      p => !!p && p.status === 'OPEN',
    );
    expect(position).toBeTruthy();

    const addSlRes = await request(app)
      .put(`/positions/${position!.id}`)
      .set('Authorization', bearerToken(user.idToken))
      .send({ stopLossPrice: '99.5' });
    expect(addSlRes.status).toBe(200);

    const positionWorker = new PositionWorker({
      prisma,
      logger,
      publisher: pub,
      subscriber: sub,
    });
    await (positionWorker as any).loadOpenPositions();
    (positionWorker as any).handlePriceMessage({ s: 'BTCUSDT', b: '99.5', a: '99.5' });

    const closed = await waitFor(
      () => prisma.position.findUnique({ where: { id: position!.id } }),
      p => !!p && p.status === PositionStatus.CLOSED,
    );

    expect(closed?.status).toBe(PositionStatus.CLOSED);
    expect(closed?.closeReason).toBe(PositionCloseReason.STOP_LOSS);

    const memoryCore = await getMemoryCore(USER_1_ID);
    expect(Number(memoryCore.usdReserved)).toBe(0);
    expect(Number(memoryCore.usdBalance)).toBe(950);
  });

  it('PositionWorker should auto-close on LIQUIDATION', async () => {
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
        leverage: 100,
      });
    expect(createRes.status).toBe(201);
    const orderId = createRes.body.data.id;

    const orderWorker = new OrderWorker({
      prisma,
      logger,
      publisher: pub,
      subscriber: sub,
      createPositionWithEvent,
    });
    await (orderWorker as any).loadPendingLimitOrders();
    await (orderWorker as any).handlePriceMessage({ s: 'BTCUSDT', b: '100', a: '100' });

    const position = await waitFor(
      () => prisma.position.findUnique({ where: { orderId } }),
      p => !!p && p.status === 'OPEN',
    );
    expect(position).toBeTruthy();

    const positionWorker = new PositionWorker({
      prisma,
      logger,
      publisher: pub,
      subscriber: sub,
    });
    await (positionWorker as any).loadOpenPositions();
    (positionWorker as any).handlePriceMessage({ s: 'BTCUSDT', b: '99', a: '99' });

    const closed = await waitFor(
      () => prisma.position.findUnique({ where: { id: position!.id } }),
      p => !!p && p.status === PositionStatus.CLOSED,
    );

    expect(closed?.status).toBe(PositionStatus.CLOSED);
    expect(closed?.closeReason).toBe(PositionCloseReason.LIQUIDATION);
  });
});
