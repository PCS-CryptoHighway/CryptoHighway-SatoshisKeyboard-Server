/**
 * COINS RAYI — E8 depolama, emir/rezervasyon/eşleşme/dolum (M1-E D6 · KARAR 25 · G4/G5).
 * Vektörler `tests/market/vektorler/coin-e8.json` (T3); T4 korunum · T5 DB kilidi ·
 * T6 gidiş-dönüş (metin ↔ E8 ↔ metin) · kısmi dolum · defter/tahmin/mum · worker
 * finalize · arz işi coin'i atlar (T9). Genel ağın davranışı bu dosyada ÖLÇÜLMEZ
 * (T7 = mevcut marketplace süitleri değişmeden yeşil).
 *
 * Fiyatlar P1X/coin (100 P1X = 1 $): SOL $119,63 = 11.963 P1X. Dolum tutarı
 * tamsayı P1X'e YUKARI: 0,5 SOL → 5.981,5 → 5.982 P1X = $59,82 (vektör).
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
jest.mock('../../src/features/leaderboard/leaderboard.queue', () => ({
  LEADERBOARD_QUEUE_NAME: 'leaderboard_entry',
  leaderboardQueue: { add: jest.fn().mockResolvedValue(undefined), addBulk: jest.fn() },
}));
jest.mock('../../src/features/quest/quest.service', () => ({ tickQuest: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../src/features/season/season.service', () => ({ tickSeasonXp: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../src/features/events/events.service', () => ({ tickEventScore: jest.fn().mockResolvedValue(undefined) }));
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

import { readFileSync } from 'fs';
import { join } from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  cancelMarketDeployment,
  createMarketDeployment,
  getMarketQuote,
  getMarketSnapshot,
  listUserOrders,
  marketBuy,
} from '../../src/features/marketplace/deployment/market.deployment.service';
import { matchOrder } from '../../src/features/marketplace/engine/matching.engine';
import { MarketDeploymentWorker } from '../../src/workers/market.deployment.worker';
import { getOHLCData, listMarketTrades } from '../../src/features/marketplace/trade/market.trade.service';
import { listTradePairs } from '../../src/features/marketplace/pair/trade.pair.service';
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';
import { addUserItemByCode, transferUserItem } from '../../src/features/user/item/user.item.service';
import { addItemToUser, addItemToUserWithQuantity } from '../../src/features/item/item.service';
import { updateItemSupply } from '../../src/jobs/update-item-supply.job';
import { COIN_ITEM_CODE, COIN_PAIR_ID, seedCoinEsyalari } from '../../src/seed/coin-esyalari.seed';
import { coinTabaninaCevir, tabandanCoinMetni } from '../../src/features/market/coin-birimi';
import { coinKilidiIhlali } from '../../src/utils/problems';

type Vektor = {
  fiyat: Record<string, string>;
  dolumTutari: Array<{ metin: string; coin: string; kesin: string; kurus: string }>;
  kismiDolum: { emir: string; dolumlar: string[]; adimlar: Array<{ filledE8: string; remainingE8: string }> };
};
const V: Vektor = JSON.parse(readFileSync(join(__dirname, '../market/vektorler/coin-e8.json'), 'utf-8'));
/** $ → P1X/coin (100 P1X = 1 $), ≤ 6 ondalık. */
const p1x = (usd: string) => (Number(usd) * 100).toFixed(2).replace(/\.?0+$/, '');
const SOL_P1X = p1x(V.fiyat.SOL); // "11963"

const mockedNotify = sendNotificationEvent as jest.Mock;
let seq = 0;
const uid = (tag: string) => `coin${String(++seq).padStart(3, '0')}${tag}`.slice(0, 40);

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
async function mkCore(userId: string, balance = 1_000_000) {
  const core = await prisma.memoryCore.create({ data: { userId, p1xBalance: balance } });
  await prisma.memoryCorePoolBalance.create({ data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: balance, p1xReserved: 0 } });
}
async function pool(userId: string) {
  const core = await prisma.memoryCore.findUniqueOrThrow({ where: { userId }, include: { poolBalances: true } });
  const main = core.poolBalances.find(p => p.pool === 'MAIN')!;
  return { balance: Number(main.p1xBalance), reserved: Number(main.p1xReserved) };
}
/** Coin satırı: quantity 0 + quantityE8 (DB kilidi). Yalnız test fikstürü; ürün yolu eşleşmedir. */
const giveCoin = (userId: string, itemId: string, metin: string) =>
  prisma.userItem.create({ data: { userId, itemId, level: 0, quantity: 0, quantityE8: coinTabaninaCevir(metin) } });
