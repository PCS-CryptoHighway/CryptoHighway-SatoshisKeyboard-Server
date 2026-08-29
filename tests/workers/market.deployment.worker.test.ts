/**
 * MARKET DEPLOYMENT WORKER — eşleşme ve varlık transferi.
 *
 * KARAR: (a) ONAR. İş DURUYOR, adlar değişti:
 *   src/workers/market.order.worker  → market.deployment.worker
 *   MarketOrderWorker                → MarketDeploymentWorker
 *   createMarketOrder                → createMarketDeployment
 *   tradePairId/tradePair            → techNetworkId/techNetwork
 *   USD                              → P1X
 *
 * EK KAPSAMA (eskisinde YOKTU): `finalizeMarketOrder` — likidite yetmediğinde
 * MARKET emrinin kullanılmayan rezervi İADE edilir ve emir terminal duruma
 * çekilir. Bu dal bir audit CRITICAL'ının (fon kaçağı) kapandığı yerdir ve
 * bugüne kadar sıfır testi vardı.
 */

jest.mock('bullmq', () => {
  class QueueMock {
    add = jest.fn().mockResolvedValue(undefined);
    close = jest.fn().mockResolvedValue(undefined);
  }
  class WorkerMock {
    close = jest.fn().mockResolvedValue(undefined);
    constructor(_name: string, _processor: unknown, _opts: unknown) {}
    on() {
      return this;
    }
  }
  return { Worker: WorkerMock, Queue: QueueMock };
});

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
import { MarketDeploymentWorker } from '../../src/workers/market.deployment.worker';
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';

const mockedNotify = sendNotificationEvent as jest.Mock;

/** Private `processJob`'ı `this` bağını koruyarak çağırır. */
const runJob = (worker: unknown, orderId: string, techNetworkId: string) =>
  (
    worker as Record<string, (job: { data: { orderId: string; techNetworkId: string } }) => Promise<void>>
  ).processJob({ data: { orderId, techNetworkId } });

let seq = 0;
const uid = (t: string) => `mw${String(++seq).padStart(3, '0')}${t}`.slice(0, 40);

async function mkUser(tag: string, balance = 3_000) {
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
  const core = await prisma.memoryCore.create({ data: { userId: id, p1xBalance: balance } });
  await prisma.memoryCorePoolBalance.create({
    data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: balance },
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

async function mkItem(tag: string) {
  return prisma.item.create({
    data: {
      name: `MW ${tag} ${seq}`,
      imageUrl: 'https://example.com/i.png',
      itemCode: `MW_${tag}_${++seq}`,
      consumable: false,
      description: 'market worker fixture',
      status: 'ACTIVE',
    },
  });
}

const qty = async (userId: string, itemId: string) => {
  const ui = await prisma.userItem.findFirst({ where: { userId, itemId, level: 0 } });
  return ui?.quantity ?? 0;
};

beforeAll(async () => {
  await resetDatabase();
}, 120000);

beforeEach(() => {
  jest.clearAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('MarketDeploymentWorker — P1X çifti eşleşmesi', () => {
  it('emirler eşleşir; P1X ve item el değiştirir, işlem kaydı yazılır', async () => {
    const buyer = await mkUser('buy');
    const seller = await mkUser('sell');
    const gold = await mkItem('gold');
    const pair = await prisma.techNetwork.create({
      data: { baseItemId: gold.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 },
    });
    await prisma.userItem.create({
      data: { userId: seller, itemId: gold.id, level: 0, quantity: 5 },
    });

    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 5,
    });
    const sell = await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '9',
      quantity: 5,
    });

    mockedNotify.mockClear();
    const worker = new MarketDeploymentWorker();
    await runJob(worker, sell.data.id, pair.id);

    expect(
      (await prisma.marketDeployment.findUniqueOrThrow({ where: { id: buy.data.id } })).status,
    ).toBe('FILLED');
    expect(
      (await prisma.marketDeployment.findUniqueOrThrow({ where: { id: sell.data.id } })).status,
    ).toBe('FILLED');

    // Alıcı 50 rezerve etmişti; defter fiyatı 10 ⇒ 50 harcandı.
    expect(await pool(buyer)).toEqual({ balance: 2_950, reserved: 0 });
    expect((await pool(seller)).balance).toBe(3_050);

    expect(await qty(buyer, gold.id)).toBe(5);
    expect(await qty(seller, gold.id)).toBe(0);

    const trades = await prisma.marketExchange.findMany({ where: { techNetworkId: pair.id } });
    expect(trades).toHaveLength(1);
    expect(Number(trades[0].price)).toBe(10);
    expect(Number(trades[0].totalAmount)).toBe(50);

    const filled = mockedNotify.mock.calls.filter(
      c => c[0]?.templateKey === 'marketplace_order_filled',
    );
    expect(filled).toHaveLength(2);
  });

  it('karşı emir YOKSA LIMIT emri açık kalır ve rezerv durur', async () => {
    const buyer = await mkUser('lonely');
    const gold = await mkItem('lonely');
    const pair = await prisma.techNetwork.create({
      data: { baseItemId: gold.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 },
    });

    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 5,
    });

    const worker = new MarketDeploymentWorker();
    await runJob(worker, buy.data.id, pair.id);

    expect(
      (await prisma.marketDeployment.findUniqueOrThrow({ where: { id: buy.data.id } })).status,
    ).toBe('OPEN');
    expect(await pool(buyer)).toEqual({ balance: 2_950, reserved: 50 });
  });
});

