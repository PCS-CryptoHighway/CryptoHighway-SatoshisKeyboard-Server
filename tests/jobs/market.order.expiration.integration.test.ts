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

import request from 'supertest';
import app from '../helpers/app';
import { bearerToken, signInAs, TestAuthSession } from '../helpers/auth';
import prisma from '../../src/core/config/db';
import { createMarketOrder } from '../../src/features/marketplace/order/market.order.service';
import { matchOrder } from '../../src/features/marketplace/engine/matching.engine';
import { processExpiredMarketOrders } from '../../src/jobs/market.order.expiration.job';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';

const USER_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';
const ANOTHER_USER_ID = 'SAOjxilOfISjZa0peWdKGMsJVVf2';

const GOLD_ITEM_ID = '11111111-1111-4111-8111-111111111111';
const GOLD_USD_PAIR_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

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
  return (res.body.data as Array<{ id: string; status: string; remainingQty: number }>).find(
    o => o.id === orderId,
  );
};

describe('market.order expiration job integration', () => {
  let user: TestAuthSession;
  let anotherUser: TestAuthSession;

  beforeEach(async () => {
    (sendNotificationEvent as unknown as jest.Mock).mockClear();
    await resetDatabase();
    await seed();

    user = await signInAs('user@cryptohighway.com');
    anotherUser = await signInAs('anotheruser@cryptohighway.com');

    await getMemoryCoreState(user, USER_ID);
    await getMemoryCoreState(anotherUser, ANOTHER_USER_ID);

    await prisma.item.create({
      data: {
        id: GOLD_ITEM_ID,
        name: 'Gold',
        imageUrl: 'https://example.com/gold.png',
        itemCode: 'EXP_GOLD',
        consumable: false,
        description: 'expiry gold',
        status: 'ACTIVE',
      },
    });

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
  });

  it('expires untouched LIMIT BUY order and releases full reserved amount', async () => {
    const created = await createMarketOrder({
      userId: ANOTHER_USER_ID,
      tradePairId: GOLD_USD_PAIR_ID,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 5,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

    await prisma.marketOrder.update({
      where: { id: created.data.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const before = await getMemoryCoreState(anotherUser, ANOTHER_USER_ID);
    expect(Number(before.usdBalance)).toBe(2950);
    expect(Number(before.usdReserved)).toBe(50);

    const result = await processExpiredMarketOrders();
    expect(result.cancelled).toBe(1);
    expect(result.notified).toBe(1);

    const after = await getMemoryCoreState(anotherUser, ANOTHER_USER_ID);
    const orderAfter = await getMyOrderById(anotherUser, created.data.id);

    expect(Number(after.usdBalance)).toBe(3000);
    expect(Number(after.usdReserved)).toBe(0);
    expect(orderAfter?.status).toBe('CANCELLED');
  });

  it('expires partially filled LIMIT BUY order and releases only remaining reserved amount', async () => {
    await prisma.userItem.create({
      data: {
        userId: USER_ID,
        itemId: GOLD_ITEM_ID,
        quantity: 10,
        level: 0,
      },
    });

    const buy = await createMarketOrder({
      userId: ANOTHER_USER_ID,
      tradePairId: GOLD_USD_PAIR_ID,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 10,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

    const sell = await createMarketOrder({
      userId: USER_ID,
      tradePairId: GOLD_USD_PAIR_ID,
      side: 'SELL',
      type: 'LIMIT',
      price: '10',
      quantity: 4,
    });

    await prisma.$transaction(async tx => {
      const sellOrder = await tx.marketOrder.findUniqueOrThrow({ where: { id: sell.data.id } });
      const pair = await tx.tradePair.findUniqueOrThrow({ where: { id: GOLD_USD_PAIR_ID } });
      await matchOrder(tx, sellOrder, pair, 50);
    });

    await prisma.marketOrder.update({
      where: { id: buy.data.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const before = await getMemoryCoreState(anotherUser, ANOTHER_USER_ID);
    expect(Number(before.usdBalance)).toBe(2900);
    expect(Number(before.usdReserved)).toBe(60);

    const result = await processExpiredMarketOrders();
    expect(result.cancelled).toBe(1);
    expect(result.notified).toBe(1);

    const buyerAfter = await getMemoryCoreState(anotherUser, ANOTHER_USER_ID);
    const sellerAfter = await getMemoryCoreState(user, USER_ID);
    const buyerGold = await getUserItemState(anotherUser, ANOTHER_USER_ID, GOLD_ITEM_ID);
    const buyOrderAfter = await getMyOrderById(anotherUser, buy.data.id);

    expect(Number(buyerAfter.usdBalance)).toBe(2960);
    expect(Number(buyerAfter.usdReserved)).toBe(0);
    expect(Number(sellerAfter.usdBalance)).toBe(3040);
    expect(buyerGold?.quantity).toBe(4);
    expect(buyOrderAfter?.status).toBe('CANCELLED');
    expect(buyOrderAfter?.remainingQty).toBe(6);
  });

  it('does not expire MARKET order even if expiresAt is in the past', async () => {
    await prisma.userItem.create({
      data: {
        userId: USER_ID,
        itemId: GOLD_ITEM_ID,
        quantity: 5,
        level: 0,
      },
    });

    const marketOrder = await createMarketOrder({
      userId: USER_ID,
      tradePairId: GOLD_USD_PAIR_ID,
      side: 'SELL',
      type: 'MARKET',
      quantity: 2,
    });

    await prisma.marketOrder.update({
      where: { id: marketOrder.data.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const result = await processExpiredMarketOrders();
    expect(result.cancelled).toBe(0);
    expect(result.notified).toBe(0);

    const orderAfter = await getMyOrderById(user, marketOrder.data.id);
    expect(orderAfter?.status).toBe('OPEN');
  });
});
