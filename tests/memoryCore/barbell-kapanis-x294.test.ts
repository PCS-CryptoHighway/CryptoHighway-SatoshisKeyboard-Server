/**
 * X294 — Barbell kapatılınca fiyat okunamazsa satır AÇIK kalır; cevap ve mod bunu söyler (2026-11-16)
 * Kaynak: DENETIM-TR-ONAY-286 NOT-1 · `memoryCore.service.ts › setStrategyMode`.
 *
 * Bulgu (ölçüldü, kod): MISSION_FOLLOW (Barbell OFF) iki `closeAllActiveMissions` çağrısının
 * sonucuna bakmadan modu yazıyordu. Fiyat yoksa SK_1 satırı (`sk1SatirlariniKapat` PRICE_OFFLINE)
 * ve CH_13 satırı (`processBulkClose` fiyatsız satır) AÇIK kalır → cevap «MISSION_FOLLOW», iOS
 * «All Positions Closed» der, satır açık ve elle kapatma kapalı bir modda kalırdı.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  B1 SK_1 tik yok → mod YAZILMAZ (BARBELL), `stillOpen` o satır, `closedCount` 0, satır OPEN
 *  B2 CH_13 fiyat yer tutucu (PROXY değil) → aynı
 *  B3 karışık: CH_13 kapanır, SK_1 tiksiz → `closedCount` 1, `stillOpen` yalnız SK_1, mod BARBELL
 *  B4 hepsi fiyatlı → MISSION_FOLLOW yazılır, `stillOpen` [] , `closedCount` 2
 *  B5 açık satır yok → MISSION_FOLLOW, `closedCount` 0, `stillOpen` []
 *  B6 fiyat dönünce yeniden deneme kapatır ve modu yazar
 *  B8 sinyal satırı (MISSION, kilitli) ikinci çağrıyla kapanır ve sayılır; fiyatsızsa stillOpen
 *  B7 BARBELL isteğinin cevabı eski şekil (yeni alan yok); eski alanlar (id, strategyMode) aynen
 *  U1 uç: PATCH /strategy-mode (gerçek router + validator + handler) → 200 `{ data: { strategyMode, closedCount, stillOpen } }`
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

import express from 'express';
import request from 'supertest';
import { Decimal } from '@prisma/client/runtime/library';

import prisma from '../../src/core/config/db';
import errorMiddleware from '../../src/core/middlewares/error';
import { getQuotedPrice } from '../../src/features/leverage/data-provider/grid-feed.service';
import memoryCoreRouter from '../../src/features/memoryCore/memoryCore.route';
import { createMemoryCore, setStrategyMode } from '../../src/features/memoryCore/memoryCore.service';
import { terminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { pozisyonAc } from '../../src/features/sk-terminal/terminal.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { resetDatabase } from '../utils/resetDatabase';

const mockedQuoted = getQuotedPrice as jest.Mock;

let seq = 0;
async function oyuncu(): Promise<string> {
  const id = `x294_${process.pid}_${String(++seq).padStart(3, '0')}`;
  await prisma.user.create({
    data: {
      id, username: id.slice(-20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id); // MAIN 3.000 P1X = 30 $
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 5, 0, 'EARNED', 'UNKNOWN'));
  await prisma.memoryCore.update({ where: { userId: id }, data: { strategyMode: 'BARBELL' } });
  return id;
}

async function skAc(uid: string) {
  tikler.set('BTC', { price: 100, at: Date.now() });
  const { dto } = await pozisyonAc(uid, { marketId: 'BTC', side: 'long', margin: 10, mode: 'fun', clientKey: `open-${uid}-${++seq}` }, terminalFiyatKaynagi());
  return prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } });
}

/** CH_13: 10×, giriş 100, teminat 100 P1X. */
function ch13Ac(userId: string, symbol = 'BTCUSDT') {
  return prisma.activeMission.create({
    data: {
      userId, symbol, side: 'REINFORCE', powerMultiplier: 10, deploymentIndex: new Decimal(100), energyP1x: new Decimal(1_000),
      baseEnergy: new Decimal(100), status: 'OPEN', mode: 'MARKET', source: 'MARKETPLACE',
    },
  });
}

