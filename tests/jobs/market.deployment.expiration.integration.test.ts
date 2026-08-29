/**
 * MARKETPLACE EXPIRY — entegrasyon (gerçek DB + gerçek eşleşme motoru).
 *
 * KARAR: (a) ONAR. Kural DURUYOR, adlar değişti:
 *   market.order.queue/service → market.deployment.queue/service
 *   market.order.expiration.job → market.deployment.expiration.job
 *   prisma.marketOrder → prisma.marketDeployment ; tradePair → techNetwork
 *   USD → P1X
 *
 * PİNLENEN DAVRANIŞ (para kaçağı kapanı):
 *   • Dokunulmamış LIMIT BUY expire olunca rezervin TAMAMI iade edilir.
 *   • Kısmi dolmuş LIMIT BUY'da YALNIZ kalan rezerv iade edilir (dolan kısmın
 *     parası satıcıya gitmiştir; iki kez ödenemez).
 *   • MARKET emri geçmiş `expiresAt` taşısa bile EXPIRE OLMAZ.
 */

jest.mock('bullmq', () => ({
  Queue: class {
    add = jest.fn().mockResolvedValue(undefined);
    close = jest.fn().mockResolvedValue(undefined);
  },
  Worker: class {
    on() {
      return this;
    }
    close = jest.fn().mockResolvedValue(undefined);
  },
}));

jest.mock('../../src/features/marketplace/deployment/market.deployment.queue', () => ({
  MARKET_ORDER_QUEUE_NAME: 'market-order-queue',
  marketOrderQueue: { add: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), del: jest.fn(), isOpen: false },
  redisOptions: { url: 'redis://localhost:6379' },
  publisher: { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') },
  subscriber: { subscribe: jest.fn(), unsubscribe: jest.fn(), isOpen: false },
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/features/quest/quest.service', () => ({
  tickQuest: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/season/season.service', () => ({
  tickSeasonXp: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/events/events.service', () => ({
  tickEventScore: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/orders/orders.service', () => ({
  tickOrderContribution: jest.fn().mockResolvedValue(undefined),
  recordOrderFeedEvent: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/tme/tme.service', () => ({
  tickTme: jest.fn().mockResolvedValue(undefined),
  openStandAttempt: jest.fn().mockResolvedValue(undefined),
  rollTmeDays: jest.fn().mockResolvedValue({ processed: 0, skipped: false }),
  isMovementCloseReason: () => false,
}));

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { createMarketDeployment } from '../../src/features/marketplace/deployment/market.deployment.service';
import { matchOrder } from '../../src/features/marketplace/engine/matching.engine';
import { processExpiredMarketOrders } from '../../src/jobs/market.deployment.expiration.job';
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';

const mockedNotify = sendNotificationEvent as jest.Mock;

let seq = 0;
const uid = (t: string) => `exp${String(++seq).padStart(3, '0')}${t}`.slice(0, 40);

async function mkUser(tag: string) {
  const id = uid(tag);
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
  const core = await prisma.memoryCore.create({ data: { userId: id, p1xBalance: 3_000 } });
  await prisma.memoryCorePoolBalance.create({
    data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: 3_000 },
  });
  return id;
}

async function pool(userId: string) {
  const core = await prisma.memoryCore.findUniqueOrThrow({
    where: { userId },
    include: { poolBalances: true },
  });
  const main = core.poolBalances.find(p => p.pool === 'MAIN')!;
  return { balance: Number(main.p1xBalance), reserved: Number(main.p1xReserved) };
}

async function mkPair(tag: string) {
  const item = await prisma.item.create({
    data: {
      name: `Exp ${tag} ${seq}`,
      imageUrl: 'https://example.com/gold.png',
      itemCode: `EXP_${tag}_${++seq}`,
      consumable: false,
      description: 'expiry integration fixture',
      status: 'ACTIVE',
    },
  });
  const pair = await prisma.techNetwork.create({
    data: { baseItemId: item.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 },
  });
  return { item, pair };
}

