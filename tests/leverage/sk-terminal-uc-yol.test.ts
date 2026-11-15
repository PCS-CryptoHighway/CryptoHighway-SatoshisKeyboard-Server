/**
 * SK_1 ↔ 1.3 yolları — dağıtım + üç yol filtresi (M1-D S1-c, 2026-09-27; not §4.1 · §4.4 · §7.3)
 *
 * Tek defter (h.30): SK terminalinin pozisyonu `ActiveMission` satırıdır ve
 * 1.3'ün yolları onu GÖRÜR. Hiçbir 1.3 yolu CH_13 formülünü (`calculatePnL`,
 * teminat + PnL iadesi, harvest) SK_1 satırına uygulamamalı — uygularsa
 * ücretsiz çıkış ya da yoktan para olur.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  Y1 — watcher DAĞITIMI: aynı `{BTC: 89}` tikinde CH_13 satırı bugünkü yoldan
 *       likide olur (`closeActiveMission`), SK_1 satırı gözcüde SL ile kapanır
 *       (`SK_POSITION_CLOSE`, `closeActiveMission` ona HİÇ çağrılmaz); SK_1
 *       watcher'ın CH_13 haritasına girmez.
 *  Y2 — watcher OFFLINE: `meta.ts` 6 s eski olay SK_1'i tetiklemez.
 *  Y3 — watcher pub/sub: SK_1 CREATED olayı gözcüye gider (DB'den okunur).
 *  Y4 — "hepsini kapat": SK_1'i SK formülüyle (kural ödemesi, imzalı kayıt),
 *       CH_13'ü bugünkü toplu yoldan kapatır · SK tiki yoksa SK_1 AÇIK kalır.
 *  Y5 — harvest (ve önizleme) SK_1'e dokunmaz; CH_13 hasadı sürer.
 *  Y6 — `activeMission.worker` SK_1'i atlar (boot yüklemesi + pub/sub).
 *  Y7 — Classic tekli kapanış SK_1'i SK formülüyle kapatır · tik yoksa 503
 *       açık kalır · tetik sebebiyle çağrı 409.
 *  Y8 — FALLBACK/proxy fiyat SK açılışına girmez (FK6JTC1W): tik yoksa 409.
 */
process.env.LIQUIDATION_OBSERVE_ONLY_MS = '0';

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

