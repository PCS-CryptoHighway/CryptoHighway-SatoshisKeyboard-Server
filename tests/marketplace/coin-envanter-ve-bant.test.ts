/**
 * COIN DİLİMİ — envanter okuma (a) + h.31 fiyat bandı (b) (Server COIN dilimi, 2026-10-02)
 *
 * (a) `GET /users/:id/items` (`getUserItems`) ve detay ikizi (`getUserItemById`
 *     oyuncu ucu): coin satırı E8 adediyle (tamsayı METNİ) döner, sıfır bakiye
 *     "yok" değil "0"; GOLD 0 da döner (iOS çipi `itemCode==GOLD` sorgusu).
 *     Öteki eşyada 0 satır eskisi gibi YOK; genel satırda E8 alanı YOK.
 *       A1 coin + GOLD 0 + sıradan 0/1 · A2 coin E8 = 0 → "0" · A3 açık SELL
 *       emri rezervi availableQuantityE8'den düşer; detay ikizi aynı; iç
 *       çağıran (bayraksız) 0 bakiyede eskisi gibi 404 · A4 GOLD sorgusu.
 * (b) Coin LIMIT emrinde bant (BA57ZPK3): BUY 0,5–1,2× · SELL 0,8–2× canlı
 *     referans, sınırlar DAHİL.
 *       B1 BUY sınırları · B2 SELL sınırları · B3 hata ayrıntısı (referans =
 *       canlı tik, kaynak izi) · B4 tik yok → PRICE_OFFLINE (bant yedek fiyatla
 *       hesaplanmaz) · B5 saf fonksiyon: çarpanlar = kaynak izindeki dört sayı.
 *
 * Canlı fiyat `mockCanliTik`ten (canlı `market:ticks:*` anahtarına yazılmaz).
 */
const mockCanliTik: Record<string, { price: number; at: number } | undefined> = {};
jest.mock('../../src/features/marketplace/coin-fiyati', () => {
  const gercek = jest.requireActual('../../src/features/marketplace/coin-fiyati');
  return {
    ...gercek,
    coinFiyatKaynagi: (...a: unknown[]) =>
      a.length ? gercek.coinFiyatKaynagi(...a) : { olc: async (s: string) => mockCanliTik[s] ?? null },
  };
});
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
import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { createMarketDeployment } from '../../src/features/marketplace/deployment/market.deployment.service';
import { getUserItemById, getUserItems } from '../../src/features/user/item/user.item.service';
import { COIN_ITEM_CODE, COIN_PAIR_ID, seedCoinEsyalari } from '../../src/seed/coin-esyalari.seed';
import { coinTabaninaCevir } from '../../src/features/market/coin-birimi';
import {
  BANT_KAYNAK_IZI,
  COIN_FIYAT_BANDI,
  coinFiyatBandiniDenetle,
} from '../../src/features/marketplace/coin-emri';
import kayit from '../../src/content/sk/kaynak-izi/kayit.json';

const V: { fiyat: Record<string, string> } = JSON.parse(
  readFileSync(join(__dirname, '../market/vektorler/coin-e8.json'), 'utf-8'),
);
const SOL_REF = new Decimal(V.fiyat.SOL).mul(100); // 11963 P1X/coin

let seq = 0;
const uid = (tag: string) => `cbnt${String(++seq).padStart(3, '0')}${tag}`.slice(0, 40);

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
async function mkCore(userId: string, balance = 10_000_000) {
  const core = await prisma.memoryCore.create({ data: { userId, p1xBalance: balance } });
  await prisma.memoryCorePoolBalance.create({ data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: balance, p1xReserved: 0 } });
}
async function mkItem(kod: string): Promise<string> {
  const it = await prisma.item.upsert({
    where: { itemCode: kod },
    update: {},
    create: { name: kod, imageUrl: 'https://example.com/i.png', itemCode: kod, consumable: false, description: 'coin dilimi fixture', status: 'ACTIVE' },
  });
  return it.id;
}
/** Coin satırı: quantity 0 + quantityE8 (DB kilidi). Test fikstürü; ürün yolu Kasa/eşleşme. */
const giveCoin = (userId: string, itemId: string, metin: string) =>
  prisma.userItem.create({ data: { userId, itemId, level: 0, quantity: 0, quantityE8: coinTabaninaCevir(metin) } });

