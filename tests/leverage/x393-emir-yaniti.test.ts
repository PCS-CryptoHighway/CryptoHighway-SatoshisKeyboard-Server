/**
 * X393 — bekleyen emir (LIMIT) yanıtı istemcinin çözebildiği şekilde iner.
 *
 * KÖK: a30a24c6 (RPG refactor, 2026-04-11) `Order` → `Deployment`. Eski uç satırı
 * olduğu gibi dönüyordu (`marginUsd` · `sizeUsd` · `price` · `leverage`); yeni
 * `sanitizeDeployment` bu adları üretmiyor, `price`ı da siliyordu. iOS `Order`
 * (`CryptoHighway/Model/Order.swift`) `marginUsd` / `sizeUsd`'yi ZORUNLU çözer ⇒
 * `GetOrderResponse` bütünüyle düşer ⇒ Emirler sekmesi boş, iptal yok.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  E1  LIMIT oluşturma (201) + liste: marginUsd = baseEnergy · sizeUsd = energyP1x ·
 *      leverage = powerMultiplier · price = limit · cancelledAt null; tel JSON'unda
 *      iOS'un zorunlu alanları string; eski anahtarlar AYNEN (yalnız ekleme).
 *  E2  MARKET emri: price null, aynı eşleme, FILLED.
 *  E3  iptal: yanıt {id, status}; listede cancelledAt = canceledAt (ISO).
 *  E4  yetki: başka oyuncunun listesi A'nın emrini GÖRMEZ (sorgu `userId==A`
 *      olsa da); başkası A'nın emrini iptal EDEMEZ (409, emir PENDING kalır).
 *  E5  pozisyon yanıtı aynı yardımcıdan, değerler değişmedi.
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

jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), del: jest.fn(), isOpen: false },
  redisOptions: { url: 'redis://localhost:6379' },
  publisher: { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') },
  subscriber: { subscribe: jest.fn().mockResolvedValue(undefined), unsubscribe: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/features/leaderboard/leaderboard.queue', () => ({
  LEADERBOARD_QUEUE_NAME: 'leaderboard_entry',
  leaderboardQueue: { add: jest.fn().mockResolvedValue(undefined), addBulk: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../../src/features/reward/reward.queue', () => ({
  sendRewardEvent: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/features/leverage/data-provider/grid-feed.service', () => ({
  getCurrentPrice: jest.fn(),
  getQuotedPrice: jest.fn(),
}));

jest.mock('../../src/features/tme/tme.service', () => ({
  tickTme: jest.fn().mockResolvedValue(undefined),
  openStandAttempt: jest.fn().mockResolvedValue(undefined),
  rollTmeDays: jest.fn().mockResolvedValue({ processed: 0, skipped: false }),
  isMovementCloseReason: (r: unknown) => r === 'MANUAL',
}));

/** Terminalin canlı tik kaynağı — bellekte (sözleşme ve `TAZE_MS` gerçek). */
const tikler = new Map<string, { price: number; at: number }>();
jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return {
    ...gercek,
    terminalFiyatKaynagi: () => ({
      async olc(sym: string, t: number) {
        const x = tikler.get(sym);
        return x && x.at <= t && t - x.at <= gercek.TAZE_MS ? x : null;
      },
      async son(sym: string) {
        return tikler.get(sym) ?? null;
      },
    }),
  };
});

import { writeFileSync } from 'fs';

import prisma from '../../src/core/config/db';
import { getPositionsHandler } from '../../src/features/leverage/activeMission/activeMission.controller';
import {
  closeOrderHandler,
  createOrderHandler,
  getOrdersHandler,
} from '../../src/features/leverage/deployment/deployment.controller';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { resetDatabase } from '../utils/resetDatabase';

type Satir = Record<string, unknown>;

let seq = 0;
let kbItemId = '';

