/**
 * MARKETPLACE — `expiresAt` sözleşmesi.
 *
 * KARAR: (a) ONAR (modül yolu + model/alan adları). Test edilen kural DURUYOR:
 *   • `expiresAt` verilmezse LIMIT emri ASLA sona ermez (null = "never").
 *   • Gelecek tarih aynen saklanır.
 *   • Geçmiş tarih 400 ile reddedilir.
 *   • MARKET emri emir defterinde beklemez ⇒ `expiresAt` HİÇ yazılmaz.
 * Yol değişimi: `marketplace/order/market.order.*` → `marketplace/deployment/
 * market.deployment.*`, `tradePairId` → `techNetworkId`, `USD` → `P1X`.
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
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';

const mockedNotify = sendNotificationEvent as jest.Mock;

let seq = 0;
let USER = '';
let PAIR = '';
let BASE = '';

beforeAll(async () => {
  await resetDatabase();

  USER = `mktexp${String(++seq).padStart(3, '0')}`;
  await prisma.user.create({
    data: {
      id: USER,
      username: USER,
      email: `${USER}@cryptohighway.com`,
      name: USER,
      identities: { email: [`${USER}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  const core = await prisma.memoryCore.create({ data: { userId: USER, p1xBalance: 10_000 } });
  await prisma.memoryCorePoolBalance.create({
    data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: 10_000 },
  });

  const item = await prisma.item.create({
    data: {
      name: 'Market Expiry Gold',
      imageUrl: 'https://example.com/item.png',
      itemCode: 'MARKET_EXPIRY_GOLD',
      consumable: false,
      description: 'expiry fixture',
      status: 'ACTIVE',
    },
  });
  BASE = item.id;
  const pair = await prisma.techNetwork.create({
    data: { baseItemId: item.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 },
  });
  PAIR = pair.id;

  await prisma.userItem.create({ data: { userId: USER, itemId: BASE, level: 0, quantity: 50 } });
}, 120000);

beforeEach(() => {
  jest.clearAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

const sell = (patch: Record<string, unknown>) =>
  createMarketDeployment({
    userId: USER,
    techNetworkId: PAIR,
    side: 'SELL',
    type: 'LIMIT',
    quantity: 2,
    // Fiyat bu dosyada TESADÜFİDİR (konu `expiresAt`). Eskiden '12.5' idi;
    // P1X paritelerinde birim fiyat artık TAMSAYI olmak zorunda — kesirli P1X
    // ekonomide temsil edilemez ve rezerv/iade asimetrisiyle para BASIYORDU
    // (market.deployment.service.ts §2b · tests/marketplace INV-9).
    price: '12',
    ...patch,
  });

describe('Marketplace `expiresAt` sözleşmesi', () => {
  it('expiresAt verilmezse LIMIT emri ASLA sona ermez (null) ve bildirim "never" der', async () => {
    const { data } = await sell({ price: '12' });

    expect(data.expiresAt).toBeNull();
    expect(mockedNotify).toHaveBeenCalledWith(
      expect.objectContaining({
        templateKey: 'marketplace_order_created',
        data: expect.objectContaining({ expiresAt: 'never' }),
      }),
    );
  });

  it('gelecek tarih AYNEN saklanır', async () => {
    const future = new Date(Date.now() + 15 * 60 * 1000);
    const { data } = await sell({ price: '13', expiresAt: future.toISOString() });

    // `createMarketDeployment` DOĞRUDAN çağrılır (HTTP değil): `expiresAt`
    // gerçek bir `Date`tir. Eski `as string` cast'i tip yalanıydı ve
    // `diagnostics:false` sayesinde sessizce geçiyordu.
    expect(data.expiresAt).toBeInstanceOf(Date);
    expect(data.expiresAt?.toISOString()).toBe(future.toISOString());
    const row = await prisma.marketDeployment.findUniqueOrThrow({ where: { id: data.id } });
    expect(row.expiresAt?.toISOString()).toBe(future.toISOString());
  });

  it('geçmiş tarih 400 ile reddedilir ve emir YAZILMAZ', async () => {
    const before = await prisma.marketDeployment.count({ where: { userId: USER } });

    await expect(
      sell({ price: '14', quantity: 1, expiresAt: new Date(Date.now() - 60_000).toISOString() }),
    ).rejects.toMatchObject({ statusCode: 400 });

    expect(await prisma.marketDeployment.count({ where: { userId: USER } })).toBe(before);
  });

  it('MARKET emrinde expiresAt gönderilse bile YAZILMAZ (defterde beklemez)', async () => {
    const seller = `${USER}m`;
    await prisma.user.create({
      data: {
        id: seller,
        username: seller,
        email: `${seller}@cryptohighway.com`,
        name: seller,
        identities: { email: [`${seller}@cryptohighway.com`] },
        provider: 'password',
        platform: 'IOS',
        isVerified: true,
        status: 'ACTIVE',
      },
    });
    const core = await prisma.memoryCore.create({ data: { userId: seller, p1xBalance: 1_000 } });
    await prisma.memoryCorePoolBalance.create({
      data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: 1_000 },
    });
    await prisma.userItem.create({
      data: { userId: seller, itemId: BASE, level: 0, quantity: 5 },
    });

    const { data } = await createMarketDeployment({
      userId: seller,
      techNetworkId: PAIR,
      side: 'SELL',
      type: 'MARKET',
      quantity: 1,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    });

    expect(data.expiresAt).toBeNull();
    const row = await prisma.marketDeployment.findUniqueOrThrow({ where: { id: data.id } });
    expect(row.expiresAt).toBeNull();
  });
});
