/**
 * Classic/Pro açılışı SK_1 kuralıyla (S1-h30, 2026-10-01; plan §0.4 h.30 ·
 * `M1D-MIMARI-NOTU.md` §3.2 · §3.5 · §4.4 · §7.3)
 *
 * h.30: tek defter + tek kural seti. Classic'in `/processing-queue`'su da YENİ
 * pozisyonu SK_1 yazar (%0,1 ücret, trailing, harvest yok); kaldıraç kaynağı
 * bugünkü klavye (`keyboardLevel + 1`). Açık CH_13 satırları eski formülle
 * kapanır (expand-contract). 1.3 istemcisinin cevabı aynı şekildedir.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  K1  MARKET BTC → SK_1: kaynak MARKETPLACE · skMode null · klavye 4 ⇒ 5× ·
 *      ücret 10 bps (kural fonksiyonuyla birebir) · giriş = tik × (1 + kayma) ·
 *      teminat MAIN'den `sk-pos-open:<id>` ile · rezerv YOK · grid okunmaz.
 *  K2  trailing: alan satıra ve emre yazılır, çapa = giriş · aralık dışı 422 ·
 *      CH_13 pazarında (PAXG) trailing 422 · gövde `.strict()` kalır.
 *  K3  canlı tik yoksa 503, para/satır yok.
 *  K4  doğarken likit pozisyon AÇILMAZ: 422 MARGIN_TOO_SMALL + `maxLeverage`
 *      (sınır: maxLeverage açılır, +1 açılmaz).
 *  K5  dar istisna: PAXG CH_13 (rezerv yolu) · istisna listesi TAM {PAXG} ·
 *      sunucu içi MISSION emri CH_13.
 *  K6  LIMIT: oluşturma rezerv + trailPct; dolum canlı tikle SK_1, rezerv
 *      serbest, teminat bir kez düşer, CREATED yayını · tik yoksa dolmaz.
 *  K7  üç yol (Classic kaynaklı SK_1): close-all SK formülü · harvest +
 *      önizleme dokunmaz · activeMission.worker atlar · watcher → gözcü,
 *      trailing kapanışı.
 *  K8  açık CH_13 satırı ESKİ formülle kapanır (ücret 0, `calculatePnL` iadesi,
 *      SK mutasyonu yok) — yeni açılış aynı oyuncuda SK_1.
 *  K9  terminalin "klavye başına tek açık" kuralı Classic SK_1 satırını saymaz.
 *  K10 1.3 cevabı geriye uyumlu: SK_1 ve CH_13 emir cevabı aynı anahtar kümesi;
 *      h30'un tek yeni anahtarı `trailPct` (X393 sonrası + istemci adları, yalnız ekleme).
 *  K11 Classic listesi: SK_1 satırında `pnlUsd` NET (SK formülü, canlı tik),
 *      `liquidationPrice` SK formülü; Classic TP/SL bandı SK likidasyonunu
 *      geçen stopu reddeder (CH_13 bandı kabul ederdi).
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

import { ActiveMission, Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import { publisher, subscriber } from '../../src/core/config/redis';
import {
  addOrder,
  closeActiveMission,
  closeAllActiveMissions,
  harvestOpenProfits,
  previewHarvestOpenProfits,
} from '../../src/features/leverage/activeMission/activeMission.service';
import { getPositionsHandler } from '../../src/features/leverage/activeMission/activeMission.controller';
import { parseUpdateTpSlBody } from '../../src/features/leverage/activeMission/activeMission.schema';
import { __resetObserveWindowForTests } from '../../src/features/leverage/activeMission/liquidation.safety';
import { liquidationWatcher, startLiquidationWatcher } from '../../src/features/leverage/activeMission/liquidation.watcher';
import { getQuotedPrice } from '../../src/features/leverage/data-provider/grid-feed.service';
import { createOrderHandler } from '../../src/features/leverage/deployment/deployment.controller';
import { createOrder } from '../../src/features/leverage/deployment/deployment.service';
import { remapSideForClient } from '../../src/features/leverage/sanitize-side';
import { MARKET_BY_ID } from '../../src/features/sk-cekirdek/sk.config';
import { closePosition, markPosition, openPosition } from '../../src/features/sk-piyasa/perps.rules';
import { kapanisOdemesiAsagiP1x } from '../../src/features/sk-terminal/p1x';
import { satirdanPozisyon } from '../../src/features/sk-terminal/terminal.adapter';
import { terminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { terminalGozcusu } from '../../src/features/sk-terminal/terminal.gozcu';
import { KLASIK_CH13_ISTISNASI, klasikPazari } from '../../src/features/sk-terminal/terminal.klasik.pazar';
import { sk1LikidasyonFiyati } from '../../src/features/sk-terminal/terminal.klasik.rules';
import { pozisyonAc } from '../../src/features/sk-terminal/terminal.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { calculatePnL } from '../../src/utils/p1xelScore';
import { ActiveMissionWorker } from '../../src/workers/activeMission.worker';
import { DeploymentWorker } from '../../src/workers/deployment.worker';
import { resetDatabase } from '../utils/resetDatabase';

const mockedQuoted = getQuotedPrice as jest.Mock;
const mockedPublish = publisher.publish as unknown as jest.Mock;
const mockedSubscribe = subscriber.subscribe as unknown as jest.Mock;
const handlers = new Map<string, (raw: string) => unknown>();
const BTC = MARKET_BY_ID.BTC;

let seq = 0;
let kbItemId = '';

async function oyuncu(klavyeSeviyesi: number | null = 4, bakiye = 10_000): Promise<string> {
  const id = `h30_${process.pid}_${String(++seq).padStart(3, '0')}`;
  await prisma.user.create({
    data: {
      id, username: id.slice(-20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  const core = await prisma.memoryCore.create({ data: { userId: id, p1xBalance: bakiye, strategyMode: 'BARBELL' } });
  await prisma.memoryCorePoolBalance.create({ data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: bakiye, p1xReserved: 0 } });
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 5, 0, 'EARNED', 'UNKNOWN'));
  if (klavyeSeviyesi != null) {
    const ui = await prisma.userItem.create({ data: { userId: id, itemId: kbItemId, level: klavyeSeviyesi, quantity: 1 } });
    await prisma.userItemEquipment.create({ data: { userId: id, userItemId: ui.id, gameSlug: 'crypto', slot: 0 } });
  }
  return id;
}

async function havuz(userId: string) {
  const core = await prisma.memoryCore.findUniqueOrThrow({ where: { userId }, include: { poolBalances: true } });
  const main = core.poolBalances.find((p) => p.pool === 'MAIN')!;
  return { balance: Number(main.p1xBalance), reserved: Number(main.p1xReserved) };
}

/** iOS LongShortSheet'in gövdesi (controller'dan geçmiş komut biçimi). */
const emir = (userId: string, patch: Record<string, unknown> = {}) => ({
  userId,
  symbol: 'BTCUSDT',
  side: 'REINFORCE',
  type: 'MARKET',
  mode: 'MARKET',
  baseEnergy: '1000',
  source: 'MARKETPLACE',
  ...patch,
});