describe('MarketDeploymentWorker — ITEM quote (takas) eşleşmesi', () => {
  it('base ve quote item karşılıklı transfer edilir', async () => {
    const buyer = await mkUser('swb');
    const seller = await mkUser('sws');
    const gold = await mkItem('swgold');
    const silver = await mkItem('swsilver');
    const pair = await prisma.techNetwork.create({
      data: {
        baseItemId: gold.id,
        quoteAsset: 'ITEM',
        quoteItemId: silver.id,
        status: 'ACTIVE',
        minQuantity: 1,
      },
    });
    await prisma.userItem.create({
      data: { userId: seller, itemId: gold.id, level: 0, quantity: 10 },
    });
    await prisma.userItem.create({
      data: { userId: buyer, itemId: silver.id, level: 0, quantity: 100 },
    });

    const sell = await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '2',
      quantity: 10,
    });
    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'MARKET',
      quantity: 10,
    });

    const worker = new MarketDeploymentWorker();
    await runJob(worker, buy.data.id, pair.id);

    expect(
      (await prisma.marketDeployment.findUniqueOrThrow({ where: { id: sell.data.id } })).status,
    ).toBe('FILLED');
    expect(
      (await prisma.marketDeployment.findUniqueOrThrow({ where: { id: buy.data.id } })).status,
    ).toBe('FILLED');

    expect(await qty(buyer, gold.id)).toBe(10);
    expect(await qty(seller, gold.id)).toBe(0);
    expect(await qty(buyer, silver.id)).toBe(80);
    expect(await qty(seller, silver.id)).toBe(20);
  });
});

describe('MarketDeploymentWorker — finalizeMarketOrder (fon kaçağı kapanı)', () => {
  it('likidite yetmeyen MARKET BUY: kullanılmayan rezerv İADE edilir, emir terminal olur', async () => {
    const buyer = await mkUser('mbuy');
    const seller = await mkUser('msell');
    const gold = await mkItem('mgold');
    const pair = await prisma.techNetwork.create({
      data: { baseItemId: gold.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 },
    });
    // Defterde YALNIZ 2 adet var.
    await prisma.userItem.create({
      data: { userId: seller, itemId: gold.id, level: 0, quantity: 2 },
    });
    await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '10',
      quantity: 2,
    });

    const before = await pool(buyer);
    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'MARKET',
      quantity: 2,
    });
    const reservedNow = (await pool(buyer)).reserved;
    expect(reservedNow).toBeGreaterThan(0);

    const worker = new MarketDeploymentWorker();
    await runJob(worker, buy.data.id, pair.id);

    const after = await prisma.marketDeployment.findUniqueOrThrow({ where: { id: buy.data.id } });
    // MARKET emri defterde BEKLEMEZ: ya FILLED ya CANCELLED.
    expect(['FILLED', 'CANCELLED']).toContain(after.status);
    expect(Number(after.reservedAmount)).toBe(0);

    // Kilitli P1X kalmaz; ödenen tutar kadar bakiye düşer, fazlası iade edilir.
    const post = await pool(buyer);
    expect(post.reserved).toBe(0);
    expect(post.balance).toBe(before.balance - 20);
  });

  it('hiç likidite yoksa MARKET BUY iptal olur ve rezervin TAMAMI iade edilir', async () => {
    const buyer = await mkUser('nol');
    const seller = await mkUser('nolS');
    const gold = await mkItem('nolgold');
    const pair = await prisma.techNetwork.create({
      data: { baseItemId: gold.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 },
    });
    // Rezerv hesabı için defterde bir emir olmalı; eşleşmeden ÖNCE iptal edilir.
    await prisma.userItem.create({
      data: { userId: seller, itemId: gold.id, level: 0, quantity: 3 },
    });
    const book = await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '10',
      quantity: 3,
    });

    const before = await pool(buyer);
    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'MARKET',
      quantity: 3,
    });
    expect((await pool(buyer)).reserved).toBe(30);

    // Karşı emir işlem görmeden kaybolsun (likidite sıfırlandı).
    await prisma.marketDeployment.update({
      where: { id: book.data.id },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
    });

    const worker = new MarketDeploymentWorker();
    await runJob(worker, buy.data.id, pair.id);

    const after = await prisma.marketDeployment.findUniqueOrThrow({ where: { id: buy.data.id } });
    expect(after.status).toBe('CANCELLED');
    expect(Number(after.reservedAmount)).toBe(0);
    expect(await pool(buyer)).toEqual({ balance: before.balance, reserved: 0 });
  });
});