function canli(fiyatlar: Record<string, string>) {
  for (const k of Object.keys(mockCanliTik)) delete mockCanliTik[k];
  for (const [s, f] of Object.entries(fiyatlar)) mockCanliTik[s] = { price: Number(f), at: Date.now() };
}
const listele = async (userId: string, query?: string) =>
  (await getUserItems({ query: { limit: '100', ...(query ? { query } : {}) } } as never, userId)).data as unknown as Array<
    Record<string, unknown>
  >;

let solItem: string;

beforeAll(async () => {
  await resetDatabase();
  await seedCoinEsyalari(prisma);
  solItem = (await prisma.item.findUniqueOrThrow({ where: { itemCode: COIN_ITEM_CODE('SOL') } })).id;
}, 120000);

beforeEach(async () => {
  canli(V.fiyat);
  await prisma.marketExchange.deleteMany();
  await prisma.marketItemReservation.deleteMany();
  await prisma.marketDeployment.deleteMany();
});
afterAll(async () => prisma.$disconnect());

describe('(a) coin elde tutma okuma — sıfır "yok" değil "0"', () => {
  it('A1 · coin satırı E8 metniyle, GOLD 0 döner; sıradan 0 satır YOK; genel satırda E8 alanı YOK', async () => {
    const u = await mkUser('a1');
    const gold = await mkItem('GOLD');
    const bos = await mkItem('CBNT_BOS');
    const dolu = await mkItem('CBNT_DOLU');
    await giveCoin(u, solItem, '0.5');
    await prisma.userItem.create({ data: { userId: u, itemId: gold, level: 0, quantity: 0 } });
    await prisma.userItem.create({ data: { userId: u, itemId: bos, level: 0, quantity: 0 } });
    await prisma.userItem.create({ data: { userId: u, itemId: dolu, level: 0, quantity: 3 } });

    const satirlar = await listele(u);
    const kod = (k: string) => satirlar.find(r => r.itemCode === k);
    expect(satirlar.map(r => r.itemCode).sort()).toEqual(['CBNT_DOLU', COIN_ITEM_CODE('SOL'), 'GOLD'].sort());

    const coin = kod(COIN_ITEM_CODE('SOL'))!;
    expect(coin.quantity).toBe(0); // eski alan silinmedi (DB kilidi: coin satırında 0)
    expect(coin.quantityE8).toBe('50000000');
    expect(coin.availableQuantityE8).toBe('50000000');
    expect(coin.coinSymbol).toBe('SOL');

    expect(kod('GOLD')!.quantity).toBe(0);
    expect(kod('GOLD')!.availableQuantity).toBe(0);
    for (const k of ['GOLD', 'CBNT_DOLU']) {
      expect(kod(k)).not.toHaveProperty('quantityE8');
      expect(kod(k)).not.toHaveProperty('availableQuantityE8');
      expect(kod(k)).not.toHaveProperty('coinSymbol');
    }
    expect(kod('CBNT_DOLU')!.quantity).toBe(3);
  });

  it('A2 · coin bakiyesi 0 → satır "0" ile döner (satılıp biten coin kaybolmaz)', async () => {
    const u = await mkUser('a2');
    // Satılıp biten coin: Kasa SELL `decrement` ile E8 = 0 bırakır (DB kilidi `quantityE8 >= 0`).
    await prisma.userItem.create({ data: { userId: u, itemId: solItem, level: 0, quantity: 0, quantityE8: 0n } });
    const coin = (await listele(u)).find(r => r.itemCode === COIN_ITEM_CODE('SOL'))!;
    expect(coin).toBeDefined();
    expect(coin.quantityE8).toBe('0');
    expect(coin.availableQuantityE8).toBe('0');
  });

  it('A3 · açık SELL emri availableQuantityE8den düşer; detay ikizi aynı; iç çağıran 0 bakiyede eskisi gibi 404', async () => {
    const u = await mkUser('a3');
    await mkCore(u);
    const satir = await giveCoin(u, solItem, '0.5');
    await createMarketDeployment({
      userId: u, techNetworkId: COIN_PAIR_ID('SOL'), side: 'SELL', type: 'LIMIT', price: SOL_REF.toString(), quantity: '0.2',
    });
    const coin = (await listele(u)).find(r => r.itemCode === COIN_ITEM_CODE('SOL'))!;
    expect(coin.quantityE8).toBe('50000000');
    expect(coin.availableQuantityE8).toBe('30000000');

    const detay = await getUserItemById(undefined, satir.id, undefined, true);
    expect(detay.quantityE8).toBe('50000000');
    expect(detay.availableQuantityE8).toBe('30000000');
    expect(detay.coinSymbol).toBe('SOL');

    // İç çağıran (rezerv / oda kuşanma) bayrağı vermez: 0 bakiye "yok" (bayt bayt eski).
    await expect(getUserItemById(undefined, satir.id)).rejects.toMatchObject({ statusCode: 404 });
  });

  it('A4 · iOS GOLD çipi sorgusu (item.itemCode==GOLD) Gold 0 iken satırı döndürür', async () => {
    const u = await mkUser('a4');
    const gold = await mkItem('GOLD');
    await prisma.userItem.create({ data: { userId: u, itemId: gold, level: 0, quantity: 0 } });
    const satirlar = await listele(u, 'item.itemCode==GOLD');
    expect(satirlar).toHaveLength(1);
    expect(satirlar[0].quantity).toBe(0);
  });
});