const tikVer = (price: number, sym = 'BTC') => tikler.set(sym, { price, at: Date.now() });
const satir = (id: string) => prisma.activeMission.findUniqueOrThrow({ where: { id } });
const tekSatir = (userId: string) => prisma.activeMission.findFirstOrThrow({ where: { userId }, orderBy: { openedAt: 'desc' } });
const mutasyon = (key: string) => prisma.economyMutation.findUnique({ where: { idempotencyKey: key } });

async function klasikAc(userId: string, patch: Record<string, unknown> = {}, price = 100) {
  tikVer(price);
  await createOrder(emir(userId, patch));
  return tekSatir(userId);
}

/** CH_13: 10×, giriş 100, teminat 100 P1X (watcher/üç yol testleriyle aynı satır). */
function ch13Ac(userId: string, symbol = 'BTCUSDT') {
  return prisma.activeMission.create({
    data: {
      userId, symbol, side: 'REINFORCE', powerMultiplier: 10, deploymentIndex: new Decimal(100), energyP1x: new Decimal(1_000),
      baseEnergy: new Decimal(100), status: 'OPEN', mode: 'MARKET', source: 'MARKETPLACE',
    },
  });
}

function resYakala() {
  const out: { status?: number; body?: Record<string, unknown> } = {};
  const res = {
    status(c: number) {
      out.status = c;
      return this;
    },
    json(b: Record<string, unknown>) {
      out.body = b;
      return this;
    },
  };
  return { out, res: res as never };
}

async function kapanmasiniBekle(id: string, tur = 80) {
  for (let i = 0; i < tur; i++) {
    const r = await satir(id);
    if (r.status === 'CLOSED') return r;
    await new Promise((r2) => setTimeout(r2, 25));
  }
  return satir(id);
}

