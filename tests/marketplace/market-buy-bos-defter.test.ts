/**
 * BOŞ DEFTERDE MARKET BUY — DÜRÜST 409, PARA KIPIRDAMAZ.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * KAPATILAN KUSUR
 *
 * P1X-quote çiftte satıcı yokken (ya da `maxPrice` sınırının altında satıcı
 * yokken) MARKET BUY 500 dönüyordu: `calculateQuote` tahmini 0 çıkarıyor,
 * `reserveFunds` şeması 0 tutarı `amount must be greater than 0` ile
 * reddediyor, `reserveFunds`'ın catch'i ZodError'u `prismaProblems`'a verip
 * 500'e çeviriyordu. ITEM-quote ikizi aynı durumda zaten
 * `409 Not enough sell orders in market` diyordu → P1X dalı aynı sözleşmeye
 * bağlandı (yeni hata adı uydurulmadı).
 *
 * Para: kontrol `reserveFunds`'tan ÖNCE, işlem içinde → rezerv hiç açılmaz;
 * bakiye, rezerv, MemoryCore kaydı ve emir tablosu aynen kalır.
 */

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
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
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

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { HttpError } from '../../src/core/types/error';
import {
  createMarketDeployment,
  marketBuy,
} from '../../src/features/marketplace/deployment/market.deployment.service';

let seq = 0;
const uid = (tag: string) => `mb${String(++seq).padStart(3, '0')}${tag}`.slice(0, 40);

const START_BALANCE = 10_000;

async function mkUser(tag: string): Promise<string> {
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
  const core = await prisma.memoryCore.create({ data: { userId: id, p1xBalance: START_BALANCE } });
  await prisma.memoryCorePoolBalance.create({
    data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: START_BALANCE, p1xReserved: 0 },
  });
  return id;
}

/** Oyuncunun parasının tam fotoğrafı: havuz + çekirdek + işlem kaydı + emir sayısı. */
async function snapshot(userId: string) {
  const core = await prisma.memoryCore.findUniqueOrThrow({
    where: { userId },
    include: { poolBalances: true },
  });
  const main = core.poolBalances.find(p => p.pool === 'MAIN')!;
  return {
    coreBalance: core.p1xBalance.toString(),
    coreReserved: core.p1xReserved.toString(),
    poolBalance: main.p1xBalance.toString(),
    poolReserved: main.p1xReserved.toString(),
    txRows: await prisma.memoryCoreTransaction.count({ where: { memoryCoreId: core.id } }),
    orders: await prisma.marketDeployment.count({ where: { userId } }),
  };
}

async function mkP1xPair(tag: string) {
  const base = await prisma.item.create({
    data: {
      name: `Bos ${tag} ${seq}`,
      imageUrl: 'https://example.com/i.png',
      itemCode: `BOS_${tag}_${++seq}`,
      consumable: false,
      description: 'empty book fixture',
      status: 'ACTIVE',
    },
  });
  const pair = await prisma.techNetwork.create({
    data: { baseItemId: base.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 },
  });
  return { base, pair };
}

async function expect409(p: Promise<unknown>) {
  const err = await p.then(
    () => null,
    e => e,
  );
  expect(err).toBeInstanceOf(HttpError);
  expect({ status: (err as HttpError).statusCode, message: (err as HttpError).message }).toEqual({
    status: 409,
    message: 'Not enough sell orders in market',
  });
}

beforeAll(async () => {
  await resetDatabase();
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('P1X MARKET BUY — satıcısız defter', () => {
  it('boş defter → 409 (500 DEĞİL), bakiye/rezerv/kayıt/emir değişmez', async () => {
    const buyer = await mkUser('BUY');
    const { pair } = await mkP1xPair('EMPTY');
    const before = await snapshot(buyer);

    await expect409(marketBuy({ userId: buyer, techNetworkId: pair.id, quantity: 3 }));

    expect(await snapshot(buyer)).toEqual(before);
    expect(before.poolBalance).toBe(String(START_BALANCE));
    expect(before.poolReserved).toBe('0');
  });

  it('createMarketDeployment üzerinden de aynı sözleşme (tek boğaz)', async () => {
    const buyer = await mkUser('BUY2');
    const { pair } = await mkP1xPair('EMPTY2');
    const before = await snapshot(buyer);

    await expect409(
      createMarketDeployment({
        userId: buyer,
        techNetworkId: pair.id,
        side: 'BUY',
        type: 'MARKET',
        quantity: 1,
      }),
    );

    expect(await snapshot(buyer)).toEqual(before);
  });

  it('satıcı var ama hepsi maxPrice ÜSTÜNDE → 409, para kıpırdamaz', async () => {
    const buyer = await mkUser('BUY3');
    const seller = await mkUser('SELL3');
    const { base, pair } = await mkP1xPair('CAP');
    await prisma.userItem.create({ data: { userId: seller, itemId: base.id, level: 0, quantity: 5 } });
    await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      quantity: 5,
      price: '50',
    });
    const before = await snapshot(buyer);

    await expect409(
      marketBuy({ userId: buyer, techNetworkId: pair.id, quantity: 2, maxPrice: '10' }),
    );

    expect(await snapshot(buyer)).toEqual(before);
  });

  it('satıcı sınır içindeyse MARKET BUY eskisi gibi açılır ve rezerv alır (kapsam dar)', async () => {
    const buyer = await mkUser('BUY4');
    const seller = await mkUser('SELL4');
    const { base, pair } = await mkP1xPair('OK');
    await prisma.userItem.create({ data: { userId: seller, itemId: base.id, level: 0, quantity: 5 } });
    await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      quantity: 5,
      price: '7',
    });

    const { data } = await marketBuy({ userId: buyer, techNetworkId: pair.id, quantity: 2 });

    expect(data.type).toBe('MARKET');
    expect((await snapshot(buyer)).poolReserved).toBe('14');
  });
});
