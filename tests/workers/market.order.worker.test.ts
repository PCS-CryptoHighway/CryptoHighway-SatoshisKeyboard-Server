const workerInstances: Array<{ close: jest.Mock<Promise<void>, []> }> = [];

jest.mock('bullmq', () => {
  class QueueMock {
    add = jest.fn().mockResolvedValue(undefined);
    close = jest.fn().mockResolvedValue(undefined);
  }

  class WorkerMock {
    close: jest.Mock<Promise<void>, []>;

    constructor(_name: string, _processor: unknown, _opts: unknown) {
      this.close = jest.fn(async () => undefined);
      workerInstances.push(this);
    }

    on() {
      return this;
    }
  }

  return { Worker: WorkerMock, Queue: QueueMock };
});

jest.mock('../../src/features/marketplace/order/market.order.queue', () => ({
  MARKET_ORDER_QUEUE_NAME: 'market-order-queue',
  marketOrderQueue: {
    add: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: {
    add: jest.fn().mockResolvedValue(undefined),
  },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
}));

import prisma from '../../src/core/config/db';
import { createMarketOrder } from '../../src/features/marketplace/order/market.order.service';
import { MarketOrderWorker } from '../../src/workers/market.order.worker';
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import request from 'supertest';
import app from '../helpers/app';
import { signInAs, TestAuthSession, bearerToken } from '../helpers/auth';

const USER_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';
const ANOTHER_USER_ID = 'SAOjxilOfISjZa0peWdKGMsJVVf2';

const GOLD_ITEM_ID = '11111111-1111-4111-8111-111111111111';
const SILVER_ITEM_ID = '22222222-2222-4222-8222-222222222222';

const GOLD_USD_PAIR_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const GOLD_SILVER_PAIR_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const bootstrapCommonData = async () => {
  await prisma.item.createMany({
    data: [
      {
        id: GOLD_ITEM_ID,
        name: 'Gold',
        imageUrl: 'https://example.com/gold.png',
        itemCode: 'WORKER_GOLD',
        consumable: false,
        description: 'Worker test gold',
        status: 'ACTIVE',
      },
      {
        id: SILVER_ITEM_ID,
        name: 'Silver',
        imageUrl: 'https://example.com/silver.png',
        itemCode: 'WORKER_SILVER',
        consumable: false,
        description: 'Worker test silver',
        status: 'ACTIVE',
      },
    ],
  });
};

const getMemoryCoreState = async (session: TestAuthSession, userId: string) => {
  const res = await request(app)
    .get(`/users/${userId}/memoryCore`)
    .set('Authorization', bearerToken(session.idToken));
  expect(res.status).toBe(200);
  return res.body.data as { usdBalance: string | number; usdReserved: string | number };
};

const getUserItemState = async (session: TestAuthSession, userId: string, itemId: string) => {
  const res = await request(app)
    .get(`/users/${userId}/items/${itemId}`)
    .set('Authorization', bearerToken(session.idToken));
  if (res.status === 404) return null;
  expect(res.status).toBe(200);
  return res.body.data as { quantity: number; availableQuantity: number };
};

const getMyOrderById = async (session: TestAuthSession, orderId: string) => {
  const res = await request(app)
    .get('/marketplace/orders')
    .set('Authorization', bearerToken(session.idToken));
  expect(res.status).toBe(200);
  return (res.body.data as Array<{ id: string; status: string }>).find(o => o.id === orderId);
};

describe('MarketOrderWorker integration', () => {
  let userSession: TestAuthSession;
  let anotherUserSession: TestAuthSession;

  beforeEach(async () => {
    workerInstances.length = 0;
    (sendNotificationEvent as unknown as jest.Mock).mockClear();
    await resetDatabase();
    await seed();
    userSession = await signInAs('user@cryptohighway.com');
    anotherUserSession = await signInAs('anotheruser@cryptohighway.com');
    await getMemoryCoreState(userSession, USER_ID);
    await getMemoryCoreState(anotherUserSession, ANOTHER_USER_ID);
    await bootstrapCommonData();
  });

  it('matches USD pair orders and transfers memoryCore/item balances', async () => {
    await prisma.tradePair.create({
      data: {
        id: GOLD_USD_PAIR_ID,
        baseItemId: GOLD_ITEM_ID,
        quoteAsset: 'USD',
        status: 'ACTIVE',
        minQuantity: 1,
        pricePrecision: 2,
      },
    });

    await prisma.userItem.create({
      data: {
        userId: USER_ID,
        itemId: GOLD_ITEM_ID,
        quantity: 5,
        level: 0,
      },
    });

    const buyOrder = await createMarketOrder({
      userId: ANOTHER_USER_ID,
      tradePairId: GOLD_USD_PAIR_ID,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 5,
    });

    const sellOrder = await createMarketOrder({
      userId: USER_ID,
      tradePairId: GOLD_USD_PAIR_ID,
      side: 'SELL',
      type: 'LIMIT',
      price: '9',
      quantity: 5,
    });

    (sendNotificationEvent as unknown as jest.Mock).mockClear();

    const worker = new MarketOrderWorker();
    await (worker as any).processJob({
      data: {
        orderId: sellOrder.data.id,
        tradePairId: GOLD_USD_PAIR_ID,
      },
    });

    const buyAfter = await getMyOrderById(anotherUserSession, buyOrder.data.id);
    const sellAfter = await getMyOrderById(userSession, sellOrder.data.id);
    expect(buyAfter?.status).toBe('FILLED');
    expect(sellAfter?.status).toBe('FILLED');

    const buyerMemoryCore = await getMemoryCoreState(anotherUserSession, ANOTHER_USER_ID);
    const sellerMemoryCore = await getMemoryCoreState(userSession, USER_ID);
    expect(Number(buyerMemoryCore.usdBalance)).toBe(2950);
    expect(Number(buyerMemoryCore.usdReserved)).toBe(0);
    expect(Number(sellerMemoryCore.usdBalance)).toBe(3050);

    const buyerGold = await getUserItemState(anotherUserSession, ANOTHER_USER_ID, GOLD_ITEM_ID);
    const sellerGold = await getUserItemState(userSession, USER_ID, GOLD_ITEM_ID);
    expect(buyerGold?.quantity).toBe(5);
    expect(sellerGold?.quantity).toBe(0);
    expect(sellerGold?.availableQuantity).toBe(0);

    const tradesRes = await request(app)
      .get('/marketplace/trades')
      .query({ tradePairId: GOLD_USD_PAIR_ID })
      .set('Authorization', bearerToken(userSession.idToken));
    expect(tradesRes.status).toBe(200);
    expect(tradesRes.body.data.length).toBe(1);
    expect(tradesRes.body.data[0].price).toBe('10');
    expect(tradesRes.body.data[0].totalAmount).toBe('50');

    const filledNotifs = (sendNotificationEvent as unknown as jest.Mock).mock.calls.filter(
      call => call[0]?.templateKey === 'marketplace_order_filled',
    );
    expect(filledNotifs).toHaveLength(2);
  });

  it('matches ITEM quote (swap) orders and transfers item balances', async () => {
    await prisma.tradePair.create({
      data: {
        id: GOLD_SILVER_PAIR_ID,
        baseItemId: GOLD_ITEM_ID,
        quoteAsset: 'ITEM',
        quoteItemId: SILVER_ITEM_ID,
        status: 'ACTIVE',
        minQuantity: 1,
        pricePrecision: 2,
      },
    });

    await prisma.userItem.createMany({
      data: [
        { userId: USER_ID, itemId: GOLD_ITEM_ID, quantity: 10, level: 0 },
        { userId: ANOTHER_USER_ID, itemId: SILVER_ITEM_ID, quantity: 100, level: 0 },
      ],
    });

    const sellOrder = await createMarketOrder({
      userId: USER_ID,
      tradePairId: GOLD_SILVER_PAIR_ID,
      side: 'SELL',
      type: 'LIMIT',
      price: '2',
      quantity: 10,
    });

    const buyOrder = await createMarketOrder({
      userId: ANOTHER_USER_ID,
      tradePairId: GOLD_SILVER_PAIR_ID,
      side: 'BUY',
      type: 'MARKET',
      quantity: 10,
    });

    (sendNotificationEvent as unknown as jest.Mock).mockClear();

    const worker = new MarketOrderWorker();
    await (worker as any).processJob({
      data: {
        orderId: buyOrder.data.id,
        tradePairId: GOLD_SILVER_PAIR_ID,
      },
    });

    const buyAfter = await getMyOrderById(anotherUserSession, buyOrder.data.id);
    const sellAfter = await getMyOrderById(userSession, sellOrder.data.id);
    expect(buyAfter?.status).toBe('FILLED');
    expect(sellAfter?.status).toBe('FILLED');

    const buyerGold = await getUserItemState(anotherUserSession, ANOTHER_USER_ID, GOLD_ITEM_ID);
    const sellerGold = await getUserItemState(userSession, USER_ID, GOLD_ITEM_ID);
    const buyerSilver = await getUserItemState(anotherUserSession, ANOTHER_USER_ID, SILVER_ITEM_ID);
    const sellerSilver = await getUserItemState(userSession, USER_ID, SILVER_ITEM_ID);

    expect(buyerGold?.quantity).toBe(10);
    expect(sellerGold?.quantity).toBe(0);
    expect(sellerGold?.availableQuantity).toBe(0);
    expect(buyerSilver?.quantity).toBe(80);
    expect(sellerSilver?.quantity).toBe(20);
    expect(buyerSilver?.availableQuantity).toBe(80);

    const filledNotifs = (sendNotificationEvent as unknown as jest.Mock).mock.calls.filter(
      call => call[0]?.templateKey === 'marketplace_order_filled',
    );
    expect(filledNotifs).toHaveLength(2);
  });
});
