jest.mock('bullmq', () => ({
  Queue: class {
    add = jest.fn().mockResolvedValue(undefined);
  },
  Worker: class {},
}));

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
import prisma from '../../src/core/config/db';
import app from '../helpers/app';
import { signInAs, bearerToken } from '../helpers/auth';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { marketOrderQueue } from '../../src/features/marketplace/order/market.order.queue';
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';

type TestSession = {
  idToken: string;
  localId: string;
};

const TRADE_PAIR_ID = '11111111-1111-1111-1111-111111111111';
const BASE_ITEM_ID = 'market-test-item-gold';

describe('Marketplace order expiry requests', () => {
  let user: TestSession;

  beforeAll(async () => {
    await resetDatabase();
    await seed();
    user = await signInAs('user@cryptohighway.com');

    await prisma.item.create({
      data: {
        id: BASE_ITEM_ID,
        name: 'Market Test Gold',
        imageUrl: 'https://example.com/item.png',
        itemCode: 'MARKET_TEST_GOLD',
        consumable: false,
        description: 'Marketplace expiry test item',
        status: 'ACTIVE',
      },
    });

    await prisma.tradePair.create({
      data: {
        id: TRADE_PAIR_ID,
        baseItemId: BASE_ITEM_ID,
        quoteAsset: 'USD',
        status: 'ACTIVE',
        minQuantity: 1,
        pricePrecision: 2,
      },
    });

    await prisma.userItem.create({
      data: {
        userId: user.localId,
        itemId: BASE_ITEM_ID,
        quantity: 20,
        level: 0,
      },
    });
  });

  beforeEach(() => {
    (marketOrderQueue.add as unknown as jest.Mock).mockClear();
    (sendNotificationEvent as unknown as jest.Mock).mockClear();
  });

  it('creates limit order with default never expiry when expiresAt omitted', async () => {
    const response = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        tradePairId: TRADE_PAIR_ID,
        side: 'SELL',
        type: 'LIMIT',
        price: '12.5',
        quantity: 2,
      });

    expect(response.status).toBe(201);
    expect(response.body?.data?.expiresAt).toBeNull();
    expect(marketOrderQueue.add).toHaveBeenCalledTimes(1);
    expect(sendNotificationEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        templateKey: 'marketplace_order_created',
        data: expect.objectContaining({
          expiresAt: 'never',
        }),
      }),
    );
  });

  it('creates limit order with explicit future expiresAt', async () => {
    const futureExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    const response = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        tradePairId: TRADE_PAIR_ID,
        side: 'SELL',
        type: 'LIMIT',
        price: '13',
        quantity: 2,
        expiresAt: futureExpiresAt,
      });

    expect(response.status).toBe(201);
    expect(new Date(response.body?.data?.expiresAt).toISOString()).toBe(futureExpiresAt);
  });

  it('rejects limit order when expiresAt is in the past', async () => {
    const expiredAt = new Date(Date.now() - 60 * 1000).toISOString();

    const response = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        tradePairId: TRADE_PAIR_ID,
        side: 'SELL',
        type: 'LIMIT',
        price: '14',
        quantity: 1,
        expiresAt: expiredAt,
      });

    expect(response.status).toBe(400);
    expect(String(response.body?.message || '')).toMatch(/future/i);
  });
});