async function oyuncu(klavyeSeviyesi = 4, bakiye = 10_000): Promise<string> {
  const id = `x393_${process.pid}_${String(++seq).padStart(3, '0')}`;
  await prisma.user.create({
    data: {
      id, username: id.slice(-20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  const core = await prisma.memoryCore.create({ data: { userId: id, p1xBalance: bakiye, strategyMode: 'BARBELL' } });
  await prisma.memoryCorePoolBalance.create({ data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: bakiye, p1xReserved: 0 } });
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 5, 0, 'EARNED', 'UNKNOWN'));
  const ui = await prisma.userItem.create({ data: { userId: id, itemId: kbItemId, level: klavyeSeviyesi, quantity: 1 } });
  await prisma.userItemEquipment.create({ data: { userId: id, userItemId: ui.id, gameSlug: 'crypto', slot: 0 } });
  return id;
}

const tikVer = (price: number, sym = 'BTC') => tikler.set(sym, { price, at: Date.now() });

/** Express `res` yerine: durum + gövde, gövde TEL biçiminde (JSON gidiş-dönüşü). */
function resYakala() {
  const out: { status?: number; body?: Satir } = {};
  const res = {
    status(c: number) {
      out.status = c;
      return this;
    },
    json(b: Satir) {
      out.body = JSON.parse(JSON.stringify(b)) as Satir;
      return this;
    },
  };
  return { out, res: res as never };
}

/** iOS `iPhone` gövdesi: `OrderService.createOrder` + `X-Side-Semantics: 2`. */
async function emirVer(uid: string, govde: Satir) {
  const { out, res } = resYakala();
  const next = jest.fn();
  await createOrderHandler(
    { user: { uid }, body: { symbol: 'BTCUSDT', side: 'REINFORCE', mode: 'MARKET', baseEnergy: '1000', ...govde }, headers: { 'x-side-semantics': '2' } } as never,
    res,
    next,
  );
  expect(next).not.toHaveBeenCalled();
  expect(out.status).toBe(201);
  return out.body!.data as Satir;
}

/** iOS `OrdersRepository` sorgusu: `limit` + `query=status==PENDING`. */
async function liste(uid: string, query: Satir = {}) {
  const { out, res } = resYakala();
  const next = jest.fn();
  await getOrdersHandler({ user: { uid }, query: { limit: '20', ...query } } as never, res, next);
  expect(next).not.toHaveBeenCalled();
  expect(out.status).toBe(200);
  return out.body!;
}

/** iOS `Order.swift` (origin/sk 290c27f2, 2025-10-31'den beri bu alanlar): ZORUNLU String alanlar. */
const IOS_ZORUNLU_STRING = ['id', 'userId', 'symbol', 'side', 'type', 'status', 'marginUsd', 'sizeUsd', 'createdAt'];

/** a30a24c6 sonrası, X393 öncesi emir telinin anahtarları — hepsi KALIR. */
const ESKI_ANAHTARLAR = [
  'id', 'userId', 'symbol', 'side', 'direction', 'type', 'status', 'baseEnergy', 'energyP1x', 'fee',
  'createdAt', 'triggeredAt', 'canceledAt', 'mode', 'source', 'trailPct',
];
const IC_ALANLAR = ['powerMultiplier', 'deploymentIndex', 'failureThreshold', 'closePrice', 'filledPrice', 'sideSemantics'];

beforeAll(async () => {
  await resetDatabase();
  const game = await prisma.game.create({
    data: { name: 'gx393', slug: 'gx393', description: 'x393 test', status: 'ACTIVE', icon: '', gameCode: 'GX393' },
  });
  await prisma.item.create({
    data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'x393 test', imageUrl: '', status: 'ACTIVE' },
  });
  const kb = await prisma.item.create({
    data: { name: 'KB x393', itemCode: 'KEYBOARD', consumable: false, description: 'x393 klavye', imageUrl: '', status: 'ACTIVE' },
  });
  kbItemId = kb.id;
}, 120_000);

beforeEach(() => tikler.clear());

afterAll(async () => {
  await prisma.$disconnect();
});

describe('E1 — LIMIT emri: oluşturma ve liste iOS Order alanlarını taşır', () => {
  it('marginUsd · sizeUsd · leverage · price · cancelledAt doğru; eski anahtarlar aynen', async () => {
    const a = await oyuncu(4); // klavye 4 ⇒ kaldıraç 5
    const olusan = await emirVer(a, { type: 'LIMIT', price: '99' });
    expect(olusan).toMatchObject({
      status: 'PENDING', type: 'LIMIT', marginUsd: '1000', sizeUsd: '5000', leverage: 5, price: '99', cancelledAt: null,
    });

    const govde = await liste(a, { query: 'status==PENDING' });
    const satirlar = govde.data as Satir[];
    expect(satirlar).toHaveLength(1);
    const s = satirlar[0];
    expect(s.id).toBe(olusan.id);
    expect(s).toMatchObject({
      userId: a, symbol: 'BTCUSDT', type: 'LIMIT', status: 'PENDING', direction: 'LONG',
      marginUsd: '1000', sizeUsd: '5000', leverage: 5, price: '99', cancelledAt: null,
    });
    // Sütun değerleriyle birebir (eşleme sayıyı değiştirmez).
    const db = await prisma.deployment.findUniqueOrThrow({ where: { id: s.id as string } });
    expect(s.marginUsd).toBe(db.baseEnergy.toString());
    expect(s.sizeUsd).toBe(db.energyP1x.toString());
    expect(s.leverage).toBe(db.powerMultiplier);
    expect(s.price).toBe(db.price!.toString());

    // iOS Order çözümü: zorunlu String alanlar string, Int? alanlar sayı.
    for (const k of IOS_ZORUNLU_STRING) expect(typeof s[k]).toBe('string');
    expect(typeof s.fee).toBe('number');
    expect(Number.isInteger(s.leverage)).toBe(true);

    // Yalnız ekleme: eski anahtarlar aynen, iç alanlar yine kesik.
    for (const k of ESKI_ANAHTARLAR) expect(Object.keys(s)).toContain(k);
    for (const k of IC_ALANLAR) expect(Object.keys(s)).not.toContain(k);
    expect(s.baseEnergy).toBe('1000');
    expect(s.energyP1x).toBe('5000');
    expect(s.side).toBe('SHORT'); // donuk tel kelimesi (REINFORCE → "SHORT"), değişmedi

    // swiftc çözüm kanıtı için örnek tel (yalnız istenince yazılır).
    if (process.env.X393_ORNEK_JSON) writeFileSync(process.env.X393_ORNEK_JSON, JSON.stringify(govde, null, 2));
  });
});