const coinRow = (userId: string, itemId: string) => prisma.userItem.findFirst({ where: { userId, itemId, level: 0 } });
const coinQty = async (userId: string, itemId: string) => (await coinRow(userId, itemId))?.quantityE8 ?? 0n;
const orderRow = (id: string) => prisma.marketDeployment.findUniqueOrThrow({ where: { id } });
async function runMatch(orderId: string, techNetworkId: string) {
  return prisma.$transaction(async tx => {
    const order = await tx.marketDeployment.findUniqueOrThrow({ where: { id: orderId } });
    const net = await tx.techNetwork.findUniqueOrThrow({ where: { id: techNetworkId } });
    return matchOrder(tx, order, net, 50);
  });
}
async function runWorkerJob(orderId: string, techNetworkId: string) {
  mockWorkerProcessors.length = 0;
  const worker = new MarketDeploymentWorker();
  await mockWorkerProcessors[0]({ id: 'test-job', data: { orderId, techNetworkId } });
  await worker.close();
}

let sol: { id: string };
let solPair: { id: string };

beforeAll(async () => {
  await resetDatabase();
  await seedCoinEsyalari(prisma);
  sol = await prisma.item.findUniqueOrThrow({ where: { itemCode: COIN_ITEM_CODE('SOL') } });
  solPair = await prisma.techNetwork.findUniqueOrThrow({ where: { id: COIN_PAIR_ID('SOL') } });
}, 120000);

beforeEach(async () => {
  jest.clearAllMocks();
  // Her test kendi defteriyle başlar: önceki testin açık emirleri sonrakiyle eşleşmesin.
  await prisma.marketExchange.deleteMany();
  await prisma.marketItemReservation.deleteMany();
  await prisma.marketDeployment.deleteMany();
});
afterAll(async () => prisma.$disconnect());

