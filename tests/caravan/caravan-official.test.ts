/**
 * CARAVAN · OFFICIAL — h.50 (Reader 2026-09-25 "olur"; M1E-MIMARI-NOTU §2.3, E-S).
 *
 *  R1 Liste: yalnız ACTIVE eşyaya çözülen katalog satırları, her satırda rozet,
 *     fiyat katalogdan; çözülmeyen kod GİZLENMEZ (`unavailable`).
 *  R2 Alım: Gold düşer, eşya gelir (origin EARNED = oyuncu pazarında satılabilir,
 *     iz PURCHASED_GOLD); eşleşme motoruna / emir defterine HİÇ yazılmaz.
 *  R3 Tekrar: aynı clientKey ikinci kez Gold almaz; başka alımda kullanılırsa 409.
 *  R4 Yetersiz Gold: 400, hiçbir şey yazılmaz (iz satırı da geri sarılır).
 *  R5 Katalog dışı 404 · adet sınırı 400 · pasif eşya 409.
 *  R6 Alınan eşya OFFERS'ta (oyuncu pazarı) SATILABİLİR — gerçek SELL emriyle.
 *  R7 Katalog tek kaynak: doktrin fiyatları tohumla birebir; ekipman GOLD_PRICES.
 *  R8 Söküm: `caravan_trader` ile emir kuran kod kalmadı.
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

import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { resmiAlim, resmiVitrin } from '../../src/features/caravan/official/caravan-official.service';
import {
  DOKTRIN_FIYATLARI,
  RESMI_ROZET,
  resmiKatalog,
} from '../../src/features/caravan/official/caravan-official.katalog';
import { GOLD_PRICES } from '../../src/features/marketplace/vendor/vendor-liquidity.config';
import { createMarketDeployment } from '../../src/features/marketplace/deployment/market.deployment.service';

const KOK = path.resolve(__dirname, '../..');

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id,
      email: `${id}@t.local`,
      name: id,
      identities: {},
      provider: 'password',
      platform: 'IOS',
      status: 'ACTIVE',
      isVerified: true,
    } as never,
  });
}

async function esya(itemCode: string, status: 'ACTIVE' | 'INACTIVE' = 'ACTIVE', consumable = false) {
  return prisma.item.upsert({
    where: { itemCode },
    update: { status },
    create: { itemCode, name: itemCode, imageUrl: '', description: `${itemCode} (test)`, status, consumable },
  });
}

async function goldVer(userId: string, adet: number) {
  const gold = await esya('GOLD', 'ACTIVE', true);
  await prisma.userItem.upsert({
    where: { user_item_unique_user_item: { userId, itemId: gold.id, level: 0 } },
    update: { quantity: adet },
    create: { userId, itemId: gold.id, level: 0, quantity: adet },
  });
}

const adetOf = async (userId: string, itemCode: string) =>
  (await prisma.userItem.findFirst({ where: { userId, item: { itemCode } }, select: { quantity: true } }))
    ?.quantity ?? 0;

const U = 'cvo-alici';
const FAKIR = 'cvo-fakir';

beforeAll(async () => {
  await resetDatabase();
  await kullanici(U);
  await kullanici(FAKIR);
  await esya('FIRE_MASTER');
  await esya('OMEGATSU_MASTER');
  await esya('TETSU_ANVIL');
  await esya('ITM_001', 'INACTIVE');
  await goldVer(U, 1_000);
  await goldVer(FAKIR, 10);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('R1 — liste', () => {
  it('yalnız ACTIVE eşyaya çözülen satırlar; rozet ve fiyat katalogdan; çözülmeyen söylenir', async () => {
    const v = await resmiVitrin();
    expect(v.badge).toBe(RESMI_ROZET);
    expect(v.currency).toBe('GOLD');
    expect(v.catalogSize).toBe(resmiKatalog().length);
    expect(v.items.map(s => s.itemCode).sort()).toEqual(['FIRE_MASTER', 'OMEGATSU_MASTER', 'TETSU_ANVIL']);
    for (const s of v.items) expect(s.badge).toBe('CARAVAN · OFFICIAL');
    expect(v.items.find(s => s.itemCode === 'FIRE_MASTER')!.priceGold).toBe(GOLD_PRICES.FIRE_MASTER);
    expect(v.items.find(s => s.itemCode === 'TETSU_ANVIL')).toMatchObject({ priceGold: 25_000, line: 'DOCTRINE' });
    // Pasif ve veritabanında olmayanlar gizlenmez, sayılır.
    expect(v.unavailable).toContain('ITM_001');
    expect(v.items.length + v.unavailable.length).toBe(v.catalogSize);
  });
});

describe('R2–R3 — alım ve tekrar', () => {
  it('Gold düşer, eşya gelir (EARNED · PURCHASED_GOLD · rozet etiketi); emir defterine yazılmaz', async () => {
    const r = await resmiAlim(U, { itemCode: 'fire_master', quantity: 2, clientKey: 'anahtar-0001' });
    expect(r).toEqual({ itemCode: 'FIRE_MASTER', quantity: 2, spentGold: 70, badge: RESMI_ROZET, replayed: false });
    expect(await adetOf(U, 'GOLD')).toBe(930);
    const satir = await prisma.userItem.findFirstOrThrow({ where: { userId: U, item: { itemCode: 'FIRE_MASTER' } } });
    expect(satir).toMatchObject({ quantity: 2, origin: 'EARNED', acquisition: 'PURCHASED_GOLD', sourceLabel: RESMI_ROZET });
    expect(await prisma.marketDeployment.count()).toBe(0);
    expect(await prisma.economyMutation.count({ where: { userId: U, kind: 'CARAVAN_OFFICIAL_PURCHASE' } })).toBe(1);
  });

  it('aynı clientKey ikinci kez Gold ALMAZ (replayed)', async () => {
    const r = await resmiAlim(U, { itemCode: 'FIRE_MASTER', quantity: 2, clientKey: 'anahtar-0001' });
    expect(r.replayed).toBe(true);
    expect(await adetOf(U, 'GOLD')).toBe(930);
    expect(await adetOf(U, 'FIRE_MASTER')).toBe(2);
  });

  it('aynı clientKey başka alımda 409 CLIENT_KEY_REUSED', async () => {
    await expect(
      resmiAlim(U, { itemCode: 'OMEGATSU_MASTER', quantity: 1, clientKey: 'anahtar-0001' }),
    ).rejects.toMatchObject({ code: 'CLIENT_KEY_REUSED' });
    expect(await adetOf(U, 'GOLD')).toBe(930);
  });
});

describe('R4–R5 — ret yolları', () => {
  it('yetersiz Gold: 400, eşya yok, iz satırı yok', async () => {
    await expect(
      resmiAlim(FAKIR, { itemCode: 'FIRE_MASTER', quantity: 1, clientKey: 'fakir-0001' }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_GOLD' });
    expect(await adetOf(FAKIR, 'GOLD')).toBe(10);
    expect(await adetOf(FAKIR, 'FIRE_MASTER')).toBe(0);
    expect(await prisma.economyMutation.count({ where: { userId: FAKIR } })).toBe(0);
  });

  it('katalog dışı 404 · adet sınırı 400 · pasif eşya 409', async () => {
    await expect(resmiAlim(U, { itemCode: 'GOLD', quantity: 1, clientKey: 'dis-000001' })).rejects.toMatchObject({
      code: 'NOT_IN_OFFICIAL_CATALOG',
    });
    await expect(resmiAlim(U, { itemCode: 'FIRE_MASTER', quantity: 11, clientKey: 'dis-000002' })).rejects.toMatchObject({
      code: 'INVALID_QUANTITY',
    });
    await expect(resmiAlim(U, { itemCode: 'ITM_001', quantity: 1, clientKey: 'dis-000003' })).rejects.toMatchObject({
      code: 'ITEM_NOT_AVAILABLE',
    });
    expect(await adetOf(U, 'GOLD')).toBe(930);
  });
});

describe('R6 — alınan eşya oyuncu pazarında satılabilir', () => {
  it('FIRE_MASTER için gerçek LIMIT SELL emri açılır (OFFERS)', async () => {
    const fire = await prisma.item.findUniqueOrThrow({ where: { itemCode: 'FIRE_MASTER' } });
    const gold = await prisma.item.findUniqueOrThrow({ where: { itemCode: 'GOLD' } });
    const pair = await prisma.techNetwork.create({
      data: { baseItemId: fire.id, quoteAsset: 'ITEM', quoteItemId: gold.id, status: 'ACTIVE', minQuantity: 1 },
    });
    const { data } = await createMarketDeployment({
      userId: U,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '40',
      quantity: 1,
    });
    expect(data.status).toBe('OPEN');
  });
});

describe('R7–R8 — tek kaynak ve söküm', () => {
  it('doktrin fiyatları üç tohumla BİREBİR; ekipman satırları GOLD_PRICES', () => {
    const tohum: Record<string, number> = {};
    for (const hat of ['bushido', 'tempest', 'tetsu']) {
      const kaynak = fs.readFileSync(path.join(KOK, `scripts/seed-${hat}-line.ts`), 'utf8');
      for (const m of kaynak.matchAll(/itemCode:\s*'([A-Z_]+)',\s*name:\s*'[^']+',\s*priceGold:\s*(\d+)/g)) {
        tohum[m[1]] = Number(m[2]);
      }
    }
    expect(Object.keys(tohum).length).toBe(15);
    expect({ ...DOKTRIN_FIYATLARI }).toEqual(tohum);
    const ekipman = resmiKatalog().filter(s => s.line === 'EQUIPMENT');
    expect(Object.fromEntries(ekipman.map(s => [s.itemCode, s.priceGold]))).toEqual(GOLD_PRICES);
    expect(ekipman.length).toBe(24);
  });

  it('`caravan_trader` kimliğiyle emir kuran ya da stok basan kod kalmadı', () => {
    const tara = (kok: string): string[] =>
      fs.readdirSync(kok, { withFileTypes: true }).flatMap(g =>
        g.isDirectory() ? tara(path.join(kok, g.name)) : g.name.endsWith('.ts') ? [path.join(kok, g.name)] : [],
      );
    const ihlal: string[] = [];
    for (const dosya of [...tara(path.join(KOK, 'src')), ...tara(path.join(KOK, 'scripts'))]) {
      if (dosya.includes(`${path.sep}content${path.sep}`)) continue;
      const kod = fs
        .readFileSync(dosya, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .split('\n')
        .filter(l => !l.trim().startsWith('//'))
        .join('\n');
      if (/userId:\s*VENDOR_ID|addUserItemByCode\([^)]*VENDOR_ID|'system_caravan_trader'/.test(kod) &&
          !dosya.endsWith('vendor-liquidity.config.ts')) {
        ihlal.push(path.relative(KOK, dosya));
      }
    }
    expect(ihlal).toEqual([]);
  });
});
