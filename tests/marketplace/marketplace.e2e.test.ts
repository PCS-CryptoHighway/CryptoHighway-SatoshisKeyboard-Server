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
import { bearerToken, signInAs, TestAuthSession } from '../helpers/auth';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';

const GOLD_ITEM_ID = '11111111-1111-4111-8111-111111111111';
const SILVER_ITEM_ID = '22222222-2222-4222-8222-222222222222';
const COPPER_ITEM_ID = '33333333-3333-4333-8333-333333333333';

const GOLD_USD_PAIR_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const GOLD_SILVER_PAIR_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const getMemoryCoreState = async (session: TestAuthSession, userId: string) => {
  const res = await request(app)
    .get(`/users/${userId}/memoryCore`)
    .set('Authorization', bearerToken(session.idToken));
  expect(res.status).toBe(200);
  return res.body.data as {
    usdBalance: string | number;
    usdReserved: string | number;
  };
};

const getPoolState = async (
  userId: string,
  pool: 'MAIN' | 'ACTIVITY' | 'TERMINAL' | 'MARKET',
) => {
  const memoryCore = await prisma.memoryCore.findUnique({
    where: { userId },
    include: { poolBalances: true },
  });
  if (!memoryCore) throw new Error(`memoryCore not found for user ${userId}`);
  const poolBalance = memoryCore.poolBalances.find(p => p.pool === pool);
  if (!poolBalance) throw new Error(`${pool} pool not found for memoryCore ${memoryCore.id}`);
  return poolBalance;
};

const setIsolatedTerminalOnlyBalance = async (userId: string, terminalBalance: number) => {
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
        usdBalance: pb.pool === 'TERMINAL' ? terminalBalance : 0,
        usdReserved: 0,
      },
    });
  }
};

const getUserItemState = async (session: TestAuthSession, userId: string, itemId: string) => {
  const res = await request(app)
    .get(`/users/${userId}/items/${itemId}`)
    .set('Authorization', bearerToken(session.idToken));
  if (res.status === 404) return null;
  expect(res.status).toBe(200);
  return res.body.data as {
    id: string;
    quantity: number;
    availableQuantity: number;
  };
};

const getMyOrderById = async (session: TestAuthSession, orderId: string) => {
  const res = await request(app)
    .get('/marketplace/orders')
    .set('Authorization', bearerToken(session.idToken));
  expect(res.status).toBe(200);
  return (res.body.data as Array<{ id: string; status: string }>).find(o => o.id === orderId);
};

const createBaseItems = async () => {
  await prisma.item.createMany({
    data: [
      {
        id: GOLD_ITEM_ID,
        name: 'Gold',
        imageUrl: 'https://example.com/gold.png',
        itemCode: 'E2E_GOLD',
        consumable: false,
        description: 'Gold test item',
        status: 'ACTIVE',
      },
      {
        id: SILVER_ITEM_ID,
        name: 'Silver',
        imageUrl: 'https://example.com/silver.png',
        itemCode: 'E2E_SILVER',
        consumable: false,
        description: 'Silver test item',
        status: 'ACTIVE',
      },
      {
        id: COPPER_ITEM_ID,
        name: 'Copper',
        imageUrl: 'https://example.com/copper.png',
        itemCode: 'E2E_COPPER',
        consumable: false,
        description: 'Copper test item',
        status: 'ACTIVE',
      },
    ],
  });
};

const createBasePairs = async () => {
  await prisma.tradePair.createMany({
    data: [
      {
        id: GOLD_USD_PAIR_ID,
        baseItemId: GOLD_ITEM_ID,
        quoteAsset: 'USD',
        status: 'ACTIVE',
        minQuantity: 1,
        pricePrecision: 2,
      },
      {
        id: GOLD_SILVER_PAIR_ID,
        baseItemId: GOLD_ITEM_ID,
        quoteAsset: 'ITEM',
        quoteItemId: SILVER_ITEM_ID,
        status: 'ACTIVE',
        minQuantity: 1,
        pricePrecision: 2,
      },
    ],
  });
};