beforeAll(async () => {
  await resetDatabase();
  const game = await prisma.game.create({
    data: { name: 'gh30', slug: 'gh30', description: 'h30 test', status: 'ACTIVE', icon: '', gameCode: 'GH30' },
  });
  await prisma.item.create({
    data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'h30 test', imageUrl: '', status: 'ACTIVE' },
  });
  const kb = await prisma.item.create({
    data: { name: 'KB h30', itemCode: 'KEYBOARD', consumable: false, description: 'h30 klavye', imageUrl: '', status: 'ACTIVE' },
  });
  kbItemId = kb.id;
  __resetObserveWindowForTests();
  await startLiquidationWatcher();
  for (const c of mockedSubscribe.mock.calls) handlers.set(c[0] as string, c[1] as (raw: string) => unknown);
}, 120_000);

beforeEach(() => {
  tikler.clear();
  mockedQuoted.mockReset();
  mockedPublish.mockClear();
});

afterAll(async () => {
  terminalGozcusu.durdur();
  delete process.env.LIQUIDATION_OBSERVE_ONLY_MS;
  await prisma.$disconnect();
});

// ─────────────────────────────────────────────────────────────────────────────
describe('K1 — MARKET BTC Classic açılışı SK_1 doğar', () => {
  it('kural, kaldıraç kaynağı, ücret ve para yolu', async () => {
    const u = await oyuncu(4);
    tikVer(100);
    const order = await createOrder(emir(u));
    const r = await tekSatir(u);

    expect(r.rulesVersion).toBe('SK_1');
    expect(r.source).toBe('MARKETPLACE');
    expect(r.skMode).toBeNull();
    expect(r.keyboardRef).toBeNull();
    expect(r.orderId).toBe(order.id);
    expect(r.symbol).toBe('BTC');
    expect(r.powerMultiplier).toBe(5); // keyboardLevel 4 + 1
    expect(r.keyboardLevel).toBe(4);
    expect(r.fee).toBe(0);
    expect(r.feeSnapshot).toMatchObject({ openFeeBps: 10, closeFeeBps: 10 });

    // Ücret ve maliyetler kural fonksiyonuyla BİREBİR (10 $ × 5 = 50 $ boyut).
    const beklenen = openPosition({ id: r.id, market: BTC, side: 'long', margin: 10, leverage: 5, markPrice: 100, now: 0, keyboardId: 'x' });
    expect(Number(r.costOpenP1x)).toBeCloseTo(beklenen.openFee * 100, 6);
    expect(Number(r.costOpenP1x)).toBeCloseTo(50 * 0.001 * 100, 6); // %0,1
    expect(Number(r.collateralP1x)).toBeCloseTo(beklenen.collateral * 100, 6);
    expect(Number(r.deploymentIndex)).toBeCloseTo(beklenen.entryPrice, 6);
    expect(Number(r.energyP1x)).toBe(5_000);
    expect(Number(r.baseEnergy)).toBe(1_000);

    // Para: MAIN'den bir kez, SK önekiyle; rezerv yok.
    expect(await havuz(u)).toEqual({ balance: 9_000, reserved: 0 });
    expect(Number((await mutasyon(`sk-pos-open:${r.id}`))!.deltaP1x)).toBe(-1_000);
    expect(await prisma.memoryCoreTransaction.count({ where: { referenceType: 'LEVERAGE_ORDER_CREATE', memoryCore: { userId: u } } })).toBe(0);

    expect(order.status).toBe('FILLED');
    expect(Number(order.filledPrice)).toBeCloseTo(beklenen.entryPrice, 6);
    expect(mockedQuoted).not.toHaveBeenCalled(); // FK6JTC1W: grid yolu SK açılışına girmez

    // Yayın: watcher/gözcü SK_1'i bu olaydan alır.
    const olay = mockedPublish.mock.calls.find((c) => c[0] === 'activeMissions:change');
    expect(JSON.parse(olay![1] as string)).toMatchObject({ type: 'CREATED', payload: { id: r.id, rulesVersion: 'SK_1' } });
  });

  it('ETH ve SOL da SK_1; yön ATTACK = short', async () => {
    const u = await oyuncu(0);
    tikVer(2_000, 'ETH');
    await createOrder(emir(u, { symbol: 'ETHUSD', side: 'ATTACK', baseEnergy: '500' })); // Barbell tavanı 1.000
    const e = await tekSatir(u);
    expect([e.rulesVersion, e.symbol, satirdanPozisyon(e).side]).toEqual(['SK_1', 'ETH', 'short']);
    expect(e.powerMultiplier).toBe(1);
    tikVer(150, 'SOL');
    await createOrder(emir(u, { symbol: 'SOLUSDT', baseEnergy: '400' }));
    expect((await tekSatir(u)).symbol).toBe('SOL');
  });
});