import { ActiveMission } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import { publisher, subscriber } from '../../src/core/config/redis';
import * as activeMissionService from '../../src/features/leverage/activeMission/activeMission.service';
import {
  closeActiveMission,
  closeAllActiveMissions,
  harvestOpenProfits,
  previewHarvestOpenProfits,
} from '../../src/features/leverage/activeMission/activeMission.service';
import { __resetObserveWindowForTests } from '../../src/features/leverage/activeMission/liquidation.safety';
import { liquidationWatcher, startLiquidationWatcher } from '../../src/features/leverage/activeMission/liquidation.watcher';
import { getQuotedPrice } from '../../src/features/leverage/data-provider/grid-feed.service';
import { remapSideForClient } from '../../src/features/leverage/sanitize-side';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { closePosition } from '../../src/features/sk-piyasa/perps.rules';
import { kapanisOdemesiAsagiP1x } from '../../src/features/sk-terminal/p1x';
import { satirdanPozisyon } from '../../src/features/sk-terminal/terminal.adapter';
import { terminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { terminalGozcusu } from '../../src/features/sk-terminal/terminal.gozcu';
import { pozisyonAc } from '../../src/features/sk-terminal/terminal.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { ActiveMissionWorker } from '../../src/workers/activeMission.worker';
import { resetDatabase } from '../utils/resetDatabase';

const mockedQuoted = getQuotedPrice as jest.Mock;
const mockedSubscribe = subscriber.subscribe as unknown as jest.Mock;
const handlers = new Map<string, (raw: string) => unknown>();

const fiyatOlayi = (prices: Record<string, number>, ts = Date.now()) =>
  JSON.stringify({ version: 'v1', type: 'MARKET_PRICE_UPDATE', payload: { prices }, meta: { ts: new Date(ts).toISOString(), source: 'test' } });

let seq = 0;
async function oyuncu(): Promise<string> {
  const id = `sk_ucyol_${process.pid}_${String(++seq).padStart(3, '0')}`;
  await prisma.user.create({
    data: {
      id, username: id.slice(-20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id); // MAIN 3.000 P1X = 30 $
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 5, 0, 'EARNED', 'UNKNOWN'));
  return id;
}

async function skAc(uid: string, t: { sl?: number; tp?: number } = {}, side: 'long' | 'short' = 'long') {
  tikler.set('BTC', { price: 100, at: Date.now() });
  const { dto } = await pozisyonAc(uid, { marketId: 'BTC', side, margin: 10, mode: 'fun', clientKey: `open-${uid}-${++seq}`, ...t }, terminalFiyatKaynagi());
  return prisma.activeMission.findUniqueOrThrow({ where: { id: dto.id } });
}

/** CH_13: 10×, giriş 100, teminat 100 P1X ⇒ likidasyon 90 (watcher testiyle aynı satır). */
function ch13Ac(userId: string, symbol = 'BTCUSDT', side: 'ATTACK' | 'REINFORCE' = 'REINFORCE') {
  return prisma.activeMission.create({
    data: {
      userId, symbol, side, powerMultiplier: 10, deploymentIndex: new Decimal(100), energyP1x: new Decimal(1_000),
      baseEnergy: new Decimal(100), status: 'OPEN', mode: 'MARKET', source: 'MARKETPLACE',
    },
  });
}

const satir = (id: string) => prisma.activeMission.findUniqueOrThrow({ where: { id } });
const skKapanis = (id: string) => prisma.economyMutation.findUnique({ where: { idempotencyKey: `sk-pos-close:${id}` } });

async function kapanmasiniBekle(id: string, tur = 80) {
  for (let i = 0; i < tur; i++) {
    const r = await satir(id);
    if (r.status === 'CLOSED') return r;
    await new Promise((r2) => setTimeout(r2, 25));
  }
  return satir(id);
}

async function bekleVeOku(id: string, ms = 300) {
  await new Promise((r) => setTimeout(r, ms));
  return satir(id);
}

/** X263 (KARAR 160 a): ödeme cent'e AŞAĞI; eskiden `Math.round` (en yakın). ±1 tolerans yalnız saat farkı (borç). */
async function beklenenOdeme(r: ActiveMission, price: number, now: number) {
  return kapanisOdemesiAsagiP1x(closePosition(satirdanPozisyon(r), price, now, 'manual').payout);
}

beforeAll(async () => {
  await resetDatabase();
  const game = await prisma.game.create({
    data: { name: 'gsku', slug: 'gsku', description: 'uc yol test', status: 'ACTIVE', icon: '', gameCode: 'GSKU' },
  });
  await prisma.item.create({
    data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'uc yol test', imageUrl: '', status: 'ACTIVE' },
  });
  __resetObserveWindowForTests();
  await startLiquidationWatcher();
  for (const c of mockedSubscribe.mock.calls) handlers.set(c[0] as string, c[1] as (raw: string) => unknown);
}, 120_000);

beforeEach(() => {
  tikler.clear();
  mockedQuoted.mockReset();
});

afterAll(async () => {
  terminalGozcusu.durdur();
  delete process.env.LIQUIDATION_OBSERVE_ONLY_MS;
  await prisma.$disconnect();
});

const fiyatVer = (prices: Record<string, number>, ts?: number) => handlers.get('market:price_update')!(fiyatOlayi(prices, ts));
const tazele = () => (liquidationWatcher as unknown as { loadOpenMissions: () => Promise<void> }).loadOpenMissions();
const chHaritasi = () => (liquidationWatcher as unknown as { byBase: Map<string, ActiveMission[]> }).byBase;

describe('Y1–Y3 — liquidation.watcher rulesVersion dağıtımı', () => {
  it('Y1 aynı tikte: CH_13 bugünkü yoldan likide, SK_1 gözcüde SL; closeActiveMission SK_1\'e çağrılmaz', async () => {
    const u = await oyuncu();
    const ch = await ch13Ac(u);
    const sk = await skAc(u, { sl: 95 });
    await tazele();
    const chIdleri = [...chHaritasi().values()].flat().map((p) => p.id);
    expect(chIdleri).toContain(ch.id);
    expect(chIdleri).not.toContain(sk.id);
    expect(terminalGozcusu.izlenenPozisyon(sk.id)).toBeDefined();

    const spy = jest.spyOn(activeMissionService, 'closeActiveMission');
    await fiyatVer({ BTC: 89 });
    const chS = await kapanmasiniBekle(ch.id);
    const skS = await kapanmasiniBekle(sk.id);
    expect(chS.closeReason).toBe('LIQUIDATION');
    expect(skS.closeReason).toBe('STOP_LOSS');
    expect(await skKapanis(sk.id)).not.toBeNull();
    expect(spy.mock.calls.some((c) => (c[0] as { positionId?: string }).positionId === sk.id)).toBe(false);
    spy.mockRestore();
  });

  it('Y2 meta.ts 6 s eski: SK_1 tetiklenmez (OFFLINE), taze olayda kapanır', async () => {
    const u = await oyuncu();
    const sk = await skAc(u, { sl: 95 });
    await tazele();
    await fiyatVer({ BTC: 80 }, Date.now() - 6_000);
    expect((await bekleVeOku(sk.id)).status).toBe('OPEN');
    await fiyatVer({ BTC: 80 });
    expect((await kapanmasiniBekle(sk.id)).closeReason).toBe('STOP_LOSS');
  });

  it('Y3 pub/sub CREATED: SK_1 gözcüye gider, CH_13 haritasına girmez', async () => {
    const u = await oyuncu();
    const sk = await skAc(u, { sl: 95 });
    terminalGozcusu.cikar(sk.id);
    const olay = JSON.stringify({ version: 'v1', type: 'CREATED', payload: remapSideForClient(sk as unknown as Record<string, unknown>), meta: { ts: new Date().toISOString() } });
    handlers.get('activeMissions:change')!(olay);
    for (let i = 0; i < 40 && !terminalGozcusu.izlenenPozisyon(sk.id); i++) await new Promise((r) => setTimeout(r, 25));
    expect(terminalGozcusu.izlenenPozisyon(sk.id)?.sl).toBe(95);
    expect([...chHaritasi().values()].flat().map((p) => p.id)).not.toContain(sk.id);
  });
});

describe('Y4 — "hepsini kapat" kural sürümüne göre kapatır', () => {
  it('SK_1 SK formülüyle (kural ödemesi, SK_POSITION_CLOSE), CH_13 toplu yoldan', async () => {
    const u = await oyuncu();
    const ch = await ch13Ac(u, 'BTCUSDT');
    const sk = await skAc(u);
    mockedQuoted.mockResolvedValue({ price: new Decimal(101), source: 'PROXY' });
    const now = Date.now();
    tikler.set('BTC', { price: 101, at: now });
    const beklenen = await beklenenOdeme(sk, 101, now);

    const kapanan = await closeAllActiveMissions(u, undefined, 'MARKETPLACE');
    expect(kapanan.map((k) => k.id).sort()).toEqual([ch.id, sk.id].sort());

    const s = await satir(sk.id);
    expect(s.status).toBe('CLOSED');
    expect(s.closeReason).toBe('MANUAL');
    expect(Math.abs(Number(s.payoutP1x) - beklenen)).toBeLessThanOrEqual(1); // saat farkı: borç ≤ 1 cent
    expect(Number((await skKapanis(sk.id))!.deltaP1x)).toBe(Number(s.payoutP1x));
    expect(s.closeClientKey).toBeNull();
    expect((await satir(ch.id)).status).toBe('CLOSED');
  });

  it('SK tiki yoksa SK_1 AÇIK kalır (yedek fiyat yok), CH_13 kapanır', async () => {
    const u = await oyuncu();
    const ch = await ch13Ac(u, 'BTCUSDT');
    const sk = await skAc(u);
    tikler.clear();
    mockedQuoted.mockResolvedValue({ price: new Decimal(101), source: 'PROXY' });
    const kapanan = await closeAllActiveMissions(u, undefined, 'MARKETPLACE');
    expect(kapanan.map((k) => k.id)).toEqual([ch.id]);
    expect((await satir(sk.id)).status).toBe('OPEN');
    expect(await skKapanis(sk.id)).toBeNull();
  });

  it('CH_13 toplu yolu SK_1 satırını REDDEDER (savunma)', async () => {
    const u = await oyuncu();
    const sk = await skAc(u);
    mockedQuoted.mockResolvedValue({ price: new Decimal(101), source: 'PROXY' });
    const err = jest.spyOn(logger, 'error');
    expect(await activeMissionService.processBulkClose(u, [sk], 'CLOSE_ALL')).toEqual([]);
    expect((await satir(sk.id)).status).toBe('OPEN');
    expect(err.mock.calls.some((c) => String((c as unknown[])[0]).startsWith('bulkClose.sk1_rejected'))).toBe(true);
    err.mockRestore();
  });
});

describe('Y5 — harvest SK_1\'e dokunmaz', () => {
  it('kârdaki SK_1 hasat edilmez, önizlemede sayılmaz; CH_13 hasadı sürer', async () => {
    const u = await oyuncu();
    const ch = await ch13Ac(u, 'BTCUSDT');
    const sk = await skAc(u);
    // Grid fiyatı 120: CH_13 formülüyle İKİSİ de kârda görünür.
    mockedQuoted.mockResolvedValue({ price: new Decimal(120), source: 'PROXY' });
    const on = await previewHarvestOpenProfits(u);
    expect(on.harvested).toBe(1);
    const h = await harvestOpenProfits(u);
    expect(h.harvested).toBe(1);
    expect((await satir(sk.id)).actioned).toBe(false);
    expect(Number((await satir(sk.id)).settledP1x)).toBe(0);
    expect((await satir(ch.id)).actioned).toBe(true);
  });
});

describe('Y6 — activeMission.worker SK_1\'i atlar', () => {
  it('boot yüklemesi ve pub/sub upsert SK_1\'i haritaya almaz', async () => {
    const u = await oyuncu();
    const ch = await ch13Ac(u, 'BTCUSDT');
    const sk = await skAc(u);
    const w = new ActiveMissionWorker({ prisma, logger, publisher, subscriber }) as unknown as {
      loadOpenMissions: () => Promise<string[]>;
      upsertInCache: (p: unknown) => void;
      openMissions: Map<string, ActiveMission[]>;
    };
    await w.loadOpenMissions();
    const idler = () => [...w.openMissions.values()].flat().map((p) => p.id);
    expect(idler()).toContain(ch.id);
    expect(idler()).not.toContain(sk.id);
    w.upsertInCache(JSON.parse(JSON.stringify(remapSideForClient(sk as unknown as Record<string, unknown>))));
    expect(idler()).not.toContain(sk.id);
  });
});

describe('Y7 — Classic tekli kapanış', () => {
  it('SK_1 SK formülüyle kapanır (SK_POSITION_CLOSE; CH_13 iadesi yok)', async () => {
    const u = await oyuncu();
    const sk = await skAc(u);
    const now = Date.now();
    tikler.set('BTC', { price: 102, at: now });
    const beklenen = await beklenenOdeme(sk, 102, now);
    const k = await closeActiveMission({ positionId: sk.id, userId: u, closeReason: 'MANUAL' });
    expect(k?.status).toBe('CLOSED');
    const s = await satir(sk.id);
    expect(Math.abs(Number(s.payoutP1x) - beklenen)).toBeLessThanOrEqual(1);
    expect(await skKapanis(sk.id)).not.toBeNull();
    expect(await prisma.memoryCoreTransaction.count({ where: { referenceId: sk.id, referenceType: 'ACTIVE_MISSION_CLOSE' } })).toBe(0);
  });

  it('tik yoksa 503 PRICE_FEED_UNAVAILABLE, pozisyon açık; tetik sebebiyle çağrı 409', async () => {
    const u = await oyuncu();
    const sk = await skAc(u);
    tikler.clear();
    await expect(closeActiveMission({ positionId: sk.id, userId: u, closeReason: 'MANUAL' })).rejects.toMatchObject({
      statusCode: 503,
      code: 'PRICE_FEED_UNAVAILABLE',
    });
    await expect(closeActiveMission({ positionId: sk.id, userId: u, closeReason: 'LIQUIDATION', closePrice: '1' })).rejects.toMatchObject({
      statusCode: 409,
      code: 'RULES_VERSION_MISMATCH',
    });
    expect((await satir(sk.id)).status).toBe('OPEN');
  });
});

describe('Y8 — FALLBACK/proxy fiyat SK açılışına girmez (FK6JTC1W)', () => {
  it('tik yok, grid fiyatı var: 409 PRICE_OFFLINE, satır yok', async () => {
    const u = await oyuncu();
    tikler.clear();
    mockedQuoted.mockResolvedValue({ price: new Decimal(50_000), source: 'FALLBACK' });
    await expect(
      pozisyonAc(u, { marketId: 'BTC', side: 'long', margin: 10, mode: 'fun', clientKey: `open-fb-${u}` }, terminalFiyatKaynagi()),
    ).rejects.toMatchObject({ statusCode: 409, code: 'PRICE_OFFLINE' });
    expect(await prisma.activeMission.count({ where: { userId: u } })).toBe(0);
    expect(mockedQuoted).not.toHaveBeenCalled();
  });
});