// ─────────────────────────────────────────────────────────────────────────────
describe('T6 · gidiş-dönüş — coin emri metin girer, E8 durur, metin çıkar', () => {
  it('LIMIT SELL "0.5": DB quantityE8=50000000, int4 üçlüsü 0; görünüm "0.5"; rezervasyon E8', async () => {
    const u = await mkUser('s');
    await mkCore(u);
    await giveCoin(u, sol.id, '2');

    const { data } = await createMarketDeployment({
      userId: u, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: SOL_P1X, quantity: '0.5',
    });
    expect(data).toMatchObject({ status: 'OPEN', quantity: '0.5', filledQuantity: '0', remainingQty: '0.5' });
    expect(typeof data.quantity).toBe('string');

    const row = await orderRow(data.id);
    expect(row).toMatchObject({ quantity: 0, filledQuantity: 0, remainingQty: 0, quantityE8: 50_000_000n, filledQuantityE8: 0n, remainingQtyE8: 50_000_000n });

    const rez = await prisma.marketItemReservation.findFirstOrThrow({ where: { marketOrderId: data.id } });
    expect(rez).toMatchObject({ quantity: 0, consumedQuantity: 0, quantityE8: 50_000_000n, consumedQuantityE8: 0n, status: 'ACTIVE' });
    // SOFT lock: elde tutulan E8 değişmez
    expect(await coinQty(u, sol.id)).toBe(200_000_000n);

    // liste görünümü de metin
    const liste = await listUserOrders({ query: {} } as never, u);
    expect(liste.data[0]).toMatchObject({ quantity: '0.5', baseItemCode: 'COIN_SOL' });
    // bildirim metni
    expect(mockedNotify).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ quantity: '0.5' }) }));
  });

  it('rezerve edilmiş E8 üstüne ikinci SELL 409; sayı yazılmış coin adedi 400; 9 hane 400; asgari altı 400', async () => {
    const u = await mkUser('s2');
    await mkCore(u);
    await giveCoin(u, sol.id, '1');
    await createMarketDeployment({ userId: u, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: SOL_P1X, quantity: '0.75' });
    await expect(
      createMarketDeployment({ userId: u, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: SOL_P1X, quantity: '0.5' }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_AVAILABLE_ITEMS', statusCode: 409 });
    await expect(
      createMarketDeployment({ userId: u, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: SOL_P1X, quantity: 1 }),
    ).rejects.toMatchObject({ code: 'COIN_AMOUNT_INVALID', statusCode: 400 });
    await expect(
      createMarketDeployment({ userId: u, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: SOL_P1X, quantity: '0.123456789' }),
    ).rejects.toBeTruthy(); // zod deseni (≤ 8 ondalık) — 400 doğrulama
    await prisma.techNetwork.update({ where: { id: solPair.id }, data: { minQuantityE8: 100n } });
    await expect(
      createMarketDeployment({ userId: u, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: SOL_P1X, quantity: '0.00000001' }),
    ).rejects.toMatchObject({ code: 'COIN_AMOUNT_BELOW_MINIMUM' });
    await prisma.techNetwork.update({ where: { id: solPair.id }, data: { minQuantityE8: 1n } });
  });

  it('LIMIT BUY rezervi tamsayı P1X, YUKARI: 0,5 SOL @ 11963 → 5982 P1X ($59,82); birim fiyat kesirli P1X olabilir', async () => {
    const u = await mkUser('b');
    await mkCore(u);
    const { data } = await createMarketDeployment({
      userId: u, techNetworkId: solPair.id, side: 'BUY', type: 'LIMIT', price: SOL_P1X, quantity: '0.5',
    });
    expect(await pool(u)).toEqual({ balance: 1_000_000 - 5982, reserved: 5982 });
    expect(Number((await orderRow(data.id)).reservedAmount)).toBe(5982);
    // JUP fiyatı 32,83 P1X: coin ağında P1X_PRICE_NOT_INTEGER YOK
    const jup = await prisma.techNetwork.findUniqueOrThrow({ where: { id: COIN_PAIR_ID('JUP') } });
    const j = await createMarketDeployment({ userId: u, techNetworkId: jup.id, side: 'BUY', type: 'LIMIT', price: '32.83', quantity: '3' });
    expect(Number((await orderRow(j.data.id)).reservedAmount)).toBe(99); // 98,49 → 99
    await cancelMarketDeployment({ orderId: data.id, userId: u });
    await cancelMarketDeployment({ orderId: j.data.id, userId: u });
    expect(await pool(u)).toEqual({ balance: 1_000_000, reserved: 0 });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('T4 · korunum — dolumda satıcı −E8, alıcı +E8, toplam 0; $ borç = alacak', () => {
  it('tam dolum 0,5 SOL: alıcı 5982 öder, satıcı 5982 alır; alıcı coin satırı quantity 0 + E8', async () => {
    const maker = await mkUser('m');
    const taker = await mkUser('t');
    await mkCore(maker);
    await mkCore(taker);
    await giveCoin(maker, sol.id, '1');
    const toplamOnce = (await coinQty(maker, sol.id)) + (await coinQty(taker, sol.id));

    const ask = await createMarketDeployment({ userId: maker, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: SOL_P1X, quantity: '0.5' });
    const bid = await createMarketDeployment({ userId: taker, techNetworkId: solPair.id, side: 'BUY', type: 'LIMIT', price: SOL_P1X, quantity: '0.5' });
    const r = await runMatch(bid.data.id, solPair.id);
    expect(r.totalFilledQuantity).toBe(50_000_000n);

    expect(await coinQty(maker, sol.id)).toBe(50_000_000n);
    expect(await coinQty(taker, sol.id)).toBe(50_000_000n);
    expect((await coinQty(maker, sol.id)) + (await coinQty(taker, sol.id))).toBe(toplamOnce);
    expect(await coinRow(taker, sol.id)).toMatchObject({ quantity: 0, origin: 'EARNED', acquisition: 'PURCHASED_GOLD' });

    const kurus = V.dolumTutari.find(d => d.metin === '0.5' && d.coin === 'SOL')!.kurus; // "59.82"
    const p1xTutar = Math.round(Number(kurus) * 100); // 5982
    expect(await pool(taker)).toEqual({ balance: 1_000_000 - p1xTutar, reserved: 0 });
    expect(await pool(maker)).toEqual({ balance: 1_000_000 + p1xTutar, reserved: 0 });

    const dolum = await prisma.marketExchange.findFirstOrThrow({ where: { buyOrderId: bid.data.id } });
    expect(dolum).toMatchObject({ quantity: 0, quantityE8: 50_000_000n });
    expect(Number(dolum.totalAmount)).toBe(p1xTutar);
    expect(await orderRow(ask.data.id)).toMatchObject({ status: 'FILLED', filledQuantityE8: 50_000_000n, remainingQtyE8: 0n, filledQuantity: 0, remainingQty: 0 });
    const rez = await prisma.marketItemReservation.findFirstOrThrow({ where: { marketOrderId: ask.data.id } });
    expect(rez).toMatchObject({ quantityE8: 50_000_000n, consumedQuantityE8: 50_000_000n, consumedQuantity: 0 });
    // rezervasyon: consumed ≤ quantity
    expect(rez.consumedQuantityE8! <= rez.quantityE8!).toBe(true);
    // dolum geçmişi + mum hacmi METİN
    const tape = await listMarketTrades({ query: {} } as never, solPair.id);
    expect(tape.data[0]).toMatchObject({ quantity: '0.5' });
    const ohlc = await getOHLCData(solPair.id, '1h', 2);
    expect(ohlc.data[0].volume).toBe('0.5');
  });

  it('kısmi dolum 1 SOL emri, 0,3 + 0,25 dolum: her adımda filledE8 + remainingE8 = quantityE8 (vektör)', async () => {
    const buyer = await mkUser('pb');
    await mkCore(buyer);
    const emirE8 = coinTabaninaCevir(V.kismiDolum.emir);
    const bid = await createMarketDeployment({ userId: buyer, techNetworkId: solPair.id, side: 'BUY', type: 'LIMIT', price: SOL_P1X, quantity: V.kismiDolum.emir });

    for (const [i, d] of V.kismiDolum.dolumlar.entries()) {
      const seller = await mkUser(`ps${i}`);
      await mkCore(seller);
      await giveCoin(seller, sol.id, d);
      await createMarketDeployment({ userId: seller, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: SOL_P1X, quantity: d });
      await runMatch(bid.data.id, solPair.id);
      const row = await orderRow(bid.data.id);
      expect(row.filledQuantityE8! + row.remainingQtyE8!).toBe(emirE8);
      expect(row.filledQuantityE8!.toString()).toBe(V.kismiDolum.adimlar[i].filledE8);
      expect(row.remainingQtyE8!.toString()).toBe(V.kismiDolum.adimlar[i].remainingE8);
      expect(row.status).toBe('PARTIAL');
      expect(await coinQty(seller, sol.id)).toBe(0n);
    }
    expect(await coinQty(buyer, sol.id)).toBe(55_000_000n);
    // iptal: kalan rezerv iade
    await cancelMarketDeployment({ orderId: bid.data.id, userId: buyer });
    expect((await pool(buyer)).reserved).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('defter · tahmin · çift listesi — coin ağında adetler METİN', () => {
  it('snapshot bids/asks E8 toplamı metin; quote "0.5" fills metin, tutar tamsayı P1X', async () => {
    const s1 = await mkUser('d1');
    const s2 = await mkUser('d2');
    await mkCore(s1);
    await mkCore(s2);
    await giveCoin(s1, sol.id, '1');
    await giveCoin(s2, sol.id, '1');
    await createMarketDeployment({ userId: s1, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: '12000', quantity: '0.25' });
    await createMarketDeployment({ userId: s2, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: '12000', quantity: '0.5' });

    const snap = await getMarketSnapshot(solPair.id);
    expect(snap.coinSymbol).toBe('SOL');
    const seviye = snap.asks.find(a => a.price === '12000')!;
    expect(seviye).toMatchObject({ quantity: '0.75', orderCount: 2 });
    expect(typeof snap.availableForSale).toBe('string');

    const q = await getMarketQuote(solPair.id, 'BUY', '0.5', null);
    expect(q.quantity).toBe('0.5');
    expect(q.availableQuantity).toBe('0.5');
    expect(q.estimatedTotal).toBe('6000');
    expect(q.fills.every(f => typeof f.quantity === 'string')).toBe(true);
    // genel ağa coin metni → 400 (ikinci birim yok)
    const gold = await prisma.item.create({ data: { itemCode: 'GOLD_Q', name: 'g', imageUrl: '', description: '', status: 'ACTIVE' } });
    const genel = await prisma.techNetwork.create({ data: { baseItemId: gold.id, quoteAsset: 'P1X', minQuantity: 1 } });
    await expect(getMarketQuote(genel.id, 'BUY', '0.5', null)).rejects.toMatchObject({ statusCode: 400 });

    const pairs = await listTradePairs();
    const solView = pairs.data.find(p => p.id === solPair.id)!;
    expect(solView).toMatchObject({ coinSymbol: 'SOL', minQuantityCoin: '0.00000001', quoteAsset: 'P1X' });
    expect(pairs.data.find(p => p.id === genel.id)).toMatchObject({ coinSymbol: null, minQuantityCoin: null });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('worker · MARKET coin emri', () => {
  it('kısmi likidite: 0,5 iste, 0,2 var → 0,2 dolar, FILLED (E8), kalan rezerv iade; bildirim metin', async () => {
    // ⚠ Boş defterde MARKET BUY genel ağda da rezerv 0 → 500 (`amount must be
    // greater than 0`): önceden var olan davranış, bu dilimde değiştirilmedi (DURUM).
    const buyer = await mkUser('w');
    await mkCore(buyer);
    const seller = await mkUser('ws');
    await mkCore(seller);
    await giveCoin(seller, sol.id, '0.2');
    await createMarketDeployment({ userId: seller, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: '12500', quantity: '0.2' });

    const dolu = await marketBuy({ userId: buyer, techNetworkId: solPair.id, quantity: '0.5', maxPrice: '13000' });
    // tahmin: 0,2 × 12500 = 2500 P1X rezerve (defterde o kadar var; tavan 13000 × 0,5 = 6500 aşılmaz)
    expect(Number((await orderRow(dolu.data.id)).reservedAmount)).toBe(2500);
    await runWorkerJob(dolu.data.id, solPair.id);
    expect(await orderRow(dolu.data.id)).toMatchObject({ status: 'FILLED', filledQuantityE8: 20_000_000n, remainingQtyE8: 30_000_000n, filledQuantity: 0, remainingQty: 0 });
    expect(Number((await orderRow(dolu.data.id)).reservedAmount)).toBe(0);
    expect(await coinQty(buyer, sol.id)).toBe(20_000_000n);
    expect(await pool(buyer)).toEqual({ balance: 1_000_000 - 2500, reserved: 0 });
    expect(await pool(seller)).toEqual({ balance: 1_000_000 + 2500, reserved: 0 });
    // Kısmi dolup finalize ile FILLED olan MARKET emrine "filled" bildirimi gitmez —
    // genel ağla aynı (finalize bildirim üretmez); burada yalnız KAYDEDİLİR.
    expect(mockedNotify).not.toHaveBeenCalledWith(
      expect.objectContaining({ templateKey: 'marketplace_order_filled', data: expect.objectContaining({ orderId: dolu.data.id }) }),
    );
    // Satıcının (maker) emri eşleşmede TAM doldu → onun bildirimi metin taşır.
    expect(mockedNotify).toHaveBeenCalledWith(
      expect.objectContaining({ templateKey: 'marketplace_order_filled', data: expect.objectContaining({ quantity: '0.2', filledQuantity: '0.2' }) }),
    );

    // Tam dolum: eşleşme FILLED yapar → bildirim metin taşır.
    const s2 = await mkUser('ws2');
    await mkCore(s2);
    await giveCoin(s2, sol.id, '0.2');
    await createMarketDeployment({ userId: s2, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: '12500', quantity: '0.2' });
    const tam = await marketBuy({ userId: buyer, techNetworkId: solPair.id, quantity: '0.2', maxPrice: '13000' });
    await runWorkerJob(tam.data.id, solPair.id);
    expect(await orderRow(tam.data.id)).toMatchObject({ status: 'FILLED', filledQuantityE8: 20_000_000n, remainingQtyE8: 0n });
    expect(mockedNotify).toHaveBeenCalledWith(expect.objectContaining({ templateKey: 'marketplace_order_filled', data: expect.objectContaining({ quantity: '0.2', filledQuantity: '0.2' }) }));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('T5 · veritabanı kilidi — genel eşya yolları coin\'e giremez', () => {
  it('addUserItemByCode / addItemToUser / addItemToUserWithQuantity → 409 COIN_RAIL_NOT_OPEN', async () => {
    const u = await mkUser('k');
    for (const at of [
      () => prisma.$transaction(tx => addUserItemByCode(tx, u, COIN_ITEM_CODE('SOL'), 1, 0, 'EARNED', 'UNKNOWN')),
      () => addItemToUser(prisma, u, sol.id, 0, 'EARNED', 'UNKNOWN'),
      () => addItemToUserWithQuantity(prisma, u, sol.id, 3, 0, 'EARNED', 'UNKNOWN'),
    ]) {
      await expect(at()).rejects.toMatchObject({ statusCode: 409, code: 'COIN_RAIL_NOT_OPEN' });
    }
    expect(await coinRow(u, sol.id)).toBeNull();
  });

  it('transfer: coin satırında quantity 0 → INSUFFICIENT_QUANTITY (coin el değiştirmez); coin satırına quantity=1 CHECK; coin olmayana E8 trigger', async () => {
    const a = await mkUser('ka');
    const b = await mkUser('kb');
    await giveCoin(a, sol.id, '1');
    const satir = (await coinRow(a, sol.id))!;
    await expect(
      prisma.$transaction(tx => transferUserItem(tx, { fromUserItemId: satir.id, toUserId: b, itemId: sol.id, quantity: 1 })),
    ).rejects.toMatchObject({ message: 'INSUFFICIENT_QUANTITY' });
    expect(await coinQty(a, sol.id)).toBe(100_000_000n);

    const check = prisma.userItem.update({ where: { id: satir.id }, data: { quantity: { increment: 1 } } });
    await expect(check.catch(e => coinKilidiIhlali(e))).resolves.toBe(true);

    const gold = await prisma.item.create({ data: { itemCode: 'GOLD_K', name: 'g', imageUrl: '', description: '', status: 'ACTIVE' } });
    const trig = prisma.userItem.create({ data: { userId: a, itemId: gold.id, level: 0, quantity: 0, quantityE8: 5n } });
    await expect(trig.catch(e => coinKilidiIhlali(e))).resolves.toBe(true);
  });

  it('T9 · arz işi coin eşyasını atlar: circulatingSupply 0, lastSupplyUpdateAt NULL', async () => {
    const u = await mkUser('arz');
    await giveCoin(u, sol.id, '3');
    const gold = await prisma.item.create({ data: { itemCode: 'GOLD_ARZ', name: 'g', imageUrl: '', description: '', status: 'ACTIVE' } });
    await prisma.userItem.create({ data: { userId: u, itemId: gold.id, level: 0, quantity: 7 } });
    await updateItemSupply(true);
    expect(await prisma.item.findUniqueOrThrow({ where: { id: sol.id } })).toMatchObject({ circulatingSupply: 0n, lastSupplyUpdateAt: null });
    expect((await prisma.item.findUniqueOrThrow({ where: { id: gold.id } })).circulatingSupply).toBe(7n);
  });
});

describe('birikimli yuvarlama — çok parçalı dolum rezervi aşamaz, toplam = ceil(Σ değer)', () => {
  it('0,6 SOL LIMIT BUY @ 11963 (rezerv 7178), 3 × 0,2 dolum: ödenen 2393 + 2393 + 2392 = 7178, rezerv 0, para basılmadı', async () => {
    const buyer = await mkUser('cb');
    await mkCore(buyer);
    const bid = await createMarketDeployment({ userId: buyer, techNetworkId: solPair.id, side: 'BUY', type: 'LIMIT', price: SOL_P1X, quantity: '0.6' });
    expect(Number((await orderRow(bid.data.id)).reservedAmount)).toBe(7178); // ceil(7177,8)
    const odemeler: number[] = [];
    let satici = 0;
    for (let i = 0; i < 3; i++) {
      const s = await mkUser(`cs${i}`);
      await mkCore(s);
      await giveCoin(s, sol.id, '0.2');
      await createMarketDeployment({ userId: s, techNetworkId: solPair.id, side: 'SELL', type: 'LIMIT', price: SOL_P1X, quantity: '0.2' });
      await runMatch(bid.data.id, solPair.id);
      const d = await prisma.marketExchange.findFirstOrThrow({ where: { sellerId: s } });
      odemeler.push(Number(d.totalAmount));
      satici += (await pool(s)).balance - 1_000_000;
    }
    expect(odemeler).toEqual([2393, 2393, 2392]); // tek tek ceil 2393 olurdu; üçüncüsü birikimle 2392
    expect(odemeler.reduce((a, b) => a + b, 0)).toBe(7178);
    expect(satici).toBe(7178);
    expect(await pool(buyer)).toEqual({ balance: 1_000_000 - 7178, reserved: 0 });
    expect(await orderRow(bid.data.id)).toMatchObject({ status: 'FILLED', remainingQtyE8: 0n });
    expect(await coinQty(buyer, sol.id)).toBe(60_000_000n);
  });
});

describe('vektör tutarlılığı — $ kuruş ↔ P1X', () => {
  it('coin metni gidiş-dönüş ve $59,82 ≡ 5982 P1X', () => {
    expect(tabandanCoinMetni(coinTabaninaCevir('83.59107247'))).toBe('83.59107247');
    expect(SOL_P1X).toBe('11963');
  });
});
