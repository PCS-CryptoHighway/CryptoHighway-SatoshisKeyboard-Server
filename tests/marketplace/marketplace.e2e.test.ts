/**
 * MARKETPLACE — emir defteri, rezervasyon ve eşleşme muhasebesi.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * BU DOSYA NEDEN YENİDEN YAZILDI (silinmedi)
 *
 * 114 gündür ölüydü: `a30a24c` `src/features/marketplace/order/*` ağacını
 * `.../deployment/*`'a taşıdı, testin `jest.mock` yolu güncellenmedi ⇒ 15 test
 * HİÇ çalışmadı. Özellik duruyor, adları değişti ⇒ karar: (c) YENİDEN YAZ.
 *
 *   market.order.queue     → market.deployment.queue
 *   market.order.service   → market.deployment.service
 *   createMarketOrder      → createMarketDeployment
 *   cancelMarketOrder      → cancelMarketDeployment
 *   prisma.marketOrder     → prisma.marketDeployment
 *   prisma.tradePair       → prisma.techNetwork  (tradePairId → techNetworkId)
 *   quoteAsset 'USD'       → 'P1X'
 *
 * ÖNCEKİNDEN FARK: rota/auth katmanı yerine SERVİS seviyesi. Sebep ölçüm:
 * `market.deployment.service`'in 8 export'undan yalnız 1'ine (o da TME yan
 * etkisi için) dokunuluyordu; rezervasyon ve bakiye doğruluğu ölçülmüyordu.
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

jest.mock('../../src/features/leaderboard/leaderboard.queue', () => ({
  LEADERBOARD_QUEUE_NAME: 'leaderboard_entry',
  leaderboardQueue: { add: jest.fn().mockResolvedValue(undefined), addBulk: jest.fn() },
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
  isMovementCloseReason: (r: unknown) => r === 'MANUAL',
}));

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  createMarketDeployment,
  cancelMarketDeployment,
  getMarketQuote,
  getMarketSnapshot,
  listUserOrders,
} from '../../src/features/marketplace/deployment/market.deployment.service';
import { marketOrderQueue } from '../../src/features/marketplace/deployment/market.deployment.queue';
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';

const mockedQueueAdd = marketOrderQueue.add as jest.Mock;
const mockedNotify = sendNotificationEvent as jest.Mock;

let seq = 0;
const uid = (tag: string) => `mkt${String(++seq).padStart(3, '0')}${tag}`.slice(0, 40);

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
  return id;
}

async function mkCore(userId: string, balance = 10_000) {
  const core = await prisma.memoryCore.create({ data: { userId, p1xBalance: balance } });
  await prisma.memoryCorePoolBalance.create({
    data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: balance, p1xReserved: 0 },
  });
  return core;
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
      name: `MKT ${tag} ${seq}`,
      imageUrl: 'https://example.com/i.png',
      itemCode: `MKT_${tag}_${++seq}`,
      consumable: false,
      description: 'marketplace fixture',
      status: 'ACTIVE',
    },
  });
}

/** P1X-quote çift. */
async function mkP1xPair(tag: string) {
  const base = await mkItem(tag);
  const pair = await prisma.techNetwork.create({
    data: { baseItemId: base.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 },
  });
  return { base, pair };
}

/** ITEM-quote (takas) çifti. */
async function mkItemPair(tag: string) {
  const base = await mkItem(`${tag}B`);
  const quote = await mkItem(`${tag}Q`);
  const pair = await prisma.techNetwork.create({
    data: {
      baseItemId: base.id,
      quoteAsset: 'ITEM',
      quoteItemId: quote.id,
      status: 'ACTIVE',
      minQuantity: 1,
    },
  });
  return { base, quote, pair };
}

const giveItem = (userId: string, itemId: string, quantity: number) =>
  prisma.userItem.create({ data: { userId, itemId, level: 0, quantity } });

