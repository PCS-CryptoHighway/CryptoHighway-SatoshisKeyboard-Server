/**
 * MARKETPLACE REZERVASYON MUHASEBESİ — OYUNCUNUN PARASININ GERİ DÖNÜŞÜ.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN BU DOSYA
 *
 * Rezervasyon hep FAZLA kilitler (LIMIT'te limit×miktar, MARKET'te quote).
 * Gerçek dolum daha ucuza olabilir. Aradaki FARKIN oyuncuya geri dönmesi iki
 * ayrı yerde yaşıyordu ve İKİSİ DE PİNSİZDİ:
 *
 *   INV-3 · TAM DOLUMDA "PARA ÜSTÜ" (matching.engine.ts:317-352)
 *     LIMIT BUY tamamen dolduğunda kilitli kalan fark `releaseFunds` ile iade
 *     edilir ve emrin `reservedAmount`'u 0'lanır. Bu çağrı SİLİNDİĞİNDE 803
 *     testin HİÇBİRİ kırılmıyordu → oyuncunun parası sessizce kilitli kalırdı.
 *
 *   INV-4 · KISMİ/SIFIR DOLUMDA ARTAN REZERV (market.deployment.worker.ts:136)
 *     MARKET emri order book'ta beklemez; döngü FILLED olmadan biterse
 *     `finalizeMarketOrder` artanı iade eder. Bu private metot HİÇBİR testte
 *     çalışmıyordu.
 *
 *   INV-5 · ITEM-quote (takas) yolu
 *     Fiyat filtresi + `Math.ceil` yuvarlaması + soft-lock rezervasyonun
 *     etkileşimi uçtan uca hiç ölçülmemişti.
 *
 *   INV-6 · ITEM-quote "para üstü" iadesi ARZI BOZMAZ (matching.engine.ts:317-352)
 *     ITEM rezervasyonu SOFT'tur (emir açılırken `userItem.quantity` düşmez).
 *     Kullanılmayan kısmı `userItem.quantity`'ye geri EKLEMEK, hiç düşülmemiş
 *     miktara hard credit yapıp ITEM BASIYORDU (limit yükseldikçe basılan
 *     miktar artıyordu). Serbest bırakma yalnız rezervasyon kaydında yapılır.
 *
 * Ölçüm biçimi: gerçek DB, gerçek emir defteri, gerçek rezervasyon
 * (`createMarketDeployment` / `marketBuy`), gerçek eşleştirme. Sonra PARA
 * SAYILIR — bakiye, rezerv, MemoryCore işlem kaydı, envanter.
 *
 *   INV-7 · MARKET rezervasyonu KAYMA SINIRINI uygular (P2 düzeltmesi)
 *     Rezervasyon eskiden `maxPrice`'ı yok sayıp defterin tamamını kilitliyordu
 *     (azami meşru harcama 60 iken 408 P1X). Artık kilit, sınır içinde
 *     harcanabilecek azami tutarı aşamaz.
 *
 *   INV-8 · TAHMİN = GERÇEKLEŞECEK DOLUM (P3 düzeltmesi)
 *     `calculateQuote` kayma sınırını almıyordu → oyuncuya 6 adet/408 tahmini
 *     dönüp gerçekte 2 adet/8 ile kapanıyordu. Artık sınır tahmine de uygulanır;
 *     sınır geçilmeyen çağrılar eski (sınırsız) sonucu aynen alır.
 */

const mockWorkerProcessors: Array<(job: unknown) => Promise<unknown>> = [];