const satir = (id: string) => prisma.activeMission.findUniqueOrThrow({ where: { id } });
const mod = async (u: string) => (await prisma.memoryCore.findUniqueOrThrow({ where: { userId: u } })).strategyMode;
const fiyatYok = () => tikler.clear(); // SK tiki yok
const chFiyat = (p: number) => mockedQuoted.mockResolvedValue({ price: new Decimal(p), source: 'PROXY' });
const chYerTutucu = () => mockedQuoted.mockResolvedValue({ price: new Decimal(100), source: 'FALLBACK' });

beforeAll(async () => {
  await resetDatabase();
  const game = await prisma.game.create({
    data: { name: 'gx294', slug: 'gx294', description: 'x294 test', status: 'ACTIVE', icon: '', gameCode: 'GX294' },
  });
  await prisma.item.create({
    data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'x294 test', imageUrl: '', status: 'ACTIVE' },
  });
}, 120_000);

beforeEach(() => {
  tikler.clear();
  mockedQuoted.mockReset();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('X294 · Barbell OFF: kapanmayan satır cevapta, mod gerçeği yansıtır', () => {
  it('B1 · SK_1 tiki yok → mod YAZILMAZ (BARBELL), stillOpen o satır, closedCount 0, satır OPEN', async () => {
    const u = await oyuncu();
    const sk = await skAc(u);
    fiyatYok();
    const r = await setStrategyMode(u, 'MISSION_FOLLOW');
    expect(r).toMatchObject({ strategyMode: 'BARBELL', closedCount: 0, stillOpen: [{ id: sk.id, symbol: sk.symbol }] });
    expect(await mod(u)).toBe('BARBELL');
    expect((await satir(sk.id)).status).toBe('OPEN');
  });

  it('B2 · CH_13 fiyatı yer tutucu (PROXY değil) → aynı: BARBELL, stillOpen CH_13', async () => {
    const u = await oyuncu();
    const ch = await ch13Ac(u);
    chYerTutucu();
    const r = await setStrategyMode(u, 'MISSION_FOLLOW');
    expect(r).toMatchObject({ strategyMode: 'BARBELL', closedCount: 0, stillOpen: [{ id: ch.id, symbol: 'BTCUSDT' }] });
    expect(await mod(u)).toBe('BARBELL');
    expect((await satir(ch.id)).status).toBe('OPEN');
  });

  it('B3 · karışık: CH_13 kapanır, SK_1 tiksiz açık kalır → closedCount 1, stillOpen yalnız SK_1, mod BARBELL', async () => {
    const u = await oyuncu();
    const sk = await skAc(u);
    const ch = await ch13Ac(u);
    fiyatYok();
    chFiyat(101);
    const r = await setStrategyMode(u, 'MISSION_FOLLOW');
    expect(r).toMatchObject({ strategyMode: 'BARBELL', closedCount: 1, stillOpen: [{ id: sk.id, symbol: sk.symbol }] });
    expect((await satir(ch.id)).status).toBe('CLOSED');
    expect((await satir(sk.id)).status).toBe('OPEN');
    expect(await mod(u)).toBe('BARBELL');
  });

  it('B4 · hepsi fiyatlı → MISSION_FOLLOW yazılır, stillOpen [], closedCount 2', async () => {
    const u = await oyuncu();
    const sk = await skAc(u);
    const ch = await ch13Ac(u);
    tikler.set('BTC', { price: 101, at: Date.now() });
    chFiyat(101);
    const r = await setStrategyMode(u, 'MISSION_FOLLOW');
    expect(r).toMatchObject({ strategyMode: 'MISSION_FOLLOW', closedCount: 2, stillOpen: [] });
    expect(await mod(u)).toBe('MISSION_FOLLOW');
    expect([(await satir(sk.id)).status, (await satir(ch.id)).status]).toEqual(['CLOSED', 'CLOSED']);
  });

  it('B5 · açık satır yok → MISSION_FOLLOW, closedCount 0, stillOpen []', async () => {
    const u = await oyuncu();
    const r = await setStrategyMode(u, 'MISSION_FOLLOW');
    expect(r).toMatchObject({ strategyMode: 'MISSION_FOLLOW', closedCount: 0, stillOpen: [] });
    expect(await mod(u)).toBe('MISSION_FOLLOW');
  });

  it('B6 · fiyat dönünce yeniden deneme kapatır ve modu yazar', async () => {
    const u = await oyuncu();
    const sk = await skAc(u);
    fiyatYok();
    expect(await setStrategyMode(u, 'MISSION_FOLLOW')).toMatchObject({ strategyMode: 'BARBELL', stillOpen: [{ id: sk.id }] });
    tikler.set('BTC', { price: 100, at: Date.now() });
    expect(await setStrategyMode(u, 'MISSION_FOLLOW')).toMatchObject({ strategyMode: 'MISSION_FOLLOW', closedCount: 1, stillOpen: [] });
    expect((await satir(sk.id)).status).toBe('CLOSED');
  });

  it('B8 · sinyal satırı (MISSION, kilitli) ikinci çağrıyla kapanır ve sayılır; fiyatsızsa o da stillOpen', async () => {
    const u = await oyuncu();
    const elle = await ch13Ac(u, 'BTCUSDT');
    const sinyal = await prisma.activeMission.update({ where: { id: (await ch13Ac(u, 'ETHUSDT')).id }, data: { source: 'MISSION', missionLocked: true } });
    mockedQuoted.mockImplementation(async (s: string) => ({ price: new Decimal(101), source: s === 'ETHUSDT' ? 'FALLBACK' : 'PROXY' }));
    expect(await setStrategyMode(u, 'MISSION_FOLLOW')).toMatchObject({ strategyMode: 'BARBELL', closedCount: 1, stillOpen: [{ id: sinyal.id, symbol: 'ETHUSDT' }] });
    expect((await satir(elle.id)).status).toBe('CLOSED');
    chFiyat(101);
    expect(await setStrategyMode(u, 'MISSION_FOLLOW')).toMatchObject({ strategyMode: 'MISSION_FOLLOW', closedCount: 1, stillOpen: [] });
    expect((await satir(sinyal.id)).status).toBe('CLOSED');

    const u2 = await oyuncu();
    await ch13Ac(u2, 'BTCUSDT');
    await prisma.activeMission.update({ where: { id: (await ch13Ac(u2, 'ETHUSDT')).id }, data: { source: 'MISSION', missionLocked: true } });
    chFiyat(101);
    expect(await setStrategyMode(u2, 'MISSION_FOLLOW')).toMatchObject({ strategyMode: 'MISSION_FOLLOW', closedCount: 2, stillOpen: [] });
  });

  it('B7 · BARBELL isteğinin cevabı eski şekil (yeni alan yok); eski alanlar aynen', async () => {
    const u = await oyuncu();
    await prisma.memoryCore.update({ where: { userId: u }, data: { strategyMode: 'MISSION_FOLLOW' } });
    const r = await setStrategyMode(u, 'BARBELL');
    expect(r.strategyMode).toBe('BARBELL');
    expect(typeof r.id).toBe('string');
    expect('stillOpen' in r).toBe(false);
    expect('closedCount' in r).toBe(false);
  });
});

describe('X294 · uç: PATCH /memory-cores/strategy-mode', () => {
  function uygulama(uid: string) {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      (req as unknown as { user: { uid: string } }).user = { uid };
      next();
    });
    app.use('/memory-cores', memoryCoreRouter);
    app.use(errorMiddleware);
    return app;
  }

  it('U1 · fiyat yokken 200 `{ data }`: strategyMode BARBELL + stillOpen + closedCount; eski alanlar (id, strategyMode) aynen; fiyat dönünce MISSION_FOLLOW', async () => {
    const u = await oyuncu();
    const sk = await skAc(u);
    fiyatYok();
    const app = uygulama(u);
    const r = await request(app).patch('/memory-cores/strategy-mode').send({ mode: 'MISSION_FOLLOW' });
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ strategyMode: 'BARBELL', closedCount: 0, stillOpen: [{ id: sk.id, symbol: sk.symbol }] });
    expect(typeof r.body.data.id).toBe('string');
    expect(r.body.data.userId).toBe(u);
    tikler.set('BTC', { price: 100, at: Date.now() });
    const r2 = await request(app).patch('/memory-cores/strategy-mode').send({ mode: 'MISSION_FOLLOW' });
    expect([r2.status, r2.body.data.strategyMode, r2.body.data.closedCount, r2.body.data.stillOpen]).toEqual([200, 'MISSION_FOLLOW', 1, []]);
  });
});