describe('K2 — trailing alanı (LongShortSheet, add-only)', () => {
  it('satıra ve emre yazılır; çapa = giriş', async () => {
    const u = await oyuncu(4);
    tikVer(100);
    const order = await createOrder(emir(u, { trailPct: 2 }));
    const r = await tekSatir(u);
    expect(Number(r.trailPct)).toBe(2);
    expect(Number(r.trailAnchor)).toBeCloseTo(Number(r.deploymentIndex), 6);
    expect(Number((await prisma.deployment.findUniqueOrThrow({ where: { id: order.id } })).trailPct)).toBe(2);
  });

  it('istemci float\'ı sütun ölçeğine (6 hane) normalleşir: emir = satır = sunucunun kullandığı sayı (DENETIM-FLOAT C)', async () => {
    const u = await oyuncu(4);
    tikVer(100);
    const order = await createOrder(emir(u, { trailPct: 1.23456789 }));
    const r = await tekSatir(u);
    expect(r.trailPct?.toString()).toBe('1.234568');
    expect((await prisma.deployment.findUniqueOrThrow({ where: { id: order.id } })).trailPct?.toString()).toBe('1.234568');
  });

  // 0.0000004: 6 haneye 0 olur → (0, 100) dışında. Normalleşme olmadan açılış bellekteki
  // 4e-7'yi kabul edip satıra 0.000000 trailing yazıyordu.
  it.each([0, 100, -1, 150, 0.0000004])('trailPct %p → 422 TRIGGER_INVALID, para oynamaz', async (t) => {
    const u = await oyuncu(4);
    tikVer(100);
    await expect(createOrder(emir(u, { trailPct: t }))).rejects.toMatchObject({ statusCode: 422, code: 'TRIGGER_INVALID', details: { field: 'trailPct' } });
    expect(await havuz(u)).toEqual({ balance: 10_000, reserved: 0 });
    expect(await prisma.deployment.count({ where: { userId: u } })).toBe(0);
  });

  it('CH_13 pazarında (PAXG) trailing 422 — CH_13 kuralında trailing yok', async () => {
    const u = await oyuncu(4);
    mockedQuoted.mockResolvedValue({ price: new Decimal(2_000), source: 'PROXY' });
    await expect(createOrder(emir(u, { symbol: 'PAXGUSDT', trailPct: 2 }))).rejects.toMatchObject({ statusCode: 422, code: 'TRIGGER_INVALID' });
    expect(await havuz(u)).toEqual({ balance: 10_000, reserved: 0 });
  });

  it('HTTP gövdesi: trailPct kabul, bilinmeyen alan yine 400 (strict)', async () => {
    const u = await oyuncu(4);
    tikVer(100);
    const ok = resYakala();
    const next = jest.fn();
    await createOrderHandler({ user: { uid: u }, body: { symbol: 'BTCUSDT', side: 'REINFORCE', type: 'MARKET', mode: 'MARKET', baseEnergy: '1000', trailPct: 1.5 }, headers: {} } as never, ok.res, next);
    expect(next).not.toHaveBeenCalled();
    expect(ok.out.status).toBe(201);
    expect(Number((await tekSatir(u)).trailPct)).toBe(1.5);

    const kotu = resYakala();
    const next2 = jest.fn();
    await createOrderHandler({ user: { uid: u }, body: { symbol: 'BTCUSDT', side: 'REINFORCE', type: 'MARKET', mode: 'MARKET', baseEnergy: '1000', tp: 120 }, headers: {} } as never, kotu.res, next2);
    expect(next2).toHaveBeenCalled();
    expect(kotu.out.status).toBeUndefined();
  });
});

describe('K3 — canlı tik yoksa açılmaz', () => {
  it('503 PRICE_FEED_UNAVAILABLE, satır/para yok, grid okunmaz', async () => {
    const u = await oyuncu(4);
    tikler.set('BTC', { price: 100, at: Date.now() - 6_000 }); // 6 s eski = OFFLINE
    mockedQuoted.mockResolvedValue({ price: new Decimal(50_000), source: 'FALLBACK' });
    await expect(createOrder(emir(u))).rejects.toMatchObject({ statusCode: 503, code: 'PRICE_FEED_UNAVAILABLE' });
    expect(await prisma.activeMission.count({ where: { userId: u } })).toBe(0);
    expect(await prisma.deployment.count({ where: { userId: u } })).toBe(0);
    expect(await havuz(u)).toEqual({ balance: 10_000, reserved: 0 });
    expect(mockedQuoted).not.toHaveBeenCalled();
  });
});