describe('Marketplace API e2e', () => {
  let user: TestAuthSession;
  let anotherUser: TestAuthSession;
  let adminUser: TestAuthSession;

  beforeEach(async () => {
    await resetDatabase();
    await seed();

    user = await signInAs('user@cryptohighway.com');
    anotherUser = await signInAs('anotheruser@cryptohighway.com');
    adminUser = await signInAs('adminuser@cryptohighway.com');

    await getMemoryCoreState(user, user.localId);
    await getMemoryCoreState(anotherUser, anotherUser.localId);
    await getMemoryCoreState(adminUser, adminUser.localId);

    await createBaseItems();
    await createBasePairs();

    await prisma.userItem.createMany({
      data: [
        { userId: user.localId, itemId: GOLD_ITEM_ID, quantity: 100, level: 0 },
        { userId: anotherUser.localId, itemId: SILVER_ITEM_ID, quantity: 500, level: 0 },
      ],
    });
  });

  it('lists/gets trade pairs and item-based pair endpoints', async () => {
    const listRes = await request(app)
      .get('/marketplace/pairs')
      .set('Authorization', bearerToken(user.idToken));
    expect(listRes.status).toBe(200);
    expect(Array.isArray(listRes.body.data)).toBe(true);
    expect(listRes.body.data.map((p: { id: string }) => p.id)).toEqual(
      expect.arrayContaining([GOLD_USD_PAIR_ID, GOLD_SILVER_PAIR_ID]),
    );

    const getRes = await request(app)
      .get(`/marketplace/pairs/${GOLD_USD_PAIR_ID}`)
      .set('Authorization', bearerToken(user.idToken));
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.id).toBe(GOLD_USD_PAIR_ID);
    expect(getRes.body.data.quoteAsset).toBe('USD');

    const tradeableRes = await request(app)
      .get('/marketplace/pairs/items/tradeable')
      .set('Authorization', bearerToken(user.idToken));
    expect(tradeableRes.status).toBe(200);
    expect(tradeableRes.body.data).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: GOLD_ITEM_ID })]),
    );

    const forItemRes = await request(app)
      .get(`/marketplace/pairs/for-item/${GOLD_ITEM_ID}`)
      .set('Authorization', bearerToken(user.idToken));
    expect(forItemRes.status).toBe(200);
    expect(forItemRes.body.data).toHaveLength(2);
  });

  it('allows SUPER_ADMIN to create trade pair and blocks normal user', async () => {
    const TIN_ID = '44444444-4444-4444-8444-444444444444';
    const PLATINUM_ID = '55555555-5555-4555-8555-555555555555';

    await prisma.item.createMany({
      data: [
        {
          id: TIN_ID,
          name: 'Tin',
          imageUrl: 'https://example.com/tin.png',
          itemCode: 'E2E_TIN',
          consumable: false,
          description: 'Tin test item',
          status: 'ACTIVE',
        },
        {
          id: PLATINUM_ID,
          name: 'Platinum',
          imageUrl: 'https://example.com/platinum.png',
          itemCode: 'E2E_PLATINUM',
          consumable: false,
          description: 'Platinum test item',
          status: 'ACTIVE',
        },
      ],
    });

    const forbiddenRes = await request(app)
      .post('/marketplace/pairs')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        baseItemId: TIN_ID,
        quoteAsset: 'ITEM',
        quoteItemId: PLATINUM_ID,
        minQuantity: 2,
        pricePrecision: 3,
      });
    expect(forbiddenRes.status).toBe(403);

    const createRes = await request(app)
      .post('/marketplace/pairs')
      .set('Authorization', bearerToken(adminUser.idToken))
      .send({
        baseItemId: TIN_ID,
        quoteAsset: 'ITEM',
        quoteItemId: PLATINUM_ID,
        minQuantity: 2,
        pricePrecision: 3,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.baseItemId).toBe(TIN_ID);
    expect(createRes.body.data.quoteItemId).toBe(PLATINUM_ID);
  });

  it('creates SELL limit order and reserves item via market reservation', async () => {
    const memoryCoreBefore = await getMemoryCoreState(user, user.localId);
    const sellerItemBefore = await getUserItemState(user, user.localId, GOLD_ITEM_ID);
    expect(sellerItemBefore).toBeTruthy();

    const res = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'SELL',
        type: 'LIMIT',
        price: '12',
        quantity: 5,
      });

    expect(res.status).toBe(201);
    const sellerItemAfter = await getUserItemState(user, user.localId, GOLD_ITEM_ID);
    const memoryCoreAfter = await getMemoryCoreState(user, user.localId);

    expect(sellerItemAfter?.quantity).toBe(sellerItemBefore?.quantity);
    expect(sellerItemAfter?.availableQuantity).toBe((sellerItemBefore?.availableQuantity ?? 0) - 5);
    expect(Number(memoryCoreAfter.usdBalance)).toBe(Number(memoryCoreBefore.usdBalance));
    expect(Number(memoryCoreAfter.usdReserved)).toBe(Number(memoryCoreBefore.usdReserved));
  });

  it('reserves USD on BUY limit and releases it on cancel', async () => {
    const createRes = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(anotherUser.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'BUY',
        type: 'LIMIT',
        price: '10',
        quantity: 5,
      });

    expect(createRes.status).toBe(201);
    const orderId = createRes.body.data.id as string;

    const memoryCoreAfterCreate = await getMemoryCoreState(anotherUser, anotherUser.localId);
    const createdOrder = await getMyOrderById(anotherUser, orderId);

    expect(Number(memoryCoreAfterCreate.usdBalance)).toBe(2950);
    expect(Number(memoryCoreAfterCreate.usdReserved)).toBe(50);
    expect(createdOrder?.status).toBe('OPEN');

    const cancelRes = await request(app)
      .delete(`/marketplace/orders/${orderId}`)
      .set('Authorization', bearerToken(anotherUser.idToken));
    expect(cancelRes.status).toBe(204);

    const memoryCoreAfterCancel = await getMemoryCoreState(anotherUser, anotherUser.localId);
    const orderAfterCancel = await getMyOrderById(anotherUser, orderId);

    expect(Number(memoryCoreAfterCancel.usdBalance)).toBe(3000);
    expect(Number(memoryCoreAfterCancel.usdReserved)).toBe(0);
    expect(orderAfterCancel?.status).toBe('CANCELLED');
  });

  it('creates ITEM-quote reservation on BUY limit and cancels reservation correctly', async () => {
    const createRes = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(anotherUser.idToken))
      .send({
        tradePairId: GOLD_SILVER_PAIR_ID,
        side: 'BUY',
        type: 'LIMIT',
        price: '2',
        quantity: 10,
      });

    expect(createRes.status).toBe(201);
    const orderId = createRes.body.data.id as string;

    const quoteItemAfterCreate = await getUserItemState(anotherUser, anotherUser.localId, SILVER_ITEM_ID);
    expect(quoteItemAfterCreate?.quantity).toBe(500);
    expect(quoteItemAfterCreate?.availableQuantity).toBe(480);

    const cancelRes = await request(app)
      .delete(`/marketplace/orders/${orderId}`)
      .set('Authorization', bearerToken(anotherUser.idToken));
    expect(cancelRes.status).toBe(204);

    const quoteItemAfterCancel = await getUserItemState(anotherUser, anotherUser.localId, SILVER_ITEM_ID);
    const orderAfterCancel = await getMyOrderById(anotherUser, orderId);

    expect(orderAfterCancel?.status).toBe('CANCELLED');
    expect(quoteItemAfterCancel?.quantity).toBe(500);
    expect(quoteItemAfterCancel?.availableQuantity).toBe(500);
  });

  it('returns quote, snapshot, and user order list for open order book', async () => {
    await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'SELL',
        type: 'LIMIT',
        price: '10',
        quantity: 3,
      });

    await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'SELL',
        type: 'LIMIT',
        price: '11',
        quantity: 2,
      });

    await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(adminUser.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'BUY',
        type: 'LIMIT',
        price: '9',
        quantity: 4,
      });

    const quoteRes = await request(app)
      .get('/marketplace/market/quote')
      .set('Authorization', bearerToken(anotherUser.idToken))
      .query({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'BUY',
        quantity: 4,
      });

    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.data.availableQuantity).toBe(4);
    expect(quoteRes.body.data.estimatedTotal).toBe('41');

    const snapshotRes = await request(app)
      .get(`/marketplace/snapshot/${GOLD_USD_PAIR_ID}`)
      .set('Authorization', bearerToken(anotherUser.idToken));

    expect(snapshotRes.status).toBe(200);
    expect(snapshotRes.body.data.bestAsk).toBe('10');
    expect(snapshotRes.body.data.bestBid).toBe('9');
    expect(snapshotRes.body.data.availableForSale).toBe(5);
    expect(snapshotRes.body.data.availableForBuy).toBe(4);

    const listOrdersRes = await request(app)
      .get('/marketplace/orders')
      .set('Authorization', bearerToken(user.idToken));

    expect(listOrdersRes.status).toBe(200);
    expect(listOrdersRes.body.data.length).toBe(2);
    expect(listOrdersRes.body.data[0].userId).toBe(user.localId);
  });

  it('creates MARKET buy and MARKET sell orders through route', async () => {
    await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'SELL',
        type: 'LIMIT',
        price: '12',
        quantity: 5,
      });

    const marketBuyRes = await request(app)
      .post('/marketplace/market/buy')
      .set('Authorization', bearerToken(anotherUser.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        quantity: 2,
      });

    expect(marketBuyRes.status).toBe(201);
    expect(marketBuyRes.body.data.type).toBe('MARKET');
    expect(marketBuyRes.body.data.side).toBe('BUY');

    const memoryCoreAfterBuy = await getMemoryCoreState(anotherUser, anotherUser.localId);
    expect(Number(memoryCoreAfterBuy.usdBalance)).toBe(2976);
    expect(Number(memoryCoreAfterBuy.usdReserved)).toBe(24);

    const marketSellRes = await request(app)
      .post('/marketplace/market/sell')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        quantity: 2,
      });

    expect(marketSellRes.status).toBe(201);
    expect(marketSellRes.body.data.type).toBe('MARKET');
    expect(marketSellRes.body.data.side).toBe('SELL');

    const sellerItemAfter = await getUserItemState(user, user.localId, GOLD_ITEM_ID);
    expect(sellerItemAfter?.quantity).toBe(100);
    expect(sellerItemAfter?.availableQuantity).toBe(93);
  });

  it('lists trades, user trades, and OHLC data', async () => {
    const buyOrder = await prisma.marketOrder.create({
      data: {
        userId: anotherUser.localId,
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'BUY',
        type: 'LIMIT',
        status: 'FILLED',
        price: '10',
        quantity: 4,
        filledQuantity: 4,
        remainingQty: 0,
        filledAt: new Date(),
      },
    });
    const sellOrder = await prisma.marketOrder.create({
      data: {
        userId: user.localId,
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'SELL',
        type: 'LIMIT',
        status: 'FILLED',
        price: '10',
        quantity: 4,
        filledQuantity: 4,
        remainingQty: 0,
        filledAt: new Date(),
      },
    });

    await prisma.marketTrade.create({
      data: {
        tradePairId: GOLD_USD_PAIR_ID,
        buyOrderId: buyOrder.id,
        sellOrderId: sellOrder.id,
        buyerId: anotherUser.localId,
        sellerId: user.localId,
        price: '10',
        quantity: 4,
        totalAmount: '40',
        executedAt: new Date(),
      },
    });

    const listRes = await request(app)
      .get('/marketplace/trades')
      .set('Authorization', bearerToken(user.idToken))
      .query({ tradePairId: GOLD_USD_PAIR_ID });
    expect(listRes.status).toBe(200);
    expect(listRes.body.data[0].tradePairId).toBe(GOLD_USD_PAIR_ID);

    const myTradesRes = await request(app)
      .get('/marketplace/trades/me')
      .set('Authorization', bearerToken(anotherUser.idToken));
    expect(myTradesRes.status).toBe(200);
    expect(myTradesRes.body.data[0].role).toBe('buyer');

    const ohlcRes = await request(app)
      .get(`/marketplace/trades/ohlc/${GOLD_USD_PAIR_ID}`)
      .set('Authorization', bearerToken(user.idToken))
      .query({ interval: '1h', limit: 10 });
    expect(ohlcRes.status).toBe(200);
    expect(ohlcRes.body.data.length).toBeGreaterThan(0);
    expect(ohlcRes.body.data[0].open).toBe('10');
    expect(ohlcRes.body.data[0].close).toBe('10');
  });

  it('rejects SELL limit when user has insufficient base item quantity', async () => {
    const beforeItem = await getUserItemState(anotherUser, anotherUser.localId, GOLD_ITEM_ID);

    const res = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(anotherUser.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'SELL',
        type: 'LIMIT',
        price: '10',
        quantity: 1,
      });

    expect(res.status).toBe(409);
    expect(String(res.body.message)).toMatch(/Insufficient item quantity/i);

    const afterItem = await getUserItemState(anotherUser, anotherUser.localId, GOLD_ITEM_ID);
    expect(afterItem).toBeNull();
    expect(beforeItem).toBeNull();
  });

  it('locks available quantity with reservation and rejects second SELL beyond available', async () => {
    const firstOrder = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'SELL',
        type: 'LIMIT',
        price: '10',
        quantity: 80,
      });
    expect(firstOrder.status).toBe(201);

    const userItem = await getUserItemState(user, user.localId, GOLD_ITEM_ID);
    expect(userItem?.quantity).toBe(100);
    expect(userItem?.availableQuantity).toBe(20);

    const secondOrder = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'SELL',
        type: 'LIMIT',
        price: '10',
        quantity: 25,
      });
    expect(secondOrder.status).toBe(409);
    expect(String(secondOrder.body.message)).toMatch(/Insufficient available quantity/i);
  });

  it('rejects BUY limit when memoryCore balance is insufficient and keeps memoryCore unchanged', async () => {
    const memoryCoreBefore = await getMemoryCoreState(anotherUser, anotherUser.localId);

    const res = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(anotherUser.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'BUY',
        type: 'LIMIT',
        price: '2000',
        quantity: 3,
      });

    expect(res.status).toBe(409);
    expect(String(res.body.message)).toMatch(/Insufficient funds/i);

    const memoryCoreAfter = await getMemoryCoreState(anotherUser, anotherUser.localId);
    expect(Number(memoryCoreAfter.usdBalance)).toBe(Number(memoryCoreBefore.usdBalance));
    expect(Number(memoryCoreAfter.usdReserved)).toBe(Number(memoryCoreBefore.usdReserved));
  });

  it('rejects BUY ITEM quote when quote item quantity is insufficient', async () => {
    const res = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        tradePairId: GOLD_SILVER_PAIR_ID,
        side: 'BUY',
        type: 'LIMIT',
        price: '2',
        quantity: 1,
      });

    expect(res.status).toBe(409);
    expect(String(res.body.message)).toMatch(/Insufficient Silver quantity|Insufficient .* quantity/i);
  });

  it('rejects BUY ITEM quote when quote item is already reserved (available insufficient)', async () => {
    const firstOrder = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(anotherUser.idToken))
      .send({
        tradePairId: GOLD_SILVER_PAIR_ID,
        side: 'BUY',
        type: 'LIMIT',
        price: '2',
        quantity: 200,
      });
    expect(firstOrder.status).toBe(201);

    const secondOrder = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(anotherUser.idToken))
      .send({
        tradePairId: GOLD_SILVER_PAIR_ID,
        side: 'BUY',
        type: 'LIMIT',
        price: '2',
        quantity: 60,
      });

    expect(secondOrder.status).toBe(409);
    expect(String(secondOrder.body.message)).toMatch(/Insufficient available Silver quantity/i);
  });

  it('rejects cancelling another user order', async () => {
    const createRes = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(user.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'SELL',
        type: 'LIMIT',
        price: '10',
        quantity: 3,
      });
    expect(createRes.status).toBe(201);

    const cancelRes = await request(app)
      .delete(`/marketplace/orders/${createRes.body.data.id}`)
      .set('Authorization', bearerToken(anotherUser.idToken));

    expect(cancelRes.status).toBe(403);
    expect(String(cancelRes.body.message)).toMatch(/only cancel your own orders/i);
  });

  it('should use TERMINAL pool for marketplace USD reservation in ISOLATED mode', async () => {
    await setIsolatedTerminalOnlyBalance(anotherUser.localId, 1000);

    const terminalBefore = await getPoolState(anotherUser.localId, 'TERMINAL');
    const mainBefore = await getPoolState(anotherUser.localId, 'MAIN');

    const createRes = await request(app)
      .post('/marketplace/orders')
      .set('Authorization', bearerToken(anotherUser.idToken))
      .send({
        tradePairId: GOLD_USD_PAIR_ID,
        side: 'BUY',
        type: 'LIMIT',
        price: '10',
        quantity: 5,
      });

    expect(createRes.status).toBe(201);

    const terminalAfter = await getPoolState(anotherUser.localId, 'TERMINAL');
    const mainAfter = await getPoolState(anotherUser.localId, 'MAIN');

    expect(Number(terminalAfter.usdBalance)).toBe(Number(terminalBefore.usdBalance) - 50);
    expect(Number(terminalAfter.usdReserved)).toBe(Number(terminalBefore.usdReserved) + 50);
    expect(Number(mainAfter.usdBalance)).toBe(Number(mainBefore.usdBalance));
    expect(Number(mainAfter.usdReserved)).toBe(Number(mainBefore.usdReserved));
  });
});