jest.mock('bullmq', () => ({
  Queue: class {
    add = jest.fn().mockResolvedValue(undefined);
    addBulk = jest.fn().mockResolvedValue(undefined);
    close = jest.fn().mockResolvedValue(undefined);
  },
  Worker: class {
    constructor(_name: string, processor: (job: unknown) => Promise<unknown>) {
      mockWorkerProcessors.push(processor);
    }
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
import { Prisma } from '@prisma/client';
import { resetDatabase } from '../utils/resetDatabase';
import {
  cancelMarketDeployment,
  createMarketDeployment,
  getMarketQuote,
  marketBuy,
} from '../../src/features/marketplace/deployment/market.deployment.service';
import { matchOrder } from '../../src/features/marketplace/engine/matching.engine';
import { MarketDeploymentWorker } from '../../src/workers/market.deployment.worker';
import { getMarketQuoteHandler } from '../../src/features/marketplace/deployment/market.deployment.controller';
import type { MarketQuoteResult } from '../../src/features/marketplace/deployment/market.deployment.types';
import type { AuthRequest } from '../../src/core/types/request';
import type { NextFunction, Response } from 'express';

let seq = 0;
const uid = (tag: string) => `rf${String(++seq).padStart(3, '0')}${tag}`.slice(0, 40);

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

/** Bir kullanıcının belirli tipteki MemoryCore işlem kayıtları (para izinin kanıtı). */
async function ledger(userId: string, type: 'RESERVE' | 'RELEASE' | 'TRADE_BUY' | 'TRADE_SELL') {
  const core = await prisma.memoryCore.findUniqueOrThrow({ where: { userId } });
  const rows = await prisma.memoryCoreTransaction.findMany({
    where: { memoryCoreId: core.id, type },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map(r => ({
    amount: Number(r.amount),
    referenceId: r.referenceId,
    referenceType: r.referenceType,
    description: r.description,
  }));
}

async function mkItem(tag: string) {
  return prisma.item.create({
    data: {
      name: `Refund ${tag} ${seq}`,
      imageUrl: 'https://example.com/i.png',
      itemCode: `REFUND_${tag}_${++seq}`,
      consumable: false,
      description: 'reservation refund fixture',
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

/** ITEM-quote (takas) çifti: base item, quote item ile ödenir. */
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

const itemQty = async (userId: string, itemId: string) =>
  (await prisma.userItem.findFirst({ where: { userId, itemId, level: 0 } }))?.quantity ?? 0;

const orderRow = (id: string) => prisma.marketDeployment.findUniqueOrThrow({ where: { id } });

const reservationRow = (orderId: string) =>
  prisma.marketItemReservation.findFirstOrThrow({ where: { marketOrderId: orderId } });

/** Emrin GERÇEKTEN oluşan dolumları (trade kayıtları). */
async function fills(orderId: string) {
  const rows = await prisma.marketExchange.findMany({
    where: { OR: [{ buyOrderId: orderId }, { sellOrderId: orderId }] },
  });
  return rows
    .map(r => ({ price: Number(r.price), quantity: r.quantity }))
    .sort((a, b) => a.price - b.price);
}

/** Worker'ın (market.deployment.worker.ts:92) yaptığı TEK batch eşleştirme. */
async function runMatch(orderId: string, techNetworkId: string) {
  return prisma.$transaction(async tx => {
    const order = await tx.marketDeployment.findUniqueOrThrow({ where: { id: orderId } });
    const net = await tx.techNetwork.findUniqueOrThrow({ where: { id: techNetworkId } });
    return matchOrder(tx, order, net, 50);
  });
}

/**
 * GERÇEK worker job'ı: `MarketDeploymentWorker` kurulur, BullMQ `Worker`
 * mock'u constructor'a verilen işleyiciyi yakalar, işleyici elle çağrılır.
 * Böylece prod akışının tamamı koşar: eşleştirme döngüsü → notifyFilledOrders
 * → finalizeMarketOrder. (private metotlara elle dokunulmaz.)
 */
async function runWorkerJob(orderId: string, techNetworkId: string) {
  mockWorkerProcessors.length = 0;
  const worker = new MarketDeploymentWorker();
  expect(mockWorkerProcessors).toHaveLength(1);
  await mockWorkerProcessors[0]({ id: 'test-job', data: { orderId, techNetworkId } });
  await worker.close();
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
describe('INV-3 — TAM DOLUMDA TAKER "PARA ÜSTÜ" İADESİ (LIMIT BUY · P1X)', () => {
  it('limit ÜSTÜNDE kilitlenip DAHA UCUZA dolan emirde fark oyuncuya GERİ DÖNER', async () => {
    const maker = await mkUser('m1');
    const buyer = await mkUser('b1');
    const { base, pair } = await mkP1xPair('r1');
    await giveItem(maker, base.id, 3);

    // Defter: 3 adet @ 5.
    const ask = await createMarketDeployment({
      userId: maker,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '5',
      quantity: 3,
    });

    // Taker limit 10 → 10 × 3 = 30 KİLİTLENİR (gerçek maliyet 15 olacak).
    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '10',
      quantity: 3,
    });
    expect(await pool(buyer)).toEqual({ balance: 9_970, reserved: 30, total: 10_000 });
    expect(Number((await orderRow(buy.data.id)).reservedAmount)).toBe(30);

    await runMatch(buy.data.id, pair.id);

    // (a) Emir TAM doldu, maker fiyatından.
    expect(await fills(buy.data.id)).toEqual([{ price: 5, quantity: 3 }]);
    expect(await orderRow(buy.data.id)).toMatchObject({
      status: 'FILLED',
      filledQuantity: 3,
      remainingQty: 0,
    });

    // (b) ⚠️ ASIL ÖLÇÜM — para üstü SERBEST. Kilitli hiçbir kuruş kalmadı.
    //     15 harcandı; 30 − 15 = 15 iade edildi.
    expect(await pool(buyer)).toEqual({ balance: 9_985, reserved: 0, total: 9_985 });

    // (c) Emrin rezerv alanı da sıfırlandı (yoksa iptal yolu ikinci kez iade eder).
    expect(Number((await orderRow(buy.data.id)).reservedAmount)).toBe(0);

    // (d) İade MemoryCore defterine YAZILDI — izlenebilir para izi.
    expect(await ledger(buyer, 'RELEASE')).toEqual([
      {
        amount: 15,
        referenceId: buy.data.id,
        referenceType: 'MARKET_ORDER',
        description: 'Unused reservation return',
      },
    ]);
    expect(await ledger(buyer, 'TRADE_BUY')).toMatchObject([{ amount: 15 }]);

    // (e) Karşı taraf tam ödendi, mal el değiştirdi.
    expect(await pool(maker)).toEqual({ balance: 10_015, reserved: 0, total: 10_015 });
    expect(await itemQty(buyer, base.id)).toBe(3);
    expect(await itemQty(maker, base.id)).toBe(0);
    expect(await orderRow(ask.data.id)).toMatchObject({ status: 'FILLED', remainingQty: 0 });
  });

  it('birden çok kademeden dolan emirde iade TAM olarak kullanılmayan kadardır (fazla iade YOK)', async () => {
    const m1 = await mkUser('m2');
    const m2 = await mkUser('m3');
    const buyer = await mkUser('b2');
    const { base, pair } = await mkP1xPair('r2');
    await giveItem(m1, base.id, 2);
    await giveItem(m2, base.id, 2);

    await createMarketDeployment({
      userId: m1,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '3',
      quantity: 2,
    });
    await createMarketDeployment({
      userId: m2,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '7',
      quantity: 2,
    });

    // Limit 9 × 4 = 36 kilitlenir; gerçek maliyet 2×3 + 2×7 = 20.
    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '9',
      quantity: 4,
    });
    expect(await pool(buyer)).toEqual({ balance: 9_964, reserved: 36, total: 10_000 });

    await runMatch(buy.data.id, pair.id);

    expect(await fills(buy.data.id)).toEqual([
      { price: 3, quantity: 2 },
      { price: 7, quantity: 2 },
    ]);
    // İade = 36 − 20 = 16, ne bir eksik ne bir fazla.
    expect(await pool(buyer)).toEqual({ balance: 9_980, reserved: 0, total: 9_980 });
    expect(await ledger(buyer, 'RELEASE')).toEqual([
      {
        amount: 16,
        referenceId: buy.data.id,
        referenceType: 'MARKET_ORDER',
        description: 'Unused reservation return',
      },
    ]);
    expect(Number((await orderRow(buy.data.id)).reservedAmount)).toBe(0);
    expect(await itemQty(buyer, base.id)).toBe(4);
  });

  it('TAM FİYATINDAN dolan emirde iade YAPILMAZ (rezerv birebir tüketilir)', async () => {
    const maker = await mkUser('m4');
    const buyer = await mkUser('b3');
    const { base, pair } = await mkP1xPair('r3');
    await giveItem(maker, base.id, 4);

    await createMarketDeployment({
      userId: maker,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '6',
      quantity: 4,
    });
    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '6',
      quantity: 4,
    });
    expect(await pool(buyer)).toEqual({ balance: 9_976, reserved: 24, total: 10_000 });

    await runMatch(buy.data.id, pair.id);

    // Para üstü YOK → RELEASE kaydı da YOK (uydurma iade oyuncuya para basardı).
    expect(await pool(buyer)).toEqual({ balance: 9_976, reserved: 0, total: 9_976 });
    expect(await ledger(buyer, 'RELEASE')).toEqual([]);
    expect(Number((await orderRow(buy.data.id)).reservedAmount)).toBe(0);
    expect(await pool(maker)).toEqual({ balance: 10_024, reserved: 0, total: 10_024 });
  });

  it('KISMİ dolumda iade YOK; kalan rezerv emirde bekler ve iptalde geri döner', async () => {
    const maker = await mkUser('m5');
    const buyer = await mkUser('b4');
    const { base, pair } = await mkP1xPair('r4');
    await giveItem(maker, base.id, 1);

    await createMarketDeployment({
      userId: maker,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '4',
      quantity: 1,
    });
    // 8 × 3 = 24 kilit; defterde 1 adet var.
    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '8',
      quantity: 3,
    });

    await runMatch(buy.data.id, pair.id);

    // LIMIT emri defterde beklemeye devam eder: 24 − 4 = 20 hâlâ kilitli.
    expect(await orderRow(buy.data.id)).toMatchObject({ status: 'PARTIAL', remainingQty: 2 });
    expect(await pool(buyer)).toEqual({ balance: 9_976, reserved: 20, total: 9_996 });
    expect(Number((await orderRow(buy.data.id)).reservedAmount)).toBe(20);
    expect(await ledger(buyer, 'RELEASE')).toEqual([]);

    // İptal edildiğinde kalan 20 eksiksiz geri döner (toplam 9_996 = 10_000 − 4).
    await cancelMarketDeployment({ orderId: buy.data.id, userId: buyer });
    expect(await pool(buyer)).toEqual({ balance: 9_996, reserved: 0, total: 9_996 });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('INV-4 — MARKET emrinde ARTAN REZERVİN worker tarafından iadesi', () => {
  it('kısmi dolum: kilitlenip harcanmayan P1X worker job sonunda GERİ DÖNER', async () => {
    const cheap = await mkUser('c1');
    const rich = await mkUser('x1');
    const buyer = await mkUser('b5');
    const { base, pair } = await mkP1xPair('r5');
    await giveItem(cheap, base.id, 3);
    await giveItem(rich, base.id, 2);

    await createMarketDeployment({
      userId: cheap,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '4',
      quantity: 3,
    });
    const kaybolanAsk = await createMarketDeployment({
      userId: rich,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '6',
      quantity: 2,
    });

    // İki ask de kayma sınırının (10) İÇİNDE: quote 3×4 + 2×6 = 24 kilitlenir
    // (azami meşru harcama 5 × 10 = 50; kilit onun altında — INV-7).
    const buy = await marketBuy({
      userId: buyer,
      techNetworkId: pair.id,
      quantity: 5,
      maxPrice: '10',
    });
    expect(await pool(buyer)).toEqual({ balance: 9_976, reserved: 24, total: 10_000 });

    // Yarış: worker koşmadan önce 6'lık ask çekilir → yalnız 3 adet dolabilir.
    await cancelMarketDeployment({ orderId: kaybolanAsk.data.id, userId: rich });

    await runWorkerJob(buy.data.id, pair.id);

    // (a) Kalan likiditeden dolum: 3 × 4 = 12 harcandı.
    expect(await fills(buy.data.id)).toEqual([{ price: 4, quantity: 3 }]);
    expect(await itemQty(buyer, base.id)).toBe(3);

    // (b) ⚠️ ASIL ÖLÇÜM — 12 P1X kilitli KALMADI, oyuncuya döndü.
    expect(await pool(buyer)).toEqual({ balance: 9_988, reserved: 0, total: 9_988 });
    expect(await ledger(buyer, 'RELEASE')).toEqual([
      {
        amount: 12,
        referenceId: buy.data.id,
        referenceType: 'MARKET_ORDER',
        description: 'MARKET order finalize: unused reservation return',
      },
    ]);

    // (c) MARKET emri defterde beklemez: terminal duruma çekildi, rezerv alanı 0.
    const row = await orderRow(buy.data.id);
    expect(row).toMatchObject({ status: 'FILLED', filledQuantity: 3, remainingQty: 2 });
    expect(Number(row.reservedAmount)).toBe(0);
    expect(row.filledAt).not.toBeNull();
  });

  it('sıfır dolum (likidite kayboldu): rezervin TAMAMI döner, emir CANCELLED olur', async () => {
    const maker = await mkUser('m6');
    const buyer = await mkUser('b6');
    const { base, pair } = await mkP1xPair('r6');
    await giveItem(maker, base.id, 3);

    const ask = await createMarketDeployment({
      userId: maker,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '5',
      quantity: 3,
    });
    const buy = await marketBuy({ userId: buyer, techNetworkId: pair.id, quantity: 3 });
    expect(await pool(buyer)).toEqual({ balance: 9_985, reserved: 15, total: 10_000 });

    // Worker job'ı koşmadan ÖNCE maker emrini çeker (yarış: likidite buharlaşır).
    await cancelMarketDeployment({ orderId: ask.data.id, userId: maker });

    await runWorkerJob(buy.data.id, pair.id);

    // Hiç dolum yok → tek kuruş harcanmadı, kilit tamamen çözüldü.
    expect(await fills(buy.data.id)).toEqual([]);
    expect(await pool(buyer)).toEqual({ balance: 10_000, reserved: 0, total: 10_000 });
    expect(await ledger(buyer, 'RELEASE')).toEqual([
      {
        amount: 15,
        referenceId: buy.data.id,
        referenceType: 'MARKET_ORDER',
        description: 'MARKET order finalize: unused reservation return',
      },
    ]);
    const row = await orderRow(buy.data.id);
    expect(row).toMatchObject({ status: 'CANCELLED', filledQuantity: 0 });
    expect(Number(row.reservedAmount)).toBe(0);
  });

  it('MARKET emri TAM dolunca finalize İKİNCİ kez iade YAPMAZ (çift iade koruması)', async () => {
    const maker = await mkUser('m7');
    const buyer = await mkUser('b7');
    const { base, pair } = await mkP1xPair('r7');
    await giveItem(maker, base.id, 3);

    await createMarketDeployment({
      userId: maker,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '5',
      quantity: 3,
    });
    const buy = await marketBuy({ userId: buyer, techNetworkId: pair.id, quantity: 3 });
    expect(await pool(buyer)).toEqual({ balance: 9_985, reserved: 15, total: 10_000 });

    await runWorkerJob(buy.data.id, pair.id);

    // Rezerv birebir tüketildi; artan olmadığı için RELEASE kaydı hiç yok.
    expect(await pool(buyer)).toEqual({ balance: 9_985, reserved: 0, total: 9_985 });
    expect(await ledger(buyer, 'RELEASE')).toEqual([]);
    expect(await orderRow(buy.data.id)).toMatchObject({ status: 'FILLED', remainingQty: 0 });

    // Job yeniden çalışsa (BullMQ retry) para YİNE oynamamalı.
    await runWorkerJob(buy.data.id, pair.id);
    expect(await pool(buyer)).toEqual({ balance: 9_985, reserved: 0, total: 9_985 });
    expect(await ledger(buyer, 'RELEASE')).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('INV-5 — ITEM-quote (takas) yolu: fiyat filtresi + ceil + rezervasyon', () => {
  it('uçtan uca takas: limit üstü ask elenir, quote item birebir el değiştirir', async () => {
    const seller = await mkUser('s1');
    const trap = await mkUser('t1');
    const buyer = await mkUser('b8');
    const { base, quote, pair } = await mkItemPair('sw1');
    await giveItem(seller, base.id, 3);
    await giveItem(trap, base.id, 5);
    await giveItem(buyer, quote.id, 30);

    // Defter: 3 adet @ 2 quote-item (uygun) + 5 adet @ 9 (limit üstü tuzak).
    const goodAsk = await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '2',
      quantity: 3,
    });
    const trapAsk = await createMarketDeployment({
      userId: trap,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '9',
      quantity: 5,
    });

    // Alıcı limit 2 → rezervasyon ceil(2 × 3) = 6 quote item (SOFT lock: miktar düşmez).
    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '2',
      quantity: 3,
    });
    expect(await itemQty(buyer, quote.id)).toBe(30); // soft lock — henüz düşmedi
    expect(await reservationRow(buy.data.id)).toMatchObject({
      quantity: 6,
      consumedQuantity: 0,
      itemId: quote.id,
      status: 'ACTIVE',
    });

    await runMatch(buy.data.id, pair.id);

    // (a) Fiyat filtresi ITEM yolunda da geçerli: yalnız 2'lik ask doldu.
    expect(await fills(buy.data.id)).toEqual([{ price: 2, quantity: 3 }]);
    expect(await orderRow(trapAsk.data.id)).toMatchObject({ status: 'OPEN', filledQuantity: 0 });
    expect(await itemQty(trap, base.id)).toBe(5);

    // (b) Ödeme: alıcıdan 6 quote item ÇIKTI, satıcıya 6 quote item GİRDİ (değer korunur).
    expect(await itemQty(buyer, quote.id)).toBe(24);
    expect(await itemQty(seller, quote.id)).toBe(6);

    // (c) Mal: satıcıdan 3 base çıktı, alıcıya 3 base girdi.
    expect(await itemQty(seller, base.id)).toBe(0);
    expect(await itemQty(buyer, base.id)).toBe(3);

    // (d) Rezervasyon tüketildi, emrin rezerv alanı sıfırlandı.
    expect(await reservationRow(buy.data.id)).toMatchObject({
      quantity: 6,
      consumedQuantity: 6,
    });
    expect(Number((await orderRow(buy.data.id)).reservedAmount)).toBe(0);
    expect(await orderRow(goodAsk.data.id)).toMatchObject({ status: 'FILLED', remainingQty: 0 });

    // (e) ITEM çiftinde P1X'e HİÇ dokunulmaz.
    expect(await pool(buyer)).toEqual({ balance: 10_000, reserved: 0, total: 10_000 });
    expect(await pool(seller)).toEqual({ balance: 10_000, reserved: 0, total: 10_000 });
  });

  it('Math.ceil: kesirli toplam YUKARI yuvarlanır; alıcının ödediği = satıcının aldığı', async () => {
    const seller = await mkUser('s2');
    const buyer = await mkUser('b9');
    const { base, quote, pair } = await mkItemPair('sw2');
    await giveItem(seller, base.id, 3);
    await giveItem(buyer, quote.id, 30);

    await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '1.5',
      quantity: 3,
    });

    // Alıcı 4 adet ister, defterde 3 var → KISMİ dolum (leftover dalı çalışmaz).
    // Rezervasyon: ceil(1.5 × 4) = 6.
    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '1.5',
      quantity: 4,
    });
    expect((await reservationRow(buy.data.id)).quantity).toBe(6);

    await runMatch(buy.data.id, pair.id);

    // Ham toplam 1.5 × 3 = 4.5 → item tamsayı olduğu için ceil ⇒ 5.
    // Hem borç hem alacak AYNI 5'i kullanır: sistemde item yaratılmaz/yok olmaz.
    expect(await itemQty(buyer, quote.id)).toBe(25);
    expect(await itemQty(seller, quote.id)).toBe(5);
    expect((await reservationRow(buy.data.id)).consumedQuantity).toBe(5);

    expect(await itemQty(buyer, base.id)).toBe(3);
    expect(await orderRow(buy.data.id)).toMatchObject({ status: 'PARTIAL', remainingQty: 1 });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('INV-6 — ITEM-quote tam dolumda "para üstü" iadesi item ÜRETMEZ (arz korunur)', () => {
  it('soft-lock rezervasyon: alıcının bakiyesi TAM harcadığı kadar düşer, toplam arz DEĞİŞMEZ', async () => {
    const seller = await mkUser('s3');
    const buyer = await mkUser('b12');
    const { base, quote, pair } = await mkItemPair('sw3');
    await giveItem(seller, base.id, 3);
    await giveItem(buyer, quote.id, 30);

    const BASLANGIC_ARZ = 30; // sistemdeki TÜM quote item (yalnız alıcıda)

    await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '2',
      quantity: 3,
    });

    // Alıcı limit 3 → rezervasyon ceil(3 × 3) = 9 quote item. Rezervasyon SOFT'tur:
    // `userItem.quantity` düşürülmez, yalnız MarketItemReservation satırı açılır
    // (market.deployment.service.ts:196-296); "available" = quantity − aktif rezervasyon.
    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '3',
      quantity: 3,
    });
    expect((await reservationRow(buy.data.id)).quantity).toBe(9);
    expect(await itemQty(buyer, quote.id)).toBe(30); // soft lock — henüz düşmedi

    await runMatch(buy.data.id, pair.id);

    // (a) ⚠️ ASIL ÖLÇÜM — ödeme maker fiyatından 3 × 2 = 6 item.
    //     Alıcının bakiyesi TAM olarak harcadığı kadar düşer: 30 − 6 = 24.
    //     Kilitlenip harcanmayan 3 item için `userItem.quantity`'ye GERİ EKLEME
    //     YAPILMAZ — hiç düşülmemiş miktara hard credit item BASARDI (soft-lock'ta
    //     iade gerekmez; iptal yolu da bu yüzden item'a dokunmaz).
    expect(await itemQty(buyer, quote.id)).toBe(24);
    expect(await itemQty(seller, quote.id)).toBe(6);

    // (b) Sistemdeki TOPLAM quote item arzı DEĞİŞMEDİ: sadece el değiştirdi.
    expect((await itemQty(buyer, quote.id)) + (await itemQty(seller, quote.id))).toBe(
      BASLANGIC_ARZ,
    );

    // (c) Rezervasyon muhasebesi: kullanılmayan 3 birim rezervasyon kaydından
    //     düşüldü → hold (quantity − consumedQuantity) sıfırlandı.
    const rez = await reservationRow(buy.data.id);
    expect(rez).toMatchObject({ quantity: 6, consumedQuantity: 6 });
    expect(rez.quantity - rez.consumedQuantity).toBe(0);
    expect(await orderRow(buy.data.id)).toMatchObject({ status: 'FILLED', remainingQty: 0 });
    expect(Number((await orderRow(buy.data.id)).reservedAmount)).toBe(0);

    // (d) Serbest bırakma GERÇEK: kalan 24 item'ın TAMAMI yeniden harcanabilir
    //     (hayalet kilit kalmadı) — ama 24'ten fazlası harcanamaz (item basılmadı).
    const tekrar = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '3',
      quantity: 8, // ceil(3 × 8) = 24 → tam sınırda geçer
    });
    expect((await reservationRow(tekrar.data.id)).quantity).toBe(24);
    await cancelMarketDeployment({ orderId: tekrar.data.id, userId: buyer });

    await expect(
      createMarketDeployment({
        userId: buyer,
        techNetworkId: pair.id,
        side: 'BUY',
        type: 'LIMIT',
        price: '3',
        quantity: 9, // ceil(3 × 9) = 27 > 24 → reddedilmeli
      }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_QUOTE_ITEMS' });

    // (e) İptal item'a dokunmaz (soft-lock) — arz hâlâ sabit.
    expect(await itemQty(buyer, quote.id)).toBe(24);
    expect((await itemQty(buyer, quote.id)) + (await itemQty(seller, quote.id))).toBe(
      BASLANGIC_ARZ,
    );
  });

  it('MARKET · kısmi dolum: worker finalize de item BASMAZ (aynı kural, ikinci yol)', async () => {
    const s1 = await mkUser('s4');
    const s2 = await mkUser('s5');
    const buyer = await mkUser('b13');
    const { base, quote, pair } = await mkItemPair('sw4');
    await giveItem(s1, base.id, 2);
    await giveItem(s2, base.id, 1);
    await giveItem(buyer, quote.id, 30);

    const BASLANGIC_ARZ = 30;

    await createMarketDeployment({
      userId: s1,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '2',
      quantity: 2,
    });
    const kaybolanAsk = await createMarketDeployment({
      userId: s2,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '2',
      quantity: 1,
    });

    // MARKET BUY 3 adet: quote = 3 × 2 = 6 quote item rezerve edilir (SOFT).
    const buy = await marketBuy({ userId: buyer, techNetworkId: pair.id, quantity: 3 });
    expect(Number((await orderRow(buy.data.id)).reservedAmount)).toBe(6);
    expect((await reservationRow(buy.data.id)).quantity).toBe(6);
    expect(await itemQty(buyer, quote.id)).toBe(30);

    // Yarış: worker koşmadan önce 1 adetlik ask çekilir → yalnız 2 adet dolabilir.
    await cancelMarketDeployment({ orderId: kaybolanAsk.data.id, userId: s2 });

    await runWorkerJob(buy.data.id, pair.id);

    // Dolum 2 × 2 = 4 item; kullanılmayan 2 birim rezervasyon finalize'da serbest
    // bırakılır — ama `userItem.quantity`'ye GERİ EKLENMEZ (soft lock).
    expect(await fills(buy.data.id)).toEqual([{ price: 2, quantity: 2 }]);
    expect(await itemQty(buyer, quote.id)).toBe(26); // 30 − 4, ne bir eksik ne bir fazla
    expect(await itemQty(s1, quote.id)).toBe(4);
    expect(await itemQty(buyer, base.id)).toBe(2);

    // ⚠️ ASIL ÖLÇÜM — toplam arz DEĞİŞMEDİ.
    expect((await itemQty(buyer, quote.id)) + (await itemQty(s1, quote.id))).toBe(BASLANGIC_ARZ);

    // Rezervasyon serbest: hold = quantity − consumedQuantity = 0.
    const rez = await reservationRow(buy.data.id);
    expect(rez).toMatchObject({ quantity: 4, consumedQuantity: 4 });
    expect(rez.quantity - rez.consumedQuantity).toBe(0);

    const row = await orderRow(buy.data.id);
    expect(row).toMatchObject({ status: 'FILLED', filledQuantity: 2, remainingQty: 1 });
    expect(Number(row.reservedAmount)).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// INV-7 / INV-8 — KAYMA SINIRI (maxPrice/minPrice) İLE REZERVASYON VE TAHMİN
//
// Bu iki blok daha önce "bugünkü (yanlış) davranışı" pinliyordu: rezervasyon
// sınırı yok sayıp defterin tamamını kilitliyor, tahmin de sınır dışı emirleri
// sayıyordu. Davranış DÜZELTİLDİ; artık burada ölçülenler GERÇEK invariant'tır:
//   • kilitlenen para sınır içinde harcanabilecek azami tutarı aşamaz,
//   • oyuncuya gösterilen tahmin, gerçekleşecek dolumun aynısıdır.
// ─────────────────────────────────────────────────────────────────────────────
describe('INV-7 — MARKET BUY rezervasyonu maxPrice sınırını UYGULAR', () => {
  it('sınır dışı ask kilitlenmez: 408 yerine yalnız sınır içi 8 P1X rezerve edilir', async () => {
    const cheap = await mkUser('c2');
    const rich = await mkUser('x2');
    const buyer = await mkUser('b10');
    const { base, pair } = await mkP1xPair('r8');
    await giveItem(cheap, base.id, 2);
    await giveItem(rich, base.id, 4);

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
      price: '100',
      quantity: 4,
    });

    const buy = await marketBuy({
      userId: buyer,
      techNetworkId: pair.id,
      quantity: 6,
      maxPrice: '10',
    });

    // Emir maxPrice=10 taşır; eşleştirme bunu uygular (matching.engine.ts:57-58)
    // ve rezervasyon ARTIK AYNI sınırı kullanır: sınır içi defter yalnız 2 adet
    // @ 4 ⇒ 8 P1X kilitlenir (eskiden 100'lük ask de sayılıp 408 kilitleniyordu).
    expect(Number((await orderRow(buy.data.id)).maxPrice)).toBe(10);
    expect(Number((await orderRow(buy.data.id)).reservedAmount)).toBe(8);

    // ⚠️ ASIL ÖLÇÜM — kilit, sınır içinde harcanabilecek AZAMİ tutarı (6 × 10 = 60)
    // AŞAMAZ. Oyuncunun kalan 9_992'si emir beklerken kullanılabilir durumda.
    const MAKS_MEŞRU_HARCAMA = 6 * 10;
    expect(await pool(buyer)).toEqual({ balance: 9_992, reserved: 8, total: 10_000 });
    expect(8).toBeLessThanOrEqual(MAKS_MEŞRU_HARCAMA);

    // Sınır içinde tamamen ödeyebilecek oyuncu emri AÇABİLİR: bakiyesi 100 olan
    // (60'ı karşılıyor ama 408'i karşılamıyor) alıcı artık reddedilmez.
    const poorBuyer = await mkUser('p1');
    await prisma.memoryCorePoolBalance.updateMany({
      where: { memoryCore: { userId: poorBuyer }, pool: 'MAIN' },
      data: { p1xBalance: 100 },
    });
    const poorBuy = await marketBuy({
      userId: poorBuyer,
      techNetworkId: pair.id,
      quantity: 6,
      maxPrice: '10',
    });
    expect(Number((await orderRow(poorBuy.data.id)).reservedAmount)).toBe(8);
    expect(await pool(poorBuyer)).toEqual({ balance: 92, reserved: 8, total: 100 });
  });

  it('sınır YOKSA davranış değişmez: defterin tamamı kilitlenir (geri uyumluluk)', async () => {
    const cheap = await mkUser('c4');
    const rich = await mkUser('x4');
    const buyer = await mkUser('b14');
    const { base, pair } = await mkP1xPair('r10');
    await giveItem(cheap, base.id, 2);
    await giveItem(rich, base.id, 4);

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
      price: '100',
      quantity: 4,
    });

    // maxPrice geçilmedi → sınır yok → 2×4 + 4×100 = 408 (eski davranış birebir).
    const buy = await marketBuy({ userId: buyer, techNetworkId: pair.id, quantity: 6 });
    expect((await orderRow(buy.data.id)).maxPrice).toBeNull();
    expect(Number((await orderRow(buy.data.id)).reservedAmount)).toBe(408);
    expect(await pool(buyer)).toEqual({ balance: 9_592, reserved: 408, total: 10_000 });
  });
});

describe('INV-8 — getMarketQuote kayma sınırını YANSITIR (tahmin = gerçekleşecek dolum)', () => {
  it('sınırlı tahmin gerçekleşenle BİREBİR aynıdır; sınırsız tahmin eski gibi tüm defteri tarar', async () => {
    const cheap = await mkUser('c3');
    const rich = await mkUser('x3');
    const buyer = await mkUser('b11');
    const { base, pair } = await mkP1xPair('r9');
    await giveItem(cheap, base.id, 2);
    await giveItem(rich, base.id, 4);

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
      price: '100',
      quantity: 4,
    });

    // (a) Sınırsız tahmin (eski çağrı biçimi) — defterin tamamını sayar.
    const sinirsiz = await getMarketQuote(pair.id, 'BUY', 6);
    expect(Number(sinirsiz.estimatedTotal)).toBe(408);
    expect(Number(sinirsiz.estimatedPrice)).toBe(68);
    expect(sinirsiz.availableQuantity).toBe(6);
    expect(sinirsiz.fills.map(f => ({ price: Number(f.price), quantity: f.quantity }))).toEqual([
      { price: 4, quantity: 2 },
      { price: 100, quantity: 4 },
    ]);

    // (b) ⚠️ ASIL ÖLÇÜM — oyuncunun tavanı (10) verildiğinde tahmin sınır dışı
    //     ask'i SAYMAZ: 2 adet / 8 P1X.
    const quote = await getMarketQuote(pair.id, 'BUY', 6, '10');
    expect(Number(quote.estimatedTotal)).toBe(8);
    expect(Number(quote.estimatedPrice)).toBe(4);
    expect(quote.availableQuantity).toBe(2);
    expect(quote.fills.map(f => ({ price: Number(f.price), quantity: f.quantity }))).toEqual([
      { price: 4, quantity: 2 },
    ]);

    // (c) GERÇEKLEŞEN dolum, sınırlı tahminin AYNISI: 2 adet, 8 P1X.
    const buy = await marketBuy({
      userId: buyer,
      techNetworkId: pair.id,
      quantity: 6,
      maxPrice: '10',
    });
    await runWorkerJob(buy.data.id, pair.id);

    const row = await orderRow(buy.data.id);
    expect(await fills(buy.data.id)).toEqual([{ price: 4, quantity: 2 }]);
    expect(await pool(buyer)).toEqual({ balance: 9_992, reserved: 0, total: 9_992 });
    expect(quote.availableQuantity).toBe(row.filledQuantity);
    expect(Number(quote.estimatedTotal)).toBe(10_000 - (await pool(buyer)).total);

    // (d) SELL tarafında sınır TABANDIR: minPrice altı bid'ler tahmine girmez.
    const highBidder = await mkUser('hb1');
    const lowBidder = await mkUser('lb1');
    await createMarketDeployment({
      userId: highBidder,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '20',
      quantity: 2,
    });
    await createMarketDeployment({
      userId: lowBidder,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '1',
      quantity: 5,
    });
    const sellQuote = await getMarketQuote(pair.id, 'SELL', 7, '10');
    expect(sellQuote.availableQuantity).toBe(2);
    expect(Number(sellQuote.estimatedTotal)).toBe(40);
    const sellSinirsiz = await getMarketQuote(pair.id, 'SELL', 7);
    expect(sellSinirsiz.availableQuantity).toBe(7);
    expect(Number(sellSinirsiz.estimatedTotal)).toBe(45);
  });

  /**
   * Servis doğru olsa bile, HTTP ucu sınırı YANLIŞ alana bağlarsa oyuncu yine
   * yanlış tahmin görür (BUY'a taban, SELL'e tavan uygulamak defteri ters
   * süzer). Bu yüzden `getMarketQuoteHandler`'ın side→alan eşlemesi ayrıca
   * ölçülür: BUY yalnız `maxPrice`'ı, SELL yalnız `minPrice`'ı dinler.
   */
  it('HTTP ucu sınırı doğru alandan okur: BUY→maxPrice, SELL→minPrice (ters alan YOK SAYILIR)', async () => {
    const cheap = await mkUser('c5');
    const rich = await mkUser('x5');
    const highBidder = await mkUser('hb2');
    const lowBidder = await mkUser('lb2');
    const { base, pair } = await mkP1xPair('r11');
    await giveItem(cheap, base.id, 2);
    await giveItem(rich, base.id, 4);

    // Asks: 2 @ 4 (sınır içi) + 4 @ 100 (sınır dışı)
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
      price: '100',
      quantity: 4,
    });
    // Bids: 2 @ 20 (sınır içi) + 5 @ 1 (sınır dışı)
    await createMarketDeployment({
      userId: highBidder,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '20',
      quantity: 2,
    });
    await createMarketDeployment({
      userId: lowBidder,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '1',
      quantity: 5,
    });

    /** Route'un çağırdığı handler'ı gerçek imzasıyla koşturur. */
    async function callHandler(query: Record<string, string>) {
      const req = { user: { uid: cheap }, query } as unknown as AuthRequest;
      let payload: { data: MarketQuoteResult } | undefined;
      const res = {
        status() {
          return this;
        },
        json(body: { data: MarketQuoteResult }) {
          payload = body;
          return this;
        },
      } as unknown as Response;
      const next = jest.fn();
      await getMarketQuoteHandler(req, res, next as unknown as NextFunction);
      expect(next).not.toHaveBeenCalled();
      return payload!.data;
    }

    const base3 = { techNetworkId: pair.id, quantity: '6' };

    // (a) BUY + maxPrice → tavan UYGULANIR: yalnız 2 @ 4.
    const buyCapped = await callHandler({ ...base3, side: 'BUY', maxPrice: '10' });
    expect(buyCapped.availableQuantity).toBe(2);
    expect(Number(buyCapped.estimatedTotal)).toBe(8);

    // (b) ⚠️ BUY + minPrice → BUY tabanı DİNLEMEZ: sınırsız tahmin (408).
    //     Eşleme ters bağlanırsa bu 400'e düşer ve test kırılır.
    const buyWrongField = await callHandler({ ...base3, side: 'BUY', minPrice: '10' });
    expect(buyWrongField.availableQuantity).toBe(6);
    expect(Number(buyWrongField.estimatedTotal)).toBe(408);

    // (c) SELL + minPrice → taban UYGULANIR: yalnız 2 @ 20.
    const sellFloored = await callHandler({
      techNetworkId: pair.id,
      quantity: '7',
      side: 'SELL',
      minPrice: '10',
    });
    expect(sellFloored.availableQuantity).toBe(2);
    expect(Number(sellFloored.estimatedTotal)).toBe(40);

    // (d) ⚠️ SELL + maxPrice → SELL tavanı DİNLEMEZ: sınırsız tahmin (45).
    const sellWrongField = await callHandler({
      techNetworkId: pair.id,
      quantity: '7',
      side: 'SELL',
      maxPrice: '10',
    });
    expect(sellWrongField.availableQuantity).toBe(7);
    expect(Number(sellWrongField.estimatedTotal)).toBe(45);

    // (e) Sınır hiç verilmezse eski (sınırsız) davranış birebir korunur.
    const buyNoCap = await callHandler({ ...base3, side: 'BUY' });
    expect(buyNoCap.availableQuantity).toBe(6);
    expect(Number(buyNoCap.estimatedTotal)).toBe(408);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
/**
 * INV-9 · DOLUM, SAHİP OLUNMAYAN STOĞU BASAMAZ (2026-08-17)
 *
 * Bu nöbetçi bir yarış testinin ARDINDAN doğdu. `createMarketDeployment`ın
 * rezervasyon kapısı kilitsizdi: aynı 1 birimlik stok için iki eşzamanlı ilan
 * 25 turun 24'ünde İKİSİ DE açılıyordu (ölçüldü). Kök neden kapandı
 * (`market.deployment.service.ts`, UserItem satır kilidi).
 *
 * Ama zararın BÜYÜDÜĞÜ yer burasıydı: dolum stoğu
 * `update({ where: { id } , decrement })` ile düşüyordu — `decrement` atomiktir
 * ama NEGATİFE DÜŞMEYİ ENGELLEMEZ. İki ilan dolunca satıcının `quantity`si
 * -1'e iner ve alıcıya `upsert + increment` ile **sahip olunmayan bir item
 * BASILIR**. Yani hata "iki ilan" değil, tek birimden İKİ TESLİMAT'tı.
 *
 * Test ihlali KASTEN kurar (rezervasyon var, stok yok) — çünkü doğru kodda bu
 * durum oluşamaz ve nöbetçi ancak böyle sınanabilir. Beklenen: alıcıya HİÇBİR
 * ŞEY geçmez, satıcı negatife inmez, dolum kaydı oluşmaz.
 *
 * ⚠ 2026-10-23 (Blok 425a · DERSLER KARAR 130 c): ihlal pazar dışında GERÇEKTEN
 * oluşabiliyormuş (ölçüm 424: ilandaki satır Reforge'a ya da hediyeye gidiyor).
 * Bayat emir MAKER iken eski beklenti («eşleşme patlar, ilan OPEN kalır, worker
 * yeniden dener») bir pazar kilidiydi: her alım düşüyor, arkadaki geçerli
 * ilanlar satılamıyordu. Artık bayat maker sistemle iptal edilir, taker düşmez.
 * Değişmez (basma yok · negatif yok · dolum yok) AYNEN korunur. Patlama
 * nöbeti TAKER tarafında yaşar (aşağıdaki ikinci test).
 */
describe('INV-9 — dolum sahip olunmayan stoğu BASMAZ', () => {
  it('bayat MAKER: item BASILMAZ, negatif yok, dolum yok; bayat ilan iptal, alıcı emri açık bekler', async () => {
    const maker = await mkUser('i9m');
    const buyer = await mkUser('i9b');
    const { base, pair } = await mkP1xPair('i9');
    await giveItem(maker, base.id, 1);

    const ask = await createMarketDeployment({
      userId: maker,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '5',
      quantity: 1,
    });

    // İHLALİ KUR: rezervasyon yerinde kalır, stok elden çıkar. Kilitsiz kapının
    // ürettiği "ikinci ilan" durumunun dolum anındaki birebir karşılığı.
    await prisma.userItem.updateMany({
      where: { userId: maker, itemId: base.id, level: 0 },
      data: { quantity: 0 },
    });

    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '5',
      quantity: 1,
    });

    await runMatch(buy.data.id, pair.id);

    // Alıcıya HİÇBİR ŞEY geçmedi.
    expect(await itemQty(buyer, base.id)).toBe(0);
    // Satıcı negatife inmedi.
    expect(await itemQty(maker, base.id)).toBe(0);
    // Dolum kaydı oluşmadı.
    expect(await fills(buy.data.id)).toEqual([]);
    // KARAR 130 (c): bayat ilan sistemle iptal; alıcının emri defterde bekler.
    expect((await orderRow(ask.data.id)).status).toBe('CANCELLED');
    expect((await orderRow(buy.data.id)).status).toBe('OPEN');
  });

  it('bayat TAKER: kendi stoğu yoksa eşleşme patlar; item BASILMAZ, maker emri dokunulmaz', async () => {
    const maker = await mkUser('i9tm');
    const seller = await mkUser('i9ts');
    const { base, pair } = await mkP1xPair('i9t');
    await giveItem(seller, base.id, 1);

    const bid = await createMarketDeployment({
      userId: maker,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '5',
      quantity: 1,
    });
    const ask = await createMarketDeployment({
      userId: seller,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '5',
      quantity: 1,
    });
    await prisma.userItem.updateMany({
      where: { userId: seller, itemId: base.id, level: 0 },
      data: { quantity: 0 },
    });

    await expect(runMatch(ask.data.id, pair.id)).rejects.toThrow('STOCK_INVARIANT_VIOLATED');

    expect(await itemQty(maker, base.id)).toBe(0);
    expect(await itemQty(seller, base.id)).toBe(0);
    expect(await fills(bid.data.id)).toEqual([]);
    // Masum maker iptal edilmez: bayat olan taker'dır.
    expect((await orderRow(bid.data.id)).status).toBe('OPEN');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
/**
 * INV-10 · "EMİRLERİM" SATIRI OYUNCUNUN DİLİNDE KONUŞUR (2026-08-17)
 *
 * `listUserOrders` yalnız `techNetworkId` döndürüyordu; oyuncuya açık
 * emirlerini gösterecek yüzey o satırda bir uuid basmak zorunda kalırdı.
 * Motorun §3.3 kuralı (ÜRÜN ≠ ÇÖZÜM) sistemin iç kimliğini oyuncuya
 * dayatmayı yasaklar — satır item ADINI taşır.
 *
 * MUTASYON: zenginleştirme kaldırıldı → bu test kırıldı (baseItemName
 * undefined), diğerleri ayakta.
 */
describe('INV-10 — emir listesi item kimliği taşır', () => {
  it('listUserOrders satırı baseItemName/Code döndürür (uuid değil)', async () => {
    const maker = await mkUser('i10m');
    const { base, pair } = await mkP1xPair('i10');
    await giveItem(maker, base.id, 2);

    await createMarketDeployment({
      userId: maker,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '7',
      quantity: 1,
    });

    const { listUserOrders } = await import(
      '../../src/features/marketplace/deployment/market.deployment.service'
    );
    const liste = await listUserOrders({ query: {} } as never, maker);
    expect(liste.data.length).toBe(1);
    expect(liste.data[0].baseItemName).toBe(base.name);
    expect(liste.data[0].baseItemCode).toBe(base.itemCode);
  }, 30000);
});

// ─────────────────────────────────────────────────────────────────────────────
/**
 * INV-9 — KESİRLİ TOPLAM P1X BASIYOR (2026-08-21, envanter [463] Decimal drift)
 *
 * Bu dosya ITEM-quote yolunda dersi ZATEN öğrenmişti (INV-5, "Math.ceil"
 * testi): *"item tamsayı olduğu için ceil ⇒ 5. Hem borç hem alacak AYNI 5'i
 * kullanır: sistemde item yaratılmaz/yok olmaz."*
 *
 * 🔴 P1X İKİZİ O DERSİ HİÇ ALMADI — ve P1X de tamsayı bir para birimi:
 *     MemoryCore.p1xBalance            numeric(36, 0)
 *     MemoryCorePoolBalance.p1xBalance numeric(36, 0)  ← paranın yaşadığı yer
 *     MemoryCorePoolBalance.p1xReserved numeric(36, 0)
 *   ama fiyat 6 ondalık taşıyor (MarketDeployment.price numeric(36,6)) ve
 *   rezerv alanı 2 (reservedAmount numeric(36,2)). Beş ayrı ölçek, tek akış.
 *
 * Postgres ölçüldü (yerel, `SELECT (100-0.5)::numeric(36,0)`): yarımı SIFIRDAN
 * UZAĞA yuvarlıyor ve HATA VERMİYOR —
 *     bakiye − 0.5 → 99.5  → 100  (hiç düşmedi)
 *     rezerv + 0.5 →  0.5  →   1  (fazla kilitlendi)
 *     bakiye + 0.5 → 100.5 → 101  (+1 YARATILDI)
 *
 * Yani: kesirli toplamlı bir emir aç → iptal et → bakiye ARTAR. Tekrarlanabilir
 * ve sınırsız. Ve aynı huniden geçen üç canlı yüzey var (marketplace · store
 * teklifleri · Pro kaldıraç), çünkü hepsi `reserveFunds/releaseFunds` çağırıyor.
 */
describe('INV-9 — P1X tamsayı: kesirli fiyat REDDEDİLİR, para basılmaz', () => {
  it('🔴 kesirli birim fiyat REDDEDİLİR — emir doğmaz, bakiye hiç kıpırdamaz', async () => {
    const buyer = await mkUser('b90');
    const { pair } = await mkP1xPair('fr1');

    const once = await pool(buyer);
    expect(once).toEqual({ balance: START_BALANCE, reserved: 0, total: START_BALANCE });

    await expect(
      createMarketDeployment({
        userId: buyer,
        techNetworkId: pair.id,
        side: 'BUY',
        type: 'LIMIT',
        price: '0.5',
        quantity: 1,
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'P1X_PRICE_NOT_INTEGER' });

    // Para HİÇ hareket etmedi ve emir DOĞMADI (tx geri sarıldı).
    expect(await pool(buyer)).toEqual({ balance: START_BALANCE, reserved: 0, total: START_BALANCE });
    expect(await prisma.marketDeployment.count({ where: { userId: buyer } })).toBe(0);
  }, 30000);

  it('🔴 KISMİ DOLUM SIZINTISI: toplam tamsayı olsa bile BİRİM kesirliyse reddedilir', async () => {
    // 0.5 × 2 = 1 → toplam tamsayı. Ama tek adetlik bir dolum 0,5 harcardı.
    // Kapı TOPLAMA bakarsa bu emir geçer ve sızıntı kısmi dolumda açılır.
    const buyer = await mkUser('b91');
    const { pair } = await mkP1xPair('fr2');

    await expect(
      createMarketDeployment({
        userId: buyer,
        techNetworkId: pair.id,
        side: 'BUY',
        type: 'LIMIT',
        price: '0.5',
        quantity: 2,
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'P1X_PRICE_NOT_INTEGER' });
    expect(await pool(buyer)).toEqual({ balance: START_BALANCE, reserved: 0, total: START_BALANCE });
  }, 30000);

  it('🔴 İKİNCİ EMNİYET KEMERİ: MemoryCore kesirli tutarı doğrudan da reddeder', async () => {
    // Fiyat kapısı bir gün gevşerse ya da BAŞKA bir yüzey (store teklifi,
    // Pro kaldıraç) kesirli tutar gönderirse kolonun sahibi durdurur.
    const buyer = await mkUser('b93');
    const { reserveFunds } = await import('../../src/features/memoryCore/memoryCore.service');

    await expect(
      prisma.$transaction(tx =>
        reserveFunds(
          tx,
          { userId: buyer, amount: new Prisma.Decimal('0.5'), pool: 'TERMINAL' },
          // `meta` artık ZORUNLU (K-16): deftersiz para hareketi derlenmiyor.
          { type: 'RESERVE', referenceType: 'TEST_FRACTIONAL_GUARD' },
        ),
      ),
    ).rejects.toMatchObject({ statusCode: 400, code: 'P1X_AMOUNT_NOT_INTEGER' });

    expect(await pool(buyer)).toEqual({ balance: START_BALANCE, reserved: 0, total: START_BALANCE });
  }, 30000);

  it('🔴 ESKİ VERİ ÇIKMAZ ÜRETMEZ: kapı öncesi kesirli rezerv İPTAL EDİLEBİLİR', async () => {
    // Kapı YENİ kesirli emri engelliyor. Ama kapıdan ÖNCE açılmış bir emrin
    // `reservedAmount`'u kesirli olabilir. Uzlaşma bacağı da REDDETSEYDİ
    // oyuncu emrini iptal edemez ve parası KALICI kilitli kalırdı.
    // Burada o kaydı elle üretiyoruz (kapıyı atlayarak) ve iptalin ÇALIŞTIĞINI
    // ölçüyoruz — kusuru kapatırken çıkmaz üretmediğimizin kanıtı.
    const buyer = await mkUser('b94');
    const { pair } = await mkP1xPair('fr4');

    const legacy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '5',
      quantity: 1,
    });
    // Kapı öncesi dünyayı taklit et: rezerv alanını kesirli yap.
    await prisma.marketDeployment.update({
      where: { id: legacy.data.id },
      data: { reservedAmount: new Prisma.Decimal('4.5') },
    });

    // İPTAL ÇALIŞMALI — fırlatmamalı.
    await expect(
      cancelMarketDeployment({ orderId: legacy.data.id, userId: buyer }),
    ).resolves.toBeUndefined();

    // Ve para oyuncuya DÖNMÜŞ olmalı (kilitte kalmamalı).
    const sonra = await pool(buyer);
    expect(sonra.reserved).toBe(0);
    expect(sonra.balance).toBeGreaterThan(START_BALANCE - 5);
  }, 30000);

  it('TAMSAYI TOPLAM regresyonsuz: 2 × 3 = 6 rezerve edilir ve tam iade edilir', async () => {
    const buyer = await mkUser('b92');
    const { pair } = await mkP1xPair('fr3');

    const buy = await createMarketDeployment({
      userId: buyer,
      techNetworkId: pair.id,
      side: 'BUY',
      type: 'LIMIT',
      price: '2',
      quantity: 3,
    });
    expect(await pool(buyer)).toEqual({
      balance: START_BALANCE - 6,
      reserved: 6,
      total: START_BALANCE,
    });

    await cancelMarketDeployment({ orderId: buy.data.id, userId: buyer });
    expect(await pool(buyer)).toEqual({ balance: START_BALANCE, reserved: 0, total: START_BALANCE });
  }, 30000);
});