const expireNow = (orderId: string) =>
  prisma.marketDeployment.update({
    where: { id: orderId },
    data: { expiresAt: new Date(Date.now() - 60_000) },
  });

beforeAll(async () => {
  await resetDatabase();
}, 120000);

beforeEach(() => {
  jest.clearAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('processExpiredMarketOrders — entegrasyon', () => {
  it('dokunulmamış LIMIT BUY expire olur ve rezervin TAMAMI iade edilir', async () => {
    const buyer = await mkUser('b1');
    const { pair } = await mkPair('b1');

    const { data } = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 5,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    expect(await pool(buyer)).toEqual({ balance: 2_950, reserved: 50 });

    await expireNow(data.id);
    const result = await processExpiredMarketOrders();

    expect(result.cancelled).toBeGreaterThanOrEqual(1);
    expect(await pool(buyer)).toEqual({ balance: 3_000, reserved: 0 });
    expect(
      (await prisma.marketDeployment.findUniqueOrThrow({ where: { id: data.id } })).status,
    ).toBe('CANCELLED');
    expect(mockedNotify).toHaveBeenCalledWith(
      expect.objectContaining({ templateKey: 'marketplace_order_expired', userId: buyer }),
    );
  });

  it('kısmi dolmuş LIMIT BUY expire olunca YALNIZ kalan rezerv iade edilir', async () => {
    const buyer = await mkUser('b2');
    const seller = await mkUser('s2');
    const { item, pair } = await mkPair('b2');
    await prisma.userItem.create({
      data: { userId: seller, itemId: item.id, level: 0, quantity: 10 },
    });

    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 10,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });
    const sell = await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '10',
      quantity: 4,
    });

    // 4 adet eşleşsin (kalan 6 rezerve kilitli kalır).
    await prisma.$transaction(async tx => {
      const sellRow = await tx.marketDeployment.findUniqueOrThrow({ where: { id: sell.data.id } });
      const net = await tx.techNetwork.findUniqueOrThrow({ where: { id: pair.id } });
      await matchOrder(tx, sellRow, net, 50);
    });

    const mid = await pool(buyer);
    expect(mid.reserved).toBe(60); // 100 rezerve − 40 harcandı

    await expireNow(buy.data.id);
    const result = await processExpiredMarketOrders();
    expect(result.cancelled).toBeGreaterThanOrEqual(1);

    // Kalan 60 iade; harcanan 40 satıcıda.
    expect(await pool(buyer)).toEqual({ balance: mid.balance + 60, reserved: 0 });
    const after = await prisma.marketDeployment.findUniqueOrThrow({ where: { id: buy.data.id } });
    expect(after.status).toBe('CANCELLED');
    expect(after.remainingQty).toBe(6);
    expect(after.filledQuantity).toBe(4);
  });

  it('MARKET emri geçmiş expiresAt ile bile EXPIRE OLMAZ', async () => {
    const seller = await mkUser('s3');
    const { item, pair } = await mkPair('s3');
    await prisma.userItem.create({
      data: { userId: seller, itemId: item.id, level: 0, quantity: 5 },
    });

    const { data } = await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'MARKET',
      quantity: 2,
    });
    await expireNow(data.id);

    const before = await prisma.marketDeployment.findUniqueOrThrow({ where: { id: data.id } });
    const result = await processExpiredMarketOrders();

    expect(result.cancelled).toBe(0);
    const after = await prisma.marketDeployment.findUniqueOrThrow({ where: { id: data.id } });
    expect(after.status).toBe(before.status);
    expect(after.status).not.toBe('CANCELLED');
  });

  it('expiresAt = null olan LIMIT emri hiç taranmaz', async () => {
    const buyer = await mkUser('b4');
    const { pair } = await mkPair('b4');

    const { data } = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 1,
    });

    const result = await processExpiredMarketOrders();
    expect(result.cancelled).toBe(0);
    expect(
      (await prisma.marketDeployment.findUniqueOrThrow({ where: { id: data.id } })).status,
    ).toBe('OPEN');
    expect(await pool(buyer)).toEqual({ balance: 2_990, reserved: 10 });
  });
});