describe('K4 — doğarken likit pozisyon açılmaz (ücret yumuşatılmaz)', () => {
  it('yüksek kaldıraç 422 MARGIN_TOO_SMALL + maxLeverage; sınır birebir', async () => {
    const u = await oyuncu(998); // 999×: %0,1 ücret tek başına teminatın %99,9'u
    tikVer(100);
    let detay: { maxLeverage?: number } = {};
    await createOrder(emir(u)).catch((e) => {
      expect(e).toMatchObject({ statusCode: 422, code: 'MARGIN_TOO_SMALL' });
      detay = e.details;
    });
    const azami = detay.maxLeverage!;
    expect(azami).toBeGreaterThanOrEqual(1);
    expect(azami).toBeLessThan(999);
    expect(await havuz(u)).toEqual({ balance: 10_000, reserved: 0 });
    expect(await prisma.deployment.count({ where: { userId: u } })).toBe(0);

    // Sınır: azami açılır, azami + 1 açılmaz (kaynak = iç `powerMultiplier`).
    const v = await oyuncu(null);
    tikVer(100);
    await expect(createOrder(emir(v, { powerMultiplier: azami + 1 }))).rejects.toMatchObject({ code: 'MARGIN_TOO_SMALL' });
    await createOrder(emir(v, { powerMultiplier: azami }));
    const r = await tekSatir(v);
    const p = satirdanPozisyon(r);
    expect(markPosition(p, 100, p.openedAt).equity).toBeGreaterThan(p.size * 0.002);
  });
});

describe('K5 — dar istisna (CH_13 kalan açılışlar)', () => {
  it('istisna listesi TAM {PAXG}; JUP Classic kapsamında değil', () => {
    expect([...KLASIK_CH13_ISTISNASI]).toEqual(['PAXG']);
    expect(klasikPazari('PAXGUSDT')).toBeNull();
    expect(klasikPazari('JUPUSDT')).toBeNull();
    expect(['BTCUSDT', 'BTCUSD', 'BTCP1X', 'ETHUSDT', 'SOLUSD'].map((s) => klasikPazari(s)?.id)).toEqual(['BTC', 'BTC', 'BTC', 'ETH', 'SOL']);
  });

  it('PAXG bugünkü CH_13 yolundan açılır (rezerv → çekim, ücret 0)', async () => {
    const u = await oyuncu(4);
    mockedQuoted.mockResolvedValue({ price: new Decimal(2_000), source: 'PROXY' });
    await createOrder(emir(u, { symbol: 'PAXGUSDT' }));
    const r = await tekSatir(u);
    expect([r.rulesVersion, r.symbol, Number(r.deploymentIndex)]).toEqual(['CH_13', 'PAXGUSDT', 2_000]);
    expect(r.costOpenP1x).toBeNull();
    expect(await havuz(u)).toEqual({ balance: 9_000, reserved: 0 });
  });

  it('sunucu içi MISSION emri CH_13 kalır (sinyal kapanışı CH_13 yolunda)', async () => {
    const u = await oyuncu(null);
    mockedQuoted.mockResolvedValue({ price: new Decimal(100), source: 'PROXY' });
    tikVer(100);
    await createOrder(emir(u, { source: 'MISSION', powerMultiplier: 3 }));
    const r = await tekSatir(u);
    expect([r.rulesVersion, r.source, r.symbol]).toEqual(['CH_13', 'MISSION', 'BTCUSDT']);
  });
});