const activeReservations = (orderId: string) =>
  prisma.marketItemReservation.findMany({ where: { marketOrderId: orderId } });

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
describe('LIMIT SELL — base item rezervasyonu (SOFT lock)', () => {
  it('rezervasyon satırı açılır; item MİKTARI düşmez (available üzerinden kilit)', async () => {
    const u = await mkUser('sell');
    await mkCore(u);
    const { base, pair } = await mkP1xPair('sell');
    await giveItem(u, base.id, 10);

    const { data } = await createMarketDeployment({
      userId: u,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '5',
      quantity: 4,
    });

    expect(data.status).toBe('OPEN');
    expect(data.remainingQty).toBe(4);

    const rows = await activeReservations(data.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ quantity: 4, consumedQuantity: 0, status: 'ACTIVE' });

    // SOFT lock: sahip olunan miktar DEĞİŞMEZ.
    const ui = await prisma.userItem.findFirstOrThrow({ where: { userId: u, itemId: base.id } });
    expect(ui.quantity).toBe(10);

    expect(mockedQueueAdd).toHaveBeenCalledTimes(1);
  });

  it('rezerve edilmiş miktarın ÜSTÜNE ikinci SELL reddedilir', async () => {
    const u = await mkUser('sell2');
    await mkCore(u);
    const { base, pair } = await mkP1xPair('sell2');
    await giveItem(u, base.id, 5);

    await createMarketDeployment({
      userId: u,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '5',
      quantity: 4,
    });

    await expect(
      createMarketDeployment({
        userId: u,
        techNetworkId: pair.id,
        side: 'SELL',
        type: 'LIMIT',
        price: '5',
        quantity: 2,
      }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_AVAILABLE_ITEMS' });

    expect(await prisma.marketDeployment.count({ where: { userId: u } })).toBe(1);
  });

  it('hiç item yoksa INSUFFICIENT_ITEMS ve emir yazılmaz', async () => {
    const u = await mkUser('sell3');
    await mkCore(u);
    const { pair } = await mkP1xPair('sell3');

    await expect(
      createMarketDeployment({
        userId: u,
        techNetworkId: pair.id,
        side: 'SELL',
        type: 'LIMIT',
        price: '5',
        quantity: 1,
      }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_ITEMS' });
    expect(await prisma.marketDeployment.count({ where: { userId: u } })).toBe(0);
  });

  it('minQuantity altındaki emir 400 ile reddedilir', async () => {
    const u = await mkUser('minq');
    await mkCore(u);
    const { base } = await mkP1xPair('minqBase');
    const pair = await prisma.techNetwork.create({
      data: { baseItemId: base.id, quoteAsset: 'ITEM', quoteItemId: base.id, status: 'ACTIVE', minQuantity: 5 },
    });
    await giveItem(u, base.id, 10);

    await expect(
      createMarketDeployment({
        userId: u,
        techNetworkId: pair.id,
        side: 'SELL',
        type: 'LIMIT',
        price: '5',
        quantity: 2,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('LIMIT BUY — P1X rezervasyonu (HARD lock)', () => {
  it('fiyat × miktar kadar P1X rezerve edilir (bakiyeden düşer)', async () => {
    const u = await mkUser('buy');
    await mkCore(u);
    const { pair } = await mkP1xPair('buy');

    const { data } = await createMarketDeployment({
      userId: u,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 5,
    });

    expect(data.status).toBe('OPEN');
    expect(await pool(u)).toEqual({ balance: 9_950, reserved: 50 });
  });

  it('iptal rezervi TAM iade eder', async () => {
    const u = await mkUser('buycxl');
    await mkCore(u);
    const { pair } = await mkP1xPair('buycxl');

    const { data } = await createMarketDeployment({
      userId: u,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 5,
    });
    expect(await pool(u)).toEqual({ balance: 9_950, reserved: 50 });

    await cancelMarketDeployment({ orderId: data.id, userId: u });

    expect(await pool(u)).toEqual({ balance: 10_000, reserved: 0 });
    expect(
      (await prisma.marketDeployment.findUniqueOrThrow({ where: { id: data.id } })).status,
    ).toBe('CANCELLED');
  });

  it('bakiye yetmezse rezervasyon reddedilir ve emir yazılmaz', async () => {
    const u = await mkUser('buypoor');
    await mkCore(u, 10);
    const { pair } = await mkP1xPair('buypoor');

    await expect(
      createMarketDeployment({
        userId: u,
        techNetworkId: pair.id,
        side: 'BUY',
        type: 'LIMIT',
        price: '10',
        quantity: 5,
      }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_USD' });

    expect(await pool(u)).toEqual({ balance: 10, reserved: 0 });
    expect(await prisma.marketDeployment.count({ where: { userId: u } })).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('ITEM-quote (takas) çifti', () => {
  it('BUY quote item rezervasyonu açar (ceil(price × qty))', async () => {
    const u = await mkUser('swap');
    await mkCore(u);
    const { quote, pair } = await mkItemPair('swap');
    await giveItem(u, quote.id, 100);

    const { data } = await createMarketDeployment({
      userId: u,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '2.5',
      quantity: 3,
    });

    const rows = await activeReservations(data.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].quantity).toBe(8); // ceil(2.5 * 3) = 8
    expect(rows[0].itemId).toBe(quote.id);
  });

  it('quote item yetmezse INSUFFICIENT_QUOTE_ITEMS', async () => {
    const u = await mkUser('swappoor');
    await mkCore(u);
    const { quote, pair } = await mkItemPair('swappoor');
    await giveItem(u, quote.id, 2);

    await expect(
      createMarketDeployment({
        userId: u,
        techNetworkId: pair.id,
        side: 'BUY',
        type: 'LIMIT',
        price: '2.5',
        quantity: 3,
      }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_QUOTE_ITEMS' });
  });

  it('iptal ITEM rezervasyonunu CANCELLED yapar (miktar geri EKLENMEZ — soft lock)', async () => {
    const u = await mkUser('swapcxl');
    await mkCore(u);
    const { quote, pair } = await mkItemPair('swapcxl');
    await giveItem(u, quote.id, 100);

    const { data } = await createMarketDeployment({
      userId: u,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '2',
      quantity: 3,
    });
    await cancelMarketDeployment({ orderId: data.id, userId: u });

    const rows = await activeReservations(data.id);
    expect(rows[0].status).toBe('CANCELLED');
    const ui = await prisma.userItem.findFirstOrThrow({ where: { userId: u, itemId: quote.id } });
    expect(ui.quantity).toBe(100); // hiç düşmemişti, geri de eklenmez
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('iptal yetkisi ve durum kapıları', () => {
  it('BAŞKASININ emri iptal edilemez (403) ve rezerv oynamaz', async () => {
    const owner = await mkUser('own');
    const other = await mkUser('oth');
    await mkCore(owner);
    await mkCore(other);
    const { pair } = await mkP1xPair('own');

    const { data } = await createMarketDeployment({
      userId: owner,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 5,
    });

    await expect(
      cancelMarketDeployment({ orderId: data.id, userId: other }),
    ).rejects.toMatchObject({ statusCode: 403 });

    expect(await pool(owner)).toEqual({ balance: 9_950, reserved: 50 });
  });

  it('iptal edilmiş emir TEKRAR iptal edilemez (409) — rezerv iki kez iade edilmez', async () => {
    const u = await mkUser('dblcxl');
    await mkCore(u);
    const { pair } = await mkP1xPair('dblcxl');

    const { data } = await createMarketDeployment({
      userId: u,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 5,
    });
    await cancelMarketDeployment({ orderId: data.id, userId: u });

    await expect(cancelMarketDeployment({ orderId: data.id, userId: u })).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(await pool(u)).toEqual({ balance: 10_000, reserved: 0 });
  });

  it('olmayan emir 404', async () => {
    const u = await mkUser('nf');
    await expect(
      cancelMarketDeployment({ orderId: '00000000-0000-4000-8000-000000000000', userId: u }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('quote / snapshot / liste', () => {
  it('quote emir defterinden doldurur; likidite yoksa availableQuantity 0', async () => {
    const seller = await mkUser('qs');
    const buyer = await mkUser('qb');
    await mkCore(seller);
    await mkCore(buyer);
    const { base, pair } = await mkP1xPair('quote');
    await giveItem(seller, base.id, 10);

    const empty = await getMarketQuote(pair.id, 'BUY', 3);
    expect(empty.availableQuantity).toBe(0);

    await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '7',
      quantity: 10,
    });

    const quote = await getMarketQuote(pair.id, 'BUY', 3);
    expect(quote.availableQuantity).toBeGreaterThanOrEqual(3);
    expect(Number(quote.estimatedTotal)).toBe(21);
  });

  it('snapshot bid/ask seviyelerini toplar', async () => {
    const seller = await mkUser('ss');
    const buyer = await mkUser('sb');
    await mkCore(seller);
    await mkCore(buyer);
    const { base, pair } = await mkP1xPair('snap');
    await giveItem(seller, base.id, 10);

    await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '9',
      quantity: 4,
    });
    await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '3',
      quantity: 2,
    });

    const snap = await getMarketSnapshot(pair.id);
    expect(snap.asks.some(a => Number(a.price) === 9)).toBe(true);
    expect(snap.bids.some(b => Number(b.price) === 3)).toBe(true);
  });

  it('olmayan çift için snapshot 404', async () => {
    await expect(getMarketSnapshot('00000000-0000-4000-8000-000000000000')).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('listUserOrders yalnız çağıranın emirlerini döner', async () => {
    const a = await mkUser('la');
    const b = await mkUser('lb');
    await mkCore(a);
    await mkCore(b);
    const { pair } = await mkP1xPair('list');

    await createMarketDeployment({
      userId: a,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '1',
      quantity: 1,
    });
    await createMarketDeployment({
      userId: b,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '1',
      quantity: 1,
    });

    const res = await listUserOrders({ query: {} } as never, a);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].userId).toBe(a);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('çift durumu', () => {
  it('PAUSED çiftte emir açılamaz (404)', async () => {
    const u = await mkUser('paused');
    await mkCore(u);
    const { base, pair } = await mkP1xPair('paused');
    await giveItem(u, base.id, 5);
    await prisma.techNetwork.update({ where: { id: pair.id }, data: { status: 'PAUSED' } });

    await expect(
      createMarketDeployment({
        userId: u,
        techNetworkId: pair.id,
        side: 'SELL',
        type: 'LIMIT',
        price: '5',
        quantity: 1,
      }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('LIMIT emri oluşunca bildirim gider ve kuyruğa iş atılır', async () => {
    const u = await mkUser('notif');
    await mkCore(u);
    const { base, pair } = await mkP1xPair('notif');
    await giveItem(u, base.id, 5);

    const { data } = await createMarketDeployment({
      userId: u,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '5',
      quantity: 1,
    });

    expect(mockedQueueAdd).toHaveBeenCalledWith('match-order', {
      orderId: data.id,
      techNetworkId: pair.id,
    });
    expect(mockedNotify).toHaveBeenCalledWith(
      expect.objectContaining({ templateKey: 'marketplace_order_created' }),
    );
  });
});

/**
 * 🔴 EŞZAMANLI BUY — BAKİYE İKİ KEZ REZERVE EDİLEMEZ (2026-08-21)
 *
 * `tests/store/store.buy.test.ts`in kırmızı testlerinden biri
 * *"race: two different buyers, only one succeeds"* idi ve o paket "kasıtlı
 * borç" diye taşınıyordu. İDDİA ÖLÇÜLDÜ: yarış davranışının SELL yarısı
 * `tests/store/store.item.test.ts`te yeşil ("race: stok 1 iken iki eşzamanlı
 * ilan"), ama BUY yarısı — yani AYNI BAKİYENİN eşzamanlı iki emirde iki kez
 * rezerve edilmesi — hiçbir nöbette yoktu. `pg_sleep` deseni tüm `tests/`
 * ağacında TEK dosyada geçiyordu.
 *
 * Kod tarafı İKİ KİLİTLE korunuyor ve MUTASYON TURU bunun ÜST ÜSTE bir
 * savunma olduğunu gösterdi (2026-08-21, ölçüldü):
 *   `reserveFunds` → `lockMemoryCoreByUserId` (MemoryCore satırı FOR UPDATE)
 *                  → `reserveFromPool` → `lockPoolBalance` (PoolBalance FOR UPDATE)
 * Kilitlerden YALNIZ BİRİNİ sökmek bu nöbeti KIRMAZ — 3'er turda ölçüldü,
 * ikisinde de muhasebe birebir aynı kaldı ({basarili:2, bakiye:20, rezerv:80}),
 * çünkü kalan kilit tek başına serileştiriyor. İKİSİ BİRDEN sökülünce nöbet
 * 3/3 kırılıyor. Yani bu iki kilit ölü kod DEĞİL, üst üste; ve "tek kilidi
 * sökmek yeşil bıraktı" gözlemi nöbetin zayıflığı değil, savunmanın
 * derinliğidir. (Aynı gölgeleme deseni bu turda marketplace fiyat kapısında
 * ve fact_balance nöbetinde de çıktı.)
 *
 * ⚠ HAVUZ ISITMASI ŞART — ölçülmüş ders (`store.item.test.ts`, 2026-08-17):
 * ısıtma olmadan süreçteki İLK eşzamanlı çift Prisma bağlantı havuzunda tek
 * bağlantı üzerinden SIRAYLA koşar ve kod yarışlı olsa bile test GEÇER.
 * `SELECT 1` ile ısıtma İŞE YARAMAZ (mikrosaniyede biter); `pg_sleep` örtüşen
 * transaction'ları garantiler ve havuzu ≥2 bağlantı açmaya zorlar.
 */
describe('eşzamanlı BUY — aynı bakiye iki kez rezerve edilemez', () => {
  it('bakiye 2 emre yeterken 5 eşzamanlı BUY: TAM OLARAK 2 geçer, rezerv bakiyeyi AŞMAZ', async () => {
    const u = await mkUser('racebuy');
    await mkCore(u, 100); // 100 P1X
    const { pair } = await mkP1xPair('racebuy');

    // Havuz ısıtması — örtüşen transaction'lar (salt okur).
    await Promise.all(
      Array.from({ length: 3 }, () =>
        prisma.$transaction(t => t.$queryRaw`SELECT pg_sleep(0.3)::text AS s`),
      ),
    );

    // Her emir 10 × 4 = 40 P1X rezerve eder → 100 P1X yalnız İKİ emre yeter.
    const sonuclar = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        createMarketDeployment({
          userId: u,
          techNetworkId: pair.id,
          side: 'BUY',
          type: 'LIMIT',
          price: '10',
          quantity: 4,
        }),
      ),
    );

    const basarili = sonuclar.filter(r => r.status === 'fulfilled').length;
    const reddedilen = sonuclar.filter(
      r => r.status === 'rejected' && (r.reason as { code?: string })?.code === 'INSUFFICIENT_USD',
    ).length;

    expect(basarili).toBe(2);
    expect(reddedilen).toBe(3);

    // 🔴 ASIL SÖZLEŞME: muhasebe tutmalı. Yarış varsa rezerv 80'i aşar ya da
    // bakiye negatife düşer — ikisi de para basmak demektir.
    const p = await pool(u);
    expect(p.reserved).toBe(80);
    expect(p.balance).toBe(20);
    expect(p.balance).toBeGreaterThanOrEqual(0);

    // Ve defterde tam iki emir vardır — reddedilenler HİÇ yazılmaz.
    expect(await prisma.marketDeployment.count({ where: { userId: u } })).toBe(2);
  }, 60000);
});