describe('E2 — MARKET emri', () => {
  it('price null, aynı eşleme, FILLED', async () => {
    const a = await oyuncu(4);
    tikVer(100);
    const olusan = await emirVer(a, { type: 'MARKET' });
    expect(olusan).toMatchObject({ status: 'FILLED', type: 'MARKET', marginUsd: '1000', sizeUsd: '5000', leverage: 5, price: null });
    const s = ((await liste(a)).data as Satir[]).find((x) => x.id === olusan.id)!;
    expect(s).toMatchObject({ status: 'FILLED', marginUsd: '1000', sizeUsd: '5000', leverage: 5, price: null, cancelledAt: null });
    expect(typeof s.triggeredAt).toBe('string');
  });
});

describe('E3 — iptal edilmiş emir', () => {
  it('iptal yanıtı {id, status}; listede cancelledAt = canceledAt', async () => {
    const a = await oyuncu(4);
    const olusan = await emirVer(a, { type: 'LIMIT', price: '98' });
    const { out, res } = resYakala();
    const next = jest.fn();
    await closeOrderHandler({ user: { uid: a }, params: { id: olusan.id } } as never, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(out.status).toBe(200);
    expect(out.body!.data).toEqual({ id: olusan.id, status: 'CANCELED' }); // iOS CancelOrderResponse

    expect((await liste(a, { query: 'status==PENDING' })).data).toEqual([]);
    const s = ((await liste(a, { query: 'status==CANCELED' })).data as Satir[])[0];
    expect(s.id).toBe(olusan.id);
    expect(typeof s.cancelledAt).toBe('string');
    expect(s.cancelledAt).toBe(s.canceledAt);
    const db = await prisma.deployment.findUniqueOrThrow({ where: { id: olusan.id as string } });
    expect(s.cancelledAt).toBe(db.canceledAt!.toISOString());
    expect(s).toMatchObject({ marginUsd: '1000', sizeUsd: '5000', leverage: 5, price: '98' });
  });
});

describe('E4 — yetki: başka oyuncunun emri görünmez, iptal edilemez', () => {
  it('B listesi A emrini içermez (userId sorgusuyla da); B iptali 409', async () => {
    const a = await oyuncu(4);
    const b = await oyuncu(4);
    const emirA = await emirVer(a, { type: 'LIMIT', price: '97' });
    const emirB = await emirVer(b, { type: 'LIMIT', price: '96' });

    for (const q of [{}, { query: 'status==PENDING' }, { query: `userId==${a}` }]) {
      const satirlar = (await liste(b, q)).data as Satir[];
      expect(satirlar.some((x) => x.id === emirA.id)).toBe(false);
      expect(satirlar.every((x) => x.userId === b)).toBe(true);
    }
    expect(((await liste(b)).data as Satir[]).map((x) => x.id)).toEqual([emirB.id]);

    const { out, res } = resYakala();
    const next = jest.fn();
    await closeOrderHandler({ user: { uid: b }, params: { id: emirA.id } } as never, res, next);
    expect(out.status).toBeUndefined();
    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 409 });
    expect((await prisma.deployment.findUniqueOrThrow({ where: { id: emirA.id as string } })).status).toBe('PENDING');
  });
});

describe('E5 — pozisyon yanıtı aynı yardımcıdan, değerler aynı', () => {
  it('marginUsd = baseEnergy · sizeUsd = energyP1x · leverage = powerMultiplier', async () => {
    const a = await oyuncu(4);
    tikVer(100);
    await emirVer(a, { type: 'MARKET' });
    const { out, res } = resYakala();
    await getPositionsHandler({ user: { uid: a }, query: {} } as never, res, jest.fn());
    const p = (out.body!.data as Satir[])[0];
    const db = await prisma.activeMission.findFirstOrThrow({ where: { userId: a } });
    expect(p).toMatchObject({ marginUsd: '1000', sizeUsd: '5000', leverage: 5 });
    expect(p.marginUsd).toBe(db.baseEnergy.toString());
    expect(p.sizeUsd).toBe(db.energyP1x.toString());
    expect(p.leverage).toBe(db.powerMultiplier);
    expect(Object.keys(p)).not.toContain('powerMultiplier');
  });
});