describe('K6 — LIMIT emri: dolumda SK_1', () => {
  const isci = () =>
    new DeploymentWorker({
      prisma,
      logger,
      publisher,
      subscriber,
      createActiveMissionWithEvent: jest.fn(),
      terminalFiyat: terminalFiyatKaynagi(),
    }) as unknown as {
      started: boolean;
      loadPendingLimitOrders: () => Promise<string[]>;
      pollPrices: () => Promise<void>;
      createActiveMissionWithEvent: jest.Mock;
    };

  it('oluşturma rezerv + trailPct; dolum canlı tikle SK_1, rezerv serbest, teminat bir kez', async () => {
    const u = await oyuncu(4);
    tikVer(100);
    const order = await createOrder(emir(u, { type: 'LIMIT', price: '99', trailPct: 1.5, sideSemantics: 'V2' }));
    expect(order.status).toBe('PENDING');
    expect(Number(order.trailPct)).toBe(1.5);
    expect(await havuz(u)).toEqual({ balance: 9_000, reserved: 1_000 });
    expect(await prisma.activeMission.count({ where: { userId: u } })).toBe(0);

    const w = isci();
    w.started = true;
    await w.loadPendingLimitOrders();
    tikVer(100); // limitin üstü: dolmaz
    await w.pollPrices();
    expect((await prisma.deployment.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('PENDING');

    tikVer(98.5); // V2 long: mid ≤ limit ⇒ dolar
    await w.pollPrices();
    const d = await prisma.deployment.findUniqueOrThrow({ where: { id: order.id } });
    expect(d.status).toBe('FILLED');
    const r = await tekSatir(u);
    expect([r.rulesVersion, r.orderId, r.symbol, Number(r.trailPct)]).toEqual(['SK_1', order.id, 'BTC', 1.5]);
    const beklenen = openPosition({ id: r.id, market: BTC, side: 'long', margin: 10, leverage: 5, markPrice: 98.5, now: 0, keyboardId: 'x' });
    expect(Number(r.deploymentIndex)).toBeCloseTo(beklenen.entryPrice, 6);
    expect(Number(d.filledPrice)).toBeCloseTo(beklenen.entryPrice, 6);
    expect(Number(r.costOpenP1x)).toBeCloseTo(beklenen.openFee * 100, 6);
    expect(await havuz(u)).toEqual({ balance: 9_000, reserved: 0 });
    expect(Number((await mutasyon(`sk-pos-open:${r.id}`))!.deltaP1x)).toBe(-1_000);
    expect(w.createActiveMissionWithEvent).not.toHaveBeenCalled(); // CH_13 dolum yolu kullanılmadı
    const olay = mockedPublish.mock.calls.find((c) => c[0] === 'activeMissions:change');
    expect(JSON.parse(olay![1] as string)).toMatchObject({ type: 'CREATED', payload: { id: r.id, rulesVersion: 'SK_1' } });
    expect(mockedQuoted).not.toHaveBeenCalled();
  });

  it('canlı tik yoksa (grid FALLBACK olsa da) emir dolmaz', async () => {
    const u = await oyuncu(4);
    tikVer(100);
    const order = await createOrder(emir(u, { type: 'LIMIT', price: '99', sideSemantics: 'V2' }));
    const w = isci();
    w.started = true;
    await w.loadPendingLimitOrders();
    tikler.clear();
    mockedQuoted.mockResolvedValue({ price: new Decimal(50), source: 'PROXY' });
    await w.pollPrices();
    expect((await prisma.deployment.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('PENDING');
    expect(await prisma.activeMission.count({ where: { userId: u } })).toBe(0);
    expect(await havuz(u)).toEqual({ balance: 9_000, reserved: 1_000 });
  });

  it('dolumda reddedilecek LIMIT emri oluşturulmaz (doğarken likit, rezerv kilitlenmez)', async () => {
    const u = await oyuncu(998);
    await expect(createOrder(emir(u, { type: 'LIMIT', price: '99' }))).rejects.toMatchObject({ code: 'MARGIN_TOO_SMALL' });
    expect(await havuz(u)).toEqual({ balance: 10_000, reserved: 0 });
  });
});

describe('K7 — üç yol: Classic kaynaklı SK_1', () => {
  const tazele = () => (liquidationWatcher as unknown as { loadOpenMissions: () => Promise<void> }).loadOpenMissions();
  const chHaritasi = () => (liquidationWatcher as unknown as { byBase: Map<string, ActiveMission[]> }).byBase;
  const fiyatVer = (prices: Record<string, number>) =>
    handlers.get('market:price_update')!(
      JSON.stringify({ version: 'v1', type: 'MARKET_PRICE_UPDATE', payload: { prices }, meta: { ts: new Date().toISOString(), source: 'test' } }),
    );

  it('close-all: SK_1 SK formülüyle (SK_POSITION_CLOSE), CH_13 toplu yoldan', async () => {
    const u = await oyuncu(4);
    const sk = await klasikAc(u);
    const ch = await ch13Ac(u);
    const now = Date.now();
    tikler.set('BTC', { price: 103, at: now });
    mockedQuoted.mockResolvedValue({ price: new Decimal(103), source: 'PROXY' });
    // X263 (KARAR 160 a): ödeme cent'e AŞAĞI (eskiden Math.round); ±1 yalnız saat farkı.
    const beklenen = kapanisOdemesiAsagiP1x(closePosition(satirdanPozisyon(sk), 103, now, 'manual').payout);

    const kapanan = await closeAllActiveMissions(u, undefined, 'MARKETPLACE');
    expect(kapanan.map((k) => k.id).sort()).toEqual([sk.id, ch.id].sort());
    const s = await satir(sk.id);
    expect([s.status, s.closeReason]).toEqual(['CLOSED', 'MANUAL']);
    expect(Math.abs(Number(s.payoutP1x) - beklenen)).toBeLessThanOrEqual(1);
    expect(Number((await mutasyon(`sk-pos-close:${sk.id}`))!.deltaP1x)).toBe(Number(s.payoutP1x));
    expect(Number(s.costCloseP1x)).toBeGreaterThan(0); // kapanış ücreti alındı
    expect(await prisma.memoryCoreTransaction.count({ where: { referenceId: sk.id, referenceType: 'ACTIVE_MISSION_CLOSE' } })).toBe(0);
  });

  it('harvest ve önizleme Classic SK_1\'e dokunmaz; CH_13 hasadı sürer', async () => {
    const u = await oyuncu(4);
    const sk = await klasikAc(u);
    const ch = await ch13Ac(u);
    mockedQuoted.mockResolvedValue({ price: new Decimal(130), source: 'PROXY' }); // CH_13 formülüyle ikisi de kârda görünür
    expect((await previewHarvestOpenProfits(u)).harvested).toBe(1);
    expect((await harvestOpenProfits(u)).harvested).toBe(1);
    const s = await satir(sk.id);
    expect([s.actioned, Number(s.settledP1x), s.status]).toEqual([false, 0, 'OPEN']);
    expect((await satir(ch.id)).actioned).toBe(true);
  });

  it('activeMission.worker Classic SK_1\'i atlar (boot + pub/sub)', async () => {
    const u = await oyuncu(4);
    const sk = await klasikAc(u);
    const ch = await ch13Ac(u);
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

  it('watcher → gözcü: Classic SK_1 trailing ile kapanır (CH_13 haritasına girmez)', async () => {
    const u = await oyuncu(4);
    const sk = await klasikAc(u, { trailPct: 2 });
    await tazele();
    expect([...chHaritasi().values()].flat().map((p) => p.id)).not.toContain(sk.id);
    expect(terminalGozcusu.izlenenPozisyon(sk.id)?.trailPct).toBe(2);
    await fiyatVer({ BTC: 105 }); // çapa 105
    await fiyatVer({ BTC: 102.8 }); // 105 × 0,98 = 102,9 altı
    const s = await kapanmasiniBekle(sk.id);
    expect(s.closeReason).toBe('TRAILING_STOP');
    expect(await mutasyon(`sk-pos-close:${sk.id}`)).not.toBeNull();
  });
});

describe('K8 — açık CH_13 satırı eski formülle kapanır (expand-contract)', () => {
  it('ücret 0, iade = teminat + calculatePnL; SK mutasyonu yok; yeni açılış SK_1', async () => {
    const u = await oyuncu(4);
    const ch = await ch13Ac(u);
    const yeni = await klasikAc(u, { baseEnergy: '800' }); // Barbell tavanı 1.000 − CH_13 100
    expect(yeni.rulesVersion).toBe('SK_1');

    mockedQuoted.mockResolvedValue({ price: new Decimal(104), source: 'PROXY' });
    const once = await havuz(u);
    const k = await closeActiveMission({ positionId: ch.id, userId: u, closeReason: 'MANUAL' });
    expect(k?.status).toBe('CLOSED');
    const s = await satir(ch.id);
    const pnl = calculatePnL(ch, new Decimal(104)); // 10× · +%4 ⇒ +40
    expect(Number(pnl)).toBe(40);
    expect(s.rulesVersion).toBe('CH_13');
    expect(Number(s.craftedP1x)).toBe(40);
    expect((await havuz(u)).balance - once.balance).toBe(140); // teminat 100 + pnl 40, ücret yok
    expect(await mutasyon(`sk-pos-close:${ch.id}`)).toBeNull();
    expect(s.costCloseP1x).toBeNull();
  });
});

describe('K9 — terminalin "klavye başına tek açık" kuralı Classic satırını saymaz', () => {
  it('Classic SK_1 açıkken terminal açılır; ikinci terminal açılışı yine 409', async () => {
    const u = await oyuncu(4);
    await klasikAc(u);
    tikVer(100);
    const { dto } = await pozisyonAc(u, { marketId: 'BTC', side: 'long', margin: 10, mode: 'fun', clientKey: `k9-${u}` }, terminalFiyatKaynagi());
    expect(dto.rulesVersion).toBe('SK_1');
    await expect(
      pozisyonAc(u, { marketId: 'BTC', side: 'long', margin: 10, mode: 'fun', clientKey: `k9b-${u}` }, terminalFiyatKaynagi()),
    ).rejects.toMatchObject({ statusCode: 409, code: 'POSITION_OPEN' });
  });
});

describe('K10 — 1.3 cevabı geriye uyumlu', () => {
  it('SK_1 ve CH_13 emir cevabı aynı anahtarlar; h30 yeni anahtarı yalnız trailPct (+ X393 eklemeleri)', async () => {
    const govde = (symbol: string) => ({ symbol, side: 'REINFORCE', type: 'MARKET', mode: 'MARKET', baseEnergy: '1000' });
    const u1 = await oyuncu(4);
    tikVer(100);
    const a = resYakala();
    await createOrderHandler({ user: { uid: u1 }, body: govde('BTCUSDT'), headers: {} } as never, a.res, jest.fn());
    const u2 = await oyuncu(4);
    mockedQuoted.mockResolvedValue({ price: new Decimal(2_000), source: 'PROXY' });
    const b = resYakala();
    await createOrderHandler({ user: { uid: u2 }, body: govde('PAXGUSDT'), headers: {} } as never, b.res, jest.fn());

    expect([a.out.status, b.out.status]).toEqual([201, 201]);
    const ka = Object.keys(a.out.body!.data as object).sort();
    const kb = Object.keys(b.out.body!.data as object).sort();
    expect(ka).toEqual(kb);
    // h30 öncesi tel: Deployment sütunları − iç alanlar + `direction`.
    const sutunlar = Prisma.dmmf.datamodel.models.find((m) => m.name === 'Deployment')!.fields.filter((f) => f.kind === 'scalar' || f.kind === 'enum').map((f) => f.name);
    const ic = ['powerMultiplier', 'deploymentIndex', 'failureThreshold', 'closePrice', 'filledPrice', 'price', 'sideSemantics'];
    const h30Oncesi = sutunlar.filter((n) => !ic.includes(n) && n !== 'trailPct').concat('direction').sort();
    expect(h30Oncesi.every((k) => ka.includes(k))).toBe(true);
    // h30: `trailPct`. X393 (yalnız ekleme): istemci adları `marginUsd` · `sizeUsd` ·
    // `leverage` · `cancelledAt` + sahibine LIMIT `price` (tests/leverage/x393-emir-yaniti).
    expect(ka.filter((k) => !h30Oncesi.includes(k))).toEqual(['cancelledAt', 'leverage', 'marginUsd', 'price', 'sizeUsd', 'trailPct']);
    expect((a.out.body!.data as Record<string, unknown>).status).toBe('FILLED');
  });
});

describe('K11 — Classic listesi ve TP/SL bandı SK formülünden', () => {
  it('pnlUsd NET (canlı tik), liquidationPrice SK; CH_13 bandını geçen stop 400', async () => {
    const u = await oyuncu(4);
    const r = await klasikAc(u);
    const now = Date.now();
    tikler.set('BTC', { price: 101, at: now });
    const { out, res } = resYakala();
    await getPositionsHandler({ user: { uid: u }, query: {} } as never, res, jest.fn());
    const dto = (out.body!.data as Array<Record<string, unknown>>).find((x) => x.id === r.id)!;
    const p = satirdanPozisyon(r);
    const net = markPosition(p, 101, now).pnlNet * 100;
    expect(Math.abs(Number(dto.pnlUsd) - net)).toBeLessThanOrEqual(0.05); // saat farkı: borç
    const brutP1x = (5_000 * (101 * (1 - 0.0001) - p.entryPrice)) / p.entryPrice; // ücretsiz brüt
    expect(Number(dto.pnlUsd)).toBeLessThan(brutP1x);

    const skLiq = sk1LikidasyonFiyati(r, now);
    const ch13Liq = Number(r.deploymentIndex) * (1 - 1 / 5);
    expect(skLiq).toBeGreaterThan(ch13Liq); // maliyetler likidasyonu yaklaştırır
    expect(Number(dto.liquidationPrice)).toBeCloseTo(skLiq, 4);
    expect(Number((dto.tpSlBand as Record<string, string>).stopLossMin)).toBeGreaterThan(skLiq);

    // CH_13 bandı (80,008) bu stopu kabul ederdi; SK likidasyonu daha yukarıda.
    const ara = (skLiq + ch13Liq) / 2;
    await expect(addOrder(r.id, u, parseUpdateTpSlBody({ stopLossPrice: ara.toFixed(4) }))).rejects.toMatchObject({ code: 'STOP_LOSS_OUT_OF_BAND' });
    const gecerli = (skLiq + Number(r.deploymentIndex)) / 2;
    await addOrder(r.id, u, parseUpdateTpSlBody({ stopLossPrice: gecerli.toFixed(4) }));
    expect(Number((await satir(r.id)).stopLoss)).toBeCloseTo(Number(gecerli.toFixed(4)), 4);
  });
});