describe('(b) h.31 fiyat bandı — coin LIMIT emri (BA57ZPK3)', () => {
  const emir = (u: string, side: 'BUY' | 'SELL', price: string) =>
    createMarketDeployment({ userId: u, techNetworkId: COIN_PAIR_ID('SOL'), side, type: 'LIMIT', price, quantity: '0.5' });

  it('B1 · BUY: 0,5× ve 1,2× DAHİL geçer; bir kuruş dışı 400 COIN_PRICE_OUT_OF_BAND', async () => {
    const u = await mkUser('b1');
    await mkCore(u);
    const alt = SOL_REF.mul('0.5'); // 5981.5
    const ust = SOL_REF.mul('1.2'); // 14355.6
    await expect(emir(u, 'BUY', alt.toString())).resolves.toBeDefined();
    await expect(emir(u, 'BUY', ust.toString())).resolves.toBeDefined();
    await expect(emir(u, 'BUY', alt.minus('0.01').toString())).rejects.toMatchObject({ statusCode: 400, code: 'COIN_PRICE_OUT_OF_BAND' });
    await expect(emir(u, 'BUY', ust.plus('0.01').toString())).rejects.toMatchObject({ statusCode: 400, code: 'COIN_PRICE_OUT_OF_BAND' });
    expect(await prisma.marketDeployment.count({ where: { userId: u } })).toBe(2);
  });

  it('B2 · SELL: 0,8× ve 2× DAHİL geçer; bir kuruş dışı 400 (alış bandı satışa uygulanmaz)', async () => {
    const u = await mkUser('b2');
    await mkCore(u);
    await giveCoin(u, solItem, '3');
    const alt = SOL_REF.mul('0.8'); // 9570.4
    const ust = SOL_REF.mul('2'); // 23926
    await expect(emir(u, 'SELL', alt.toString())).resolves.toBeDefined();
    await expect(emir(u, 'SELL', ust.toString())).resolves.toBeDefined();
    await expect(emir(u, 'SELL', alt.minus('0.01').toString())).rejects.toMatchObject({ code: 'COIN_PRICE_OUT_OF_BAND' });
    await expect(emir(u, 'SELL', ust.plus('0.01').toString())).rejects.toMatchObject({ code: 'COIN_PRICE_OUT_OF_BAND' });
    // 1,5× : alış bandının DIŞI, satış bandının İÇİ
    await expect(emir(u, 'SELL', SOL_REF.mul('1.5').toString())).resolves.toBeDefined();
    expect(await prisma.marketDeployment.count({ where: { userId: u } })).toBe(3);
  });

  it('B3 · hata ayrıntısı: referans = canlı tik, sınırlar, kaynak izi; rezerv/emir yok', async () => {
    const u = await mkUser('b3');
    await mkCore(u);
    canli({ SOL: '100' }); // referans 10.000 P1X
    let hata: { details?: Record<string, unknown> } | undefined;
    await emir(u, 'BUY', '12001').catch(e => (hata = e));
    expect(hata?.details).toMatchObject({
      side: 'BUY',
      minPriceP1x: '5000',
      maxPriceP1x: '12000',
      referencePriceP1x: '10000',
      sourceTrace: 'BA57ZPK3',
    });
    expect(typeof hata?.details?.referenceAt).toBe('number');
    expect(await prisma.marketDeployment.count({ where: { userId: u } })).toBe(0);
    const main = await prisma.memoryCorePoolBalance.findFirstOrThrow({ where: { memoryCore: { userId: u }, pool: 'MAIN' } });
    expect(Number(main.p1xReserved)).toBe(0);
  });

  it('B4 · tik yoksa 409 PRICE_OFFLINE — bant yedek fiyatla hesaplanmaz', async () => {
    const u = await mkUser('b4');
    await mkCore(u);
    canli({});
    await expect(emir(u, 'BUY', SOL_REF.toString())).rejects.toMatchObject({ statusCode: 409, code: 'PRICE_OFFLINE' });
  });

  it('B5 · çarpanlar kaynak izindeki dört sayı (BA57ZPK3 gercek_deger); saf fonksiyon sınırı dahil sayar', () => {
    const iz = (kayit as unknown as { kayitlar: Array<{ kod: string; gercek_deger: string }> }).kayitlar.find(
      k => k.kod === BANT_KAYNAK_IZI,
    )!;
    const sayi = (ad: string) => iz.gercek_deger.match(new RegExp(`${ad} ([0-9.]+)`))![1];
    expect(COIN_FIYAT_BANDI.BUY.alt.toString()).toBe(sayi('bidMultiplierDown'));
    expect(COIN_FIYAT_BANDI.BUY.ust.toString()).toBe(sayi('bidMultiplierUp'));
    expect(COIN_FIYAT_BANDI.SELL.alt.toString()).toBe(sayi('askMultiplierDown'));
    expect(COIN_FIYAT_BANDI.SELL.ust.toString()).toBe(sayi('askMultiplierUp'));
    const ref = { fiyatP1x: new Decimal(1000), at: 0 };
    expect(() => coinFiyatBandiniDenetle('BUY', new Decimal(500), ref)).not.toThrow();
    expect(() => coinFiyatBandiniDenetle('BUY', new Decimal(1200), ref)).not.toThrow();
    expect(() => coinFiyatBandiniDenetle('SELL', new Decimal(800), ref)).not.toThrow();
    expect(() => coinFiyatBandiniDenetle('SELL', new Decimal(2000), ref)).not.toThrow();
    expect(() => coinFiyatBandiniDenetle('BUY', new Decimal('499.99'), ref)).toThrow();
    expect(() => coinFiyatBandiniDenetle('SELL', new Decimal('2000.01'), ref)).toThrow();
  });
});
