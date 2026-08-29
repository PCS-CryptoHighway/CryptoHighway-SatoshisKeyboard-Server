/**
 * MARKETPLACE EŞLEŞME MOTORU — TAKER FİYAT KORUMASI (iki para invaryantı).
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN BU DOSYA
 *
 * `matching.engine.ts` içindeki `priceFilter` bloğu (satır ~52-62) PİNSİZDİ:
 * tamamen silindiğinde 341 testin HİÇBİRİ kırılmıyordu. Yani iki para kuralı
 * yalnızca kod yorumunda ("FIX audit #14 … over-spend YAPAMAZ") yaşıyordu.
 *
 *   INV-1 · TAKER AŞIRI-HARCAMA TAVANI (LIMIT)
 *     LIMIT BUY  → limitin ÜSTÜNDEKİ ask'lerle eşleşemez (alıcı fazla ödemez).
 *     LIMIT SELL → limitin ALTINDAKİ bid'lerle eşleşemez (satıcı ucuza vermez).
 *
 *   INV-2 · MARKET KAYMA (SLIPPAGE) SINIRI
 *     MARKET BUY (maxPrice)  → maxPrice üstü ask'ler ELENİR.
 *     MARKET SELL (minPrice) → minPrice altı bid'ler ELENİR.
 *     Sınır VERİLMEZSE davranış eskisi gibi (tüm fiyatlar) — geriye dönük uyum.
 *
 * ÖLÇÜLEN ŞEY KORUMANIN VARLIĞI DEĞİL ETKİSİDİR: gerçek emir defteri kurulur,
 * gerçek `matchOrder` çalıştırılır, sonra (a) OLUŞAN TRADE fiyatları, (b) P1X
 * bakiye/rezerv hareketi, (c) envanter hareketi, (d) sınır dışı maker'ın
 * DOKUNULMAMIŞ kalması doğrulanır. Tuzağı kuran taraf her testte defterde
 * bekler: filtre kalkarsa taker o pahalı/ucuz maker'ı yer ve sayılar kayar.
 *
 * Eşleştirme prod'da async worker'dadır (`market.deployment.worker.ts:92`);
 * burada worker'ın yaptığının aynısı yapılır: emir `createMarketDeployment`
 * ile (gerçek rezervasyonla) açılır, sonra tek transaction içinde `matchOrder`.
 */

jest.mock('bullmq', () => ({
  Queue: class {
    add = jest.fn().mockResolvedValue(undefined);
    addBulk = jest.fn().mockResolvedValue(undefined);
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
jest.mock('../../src/features/tme/tme.service', () => ({
  tickTme: jest.fn().mockResolvedValue(undefined),
  openStandAttempt: jest.fn().mockResolvedValue(undefined),
  rollTmeDays: jest.fn().mockResolvedValue({ processed: 0, skipped: false }),
  isMovementCloseReason: () => false,
}));

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  createMarketDeployment,
  marketBuy,
  marketSell,
} from '../../src/features/marketplace/deployment/market.deployment.service';
import { matchOrder } from '../../src/features/marketplace/engine/matching.engine';

let seq = 0;
const uid = (tag: string) => `pg${String(++seq).padStart(3, '0')}${tag}`.slice(0, 40);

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

/** MemoryCore CROSS modda: TERMINAL havuzu MAIN'e düşer (getOperationalPool). */
async function pool(userId: string) {
  const core = await prisma.memoryCore.findUniqueOrThrow({
    where: { userId },
    include: { poolBalances: true },
  });
  const main = core.poolBalances.find(p => p.pool === 'MAIN')!;
  const balance = Number(main.p1xBalance);
  const reserved = Number(main.p1xReserved);
  return { balance, reserved, total: balance + reserved };
}

async function mkPair(tag: string) {
  const item = await prisma.item.create({
    data: {
      name: `Guard ${tag} ${seq}`,
      imageUrl: 'https://example.com/i.png',
      itemCode: `GUARD_${tag}_${++seq}`,
      consumable: false,
      description: 'price guard fixture',
      status: 'ACTIVE',
    },
  });
  const pair = await prisma.techNetwork.create({
    data: { baseItemId: item.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 },
  });
  return { item, pair };
}

const giveItem = (userId: string, itemId: string, quantity: number) =>
  prisma.userItem.create({ data: { userId, itemId, level: 0, quantity } });

const itemQty = async (userId: string, itemId: string) =>
  (await prisma.userItem.findFirst({ where: { userId, itemId, level: 0 } }))?.quantity ?? 0;

const orderRow = (id: string) =>
  prisma.marketDeployment.findUniqueOrThrow({ where: { id } });

/**
 * Emrin GERÇEKTEN oluşan dolumları (trade kayıtları) — fiyat ölçümünün kaynağı.
 * `executedAt` postgres `now()` (transaction saati) olduğundan aynı transaction
 * içindeki dolumlar eşit zaman damgası taşır ⇒ sıralama FİYATA göre yapılır.
 */
async function fills(orderId: string) {
  const rows = await prisma.marketExchange.findMany({
    where: { OR: [{ buyOrderId: orderId }, { sellOrderId: orderId }] },
  });
  return rows
    .map(r => ({ price: Number(r.price), quantity: r.quantity }))
    .sort((a, b) => a.price - b.price);
}

/** Worker'ın (market.deployment.worker.ts:92) yaptığı tek batch eşleştirme. */
async function runMatch(orderId: string, techNetworkId: string) {
  return prisma.$transaction(async tx => {
    const order = await tx.marketDeployment.findUniqueOrThrow({ where: { id: orderId } });
    const net = await tx.techNetwork.findUniqueOrThrow({ where: { id: techNetworkId } });
    return matchOrder(tx, order, net, 50);
  });
}

beforeAll(async () => {
  await resetDatabase();
}, 120000);

beforeEach(() => {
  jest.clearAllMocks();
});

afterAll(async () => {
  await prisma.$disconnect();
});

// ─────────────────────────────────────────────────────────────────────────────
describe('INV-1 — LIMIT taker aşırı-harcama tavanı', () => {
  it('LIMIT BUY limitin ÜSTÜNDEKİ ask ile eşleşemez: ucuz maker dolar, pahalı maker DOKUNULMAZ', async () => {
    const cheap = await mkUser('c1'); // ask 5
    const rich = await mkUser('r1'); // ask 50 — tuzak
    const buyer = await mkUser('b1');
    const { item, pair } = await mkPair('lb');
    await giveItem(cheap, item.id, 2);
    await giveItem(rich, item.id, 5);

    const cheapAsk = await createMarketDeployment({
      userId: cheap,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '5',
      quantity: 2,
    });
    const richAsk = await createMarketDeployment({
      userId: rich,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '50',
      quantity: 5,
    });

    // Taker: 6 adet isteniyor ama tavan 10 → yalnız 2 adet (fiyat 5) uygun.
    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 6,
    });
    expect(await pool(buyer)).toEqual({ balance: 9_940, reserved: 60, total: 10_000 });

    const res = await runMatch(buy.data.id, pair.id);

    // (a) OLUŞAN dolumlar: yalnız tavanın altındaki maker.
    const done = await fills(buy.data.id);
    expect(done).toEqual([{ price: 5, quantity: 2 }]);
    expect(done.every(f => f.price <= 10)).toBe(true);
    expect(res.totalFilledQuantity).toBe(2);

    // (b) Para: TAM 10 P1X harcandı (2 × 5); tavan × miktar = 60'ın altında.
    expect(await pool(buyer)).toEqual({ balance: 9_940, reserved: 50, total: 9_990 });
    expect(await pool(cheap)).toEqual({ balance: 10_010, reserved: 0, total: 10_010 });

    // (c) Tuzak maker hiç dokunulmadı — ne parası ne malı hareket etti.
    expect(await pool(rich)).toEqual({ balance: 10_000, reserved: 0, total: 10_000 });
    expect(await itemQty(rich, item.id)).toBe(5);
    const richRow = await orderRow(richAsk.data.id);
    expect(richRow.status).toBe('OPEN');
    expect(richRow.remainingQty).toBe(5);
    expect(richRow.filledQuantity).toBe(0);

    // (d) Envanter + emir durumu.
    expect(await itemQty(buyer, item.id)).toBe(2);
    expect(await itemQty(cheap, item.id)).toBe(0);
    expect(await orderRow(cheapAsk.data.id)).toMatchObject({ status: 'FILLED', remainingQty: 0 });
    expect(await orderRow(buy.data.id)).toMatchObject({
      status: 'PARTIAL',
      filledQuantity: 2,
      remainingQty: 4,
    });
  });

  it('LIMIT SELL limitin ALTINDAKİ bid ile eşleşemez: ucuz bid DOKUNULMAZ', async () => {
    const high = await mkUser('h1'); // bid 12
    const low = await mkUser('l1'); // bid 3 — tuzak
    const seller = await mkUser('s1');
    const { item, pair } = await mkPair('ls');
    await giveItem(seller, item.id, 6);

    const highBid = await createMarketDeployment({
      userId: high,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '12',
      quantity: 2,
    });
    const lowBid = await createMarketDeployment({
      userId: low,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '3',
      quantity: 5,
    });

    const sell = await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '10',
      quantity: 6,
    });

    await runMatch(sell.data.id, pair.id);

    // (a) Yalnız tabanın üstündeki bid doldu.
    const done = await fills(sell.data.id);
    expect(done).toEqual([{ price: 12, quantity: 2 }]);
    expect(done.every(f => f.price >= 10)).toBe(true);

    // (b) Satıcı 24 P1X aldı, 2 mal verdi (kalan 4 mal hâlâ rezervde bekliyor).
    expect(await pool(seller)).toEqual({ balance: 10_024, reserved: 0, total: 10_024 });
    expect(await itemQty(seller, item.id)).toBe(4);
    expect(await itemQty(high, item.id)).toBe(2);

    // (c) Ucuz bid dokunulmamış: rezervi duruyor, emri OPEN, mal almadı.
    expect(await pool(low)).toEqual({ balance: 9_985, reserved: 15, total: 10_000 });
    expect(await itemQty(low, item.id)).toBe(0);
    expect(await orderRow(lowBid.data.id)).toMatchObject({
      status: 'OPEN',
      remainingQty: 5,
      filledQuantity: 0,
    });
    expect(await orderRow(highBid.data.id)).toMatchObject({ status: 'FILLED', remainingQty: 0 });
    expect(await orderRow(sell.data.id)).toMatchObject({
      status: 'PARTIAL',
      filledQuantity: 2,
      remainingQty: 4,
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('INV-2 — MARKET kayma (slippage) sınırı', () => {
  it('MARKET BUY maxPrice üstü ask ile eşleşemez: taker yalnız sınır içi öder', async () => {
    const cheap = await mkUser('c2'); // ask 4
    const rich = await mkUser('r2'); // ask 100 — tuzak
    const buyer = await mkUser('b2');
    const { item, pair } = await mkPair('mb');
    await giveItem(cheap, item.id, 2);
    await giveItem(rich, item.id, 5);

    await createMarketDeployment({
      userId: cheap,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '4',
      quantity: 2,
    });
    const richAsk = await createMarketDeployment({
      userId: rich,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '100',
      quantity: 5,
    });

    // MARKET BUY 6 adet, kayma tavanı 10.
    // NOT (P2 düzeltmesi): rezervasyon `calculateQuote`'u AYNI sınırla çağırır →
    // yalnız sınır içi defter kilitlenir (2 × 4 = 8). Sınır dışı 100'lük ask ne
    // kilide ne dolumla girer. Buradaki ölçüm HARCANAN paradır.
    const buy = await marketBuy({
      userId: buyer,
      techNetworkId: pair.id,
      quantity: 6,
      maxPrice: '10',
    });
    const afterReserve = await pool(buyer);
    expect(afterReserve).toEqual({ balance: 9_992, reserved: 8, total: 10_000 });
    expect(Number((await orderRow(buy.data.id)).maxPrice)).toBe(10);

    await runMatch(buy.data.id, pair.id);

    // (a) Sınır içi tek dolum.
    const done = await fills(buy.data.id);
    expect(done).toEqual([{ price: 4, quantity: 2 }]);
    expect(done.every(f => f.price <= 10)).toBe(true);

    // (b) GERÇEKTEN harcanan para = 8; rezerv birebir tüketildi, kilitli kuruş kalmadı.
    const after = await pool(buyer);
    expect(afterReserve.total - after.total).toBe(8);
    expect(after).toEqual({ balance: 9_992, reserved: 0, total: 9_992 });
    expect(await pool(cheap)).toEqual({ balance: 10_008, reserved: 0, total: 10_008 });

    // (c) Sınır dışı maker dokunulmadı.
    expect(await pool(rich)).toEqual({ balance: 10_000, reserved: 0, total: 10_000 });
    expect(await itemQty(rich, item.id)).toBe(5);
    expect(await orderRow(richAsk.data.id)).toMatchObject({
      status: 'OPEN',
      remainingQty: 5,
      filledQuantity: 0,
    });
    expect(await itemQty(buyer, item.id)).toBe(2);
  });

  it('MARKET SELL minPrice altı bid ile eşleşemez: taker malını ucuza kaptırmaz', async () => {
    const high = await mkUser('h2'); // bid 20
    const low = await mkUser('l2'); // bid 1 — tuzak
    const seller = await mkUser('s2');
    const { item, pair } = await mkPair('ms');
    await giveItem(seller, item.id, 6);

    await createMarketDeployment({
      userId: high,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '20',
      quantity: 2,
    });
    const lowBid = await createMarketDeployment({
      userId: low,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '1',
      quantity: 10,
    });

    const sell = await marketSell({
      userId: seller,
      techNetworkId: pair.id,
      quantity: 6,
      minPrice: '10',
    });
    expect(Number((await orderRow(sell.data.id)).minPrice)).toBe(10);

    await runMatch(sell.data.id, pair.id);

    // (a) Sınır altı bid elendi.
    const done = await fills(sell.data.id);
    expect(done).toEqual([{ price: 20, quantity: 2 }]);
    expect(done.every(f => f.price >= 10)).toBe(true);

    // (b) Satıcı 2 mal verdi, 40 P1X aldı; 4 malı DURUYOR.
    expect(await pool(seller)).toEqual({ balance: 10_040, reserved: 0, total: 10_040 });
    expect(await itemQty(seller, item.id)).toBe(4);
    expect(await itemQty(high, item.id)).toBe(2);

    // (c) Ucuz bid dokunulmadı.
    expect(await pool(low)).toEqual({ balance: 9_990, reserved: 10, total: 10_000 });
    expect(await itemQty(low, item.id)).toBe(0);
    expect(await orderRow(lowBid.data.id)).toMatchObject({
      status: 'OPEN',
      remainingQty: 10,
      filledQuantity: 0,
    });
  });

  it('sınırsız MARKET BUY eski davranışı korur: defterdeki her fiyattan doldurur', async () => {
    const cheap = await mkUser('c3');
    const rich = await mkUser('r3');
    const buyer = await mkUser('b3');
    const { item, pair } = await mkPair('mn');
    await giveItem(cheap, item.id, 2);
    await giveItem(rich, item.id, 2);

    await createMarketDeployment({
      userId: cheap,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '4',
      quantity: 2,
    });
    await createMarketDeployment({
      userId: rich,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '30',
      quantity: 2,
    });

    // maxPrice YOK → filtre uygulanmaz (geriye dönük uyum).
    const buy = await marketBuy({ userId: buyer, techNetworkId: pair.id, quantity: 4 });
    expect((await orderRow(buy.data.id)).maxPrice).toBeNull();

    await runMatch(buy.data.id, pair.id);

    expect(await fills(buy.data.id)).toEqual([
      { price: 4, quantity: 2 },
      { price: 30, quantity: 2 },
    ]);
    expect(await itemQty(buyer, item.id)).toBe(4);
    // 8 + 60 = 68 harcandı, rezerv tam tüketildi (FILLED → artan yok).
    expect(await pool(buyer)).toEqual({ balance: 9_932, reserved: 0, total: 9_932 });
    expect(await pool(rich)).toEqual({ balance: 10_060, reserved: 0, total: 10_060 });
  });
});
