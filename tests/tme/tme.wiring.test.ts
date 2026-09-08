/**
 * TRUE MIND (TME) FAZ 1a-ii — KABLO testleri.
 *
 * Belge: `CryptoHighwayIOS/Doctrine/TME_STREAK_DESIGN_V5.md` §2.1 (MOVEMENT
 * birimi + kablo tablosu) ve §14 "FAZ 1a-ii" (G3 / N1 kapıları).
 *
 * Burada pinlenen değişmezler:
 *   - MOVEMENT metrikleri YALNIZ üçtür: OMEGATSU_COMPLETE (LFA, BİYOLOJİK dal),
 *     TRADE_COMPLETE (Terminal MARKET emri), POSITION_CLOSE (yalnız MANUAL).
 *   - Anti-cheat flag'li LFA koşusu Mind League'e GİREMEZ (G3).
 *   - LIQUIDATION / SIGNAL_CLOSE / 409 kapanışı MOVEMENT DEĞİLDİR (N1).
 *   - Toplu kapanış TEK karardır: volume = N, crestSteps = 1.
 *   - Tick TRANSACTION İÇİNDEN çağrılmaz — POST-COMMIT (satır CLOSED görünür).
 *   - `TME_ENABLED` kapalıyken hiçbir TME satırı yaratılmaz.
 *
 * Kablo noktaları GERÇEK servis fonksiyonları üzerinden sürülür; `tickTme`
 * casusu gerçek uygulamayı da çağırır (davranış + çağrı imzası birlikte pinlenir).
 */

jest.mock('../../src/core/config/redis', () => {
  const client = {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue('OK'),
    del: jest.fn().mockResolvedValue(1),
    sIsMember: jest.fn().mockResolvedValue(false),
    isOpen: false,
  };
  return {
    __esModule: true,
    default: client,
    redisOptions: { url: 'redis://localhost:6379' },
    publisher: { publish: jest.fn().mockResolvedValue(1), isOpen: false },
    subscriber: { isOpen: false },
  };
});

jest.mock('../../src/features/leaderboard/leaderboard.queue', () => ({
  LEADERBOARD_QUEUE_NAME: 'leaderboard_entry',
  leaderboardQueue: {
    add: jest.fn().mockResolvedValue(undefined),
    addBulk: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/features/marketplace/deployment/market.deployment.queue', () => ({
  MARKET_ORDER_QUEUE_NAME: 'market-order-queue',
  marketOrderQueue: { add: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../../src/features/leverage/data-provider/grid-feed.service', () => ({
  getCurrentPrice: jest.fn(),
  // Para hareketi yapan yollar artık KÜNYELİ fiyat okur (`PROXY` = ölçüldü,
  // `FALLBACK` = yer tutucu ⇒ işlem yapma). Mock'a eklenmezse harvest/close-all
  // yolları fiyatı hiç göremez.
  getQuotedPrice: jest.fn(),
}));

// Kardeş tick'ler — TME testinde yalnız gürültüdür (her biri kendi faz
// suite'inde test edilir). Susturulur ki kablo noktası izole ölçülsün.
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

// LFA çekirdeği — sayısal mekaniğe DOKUNULMAZ; socket dalını sürebilmek için
// çevresi taklit edilir (LFA-freeze: tek satır LFA kodu çalıştırılmıyor).
jest.mock('../../src/features/lfa/lfa.service', () => ({
  LFAService: { handleAction: jest.fn() },
  formatHugeNumber: (v: string) => v,
}));
jest.mock('../../src/features/lfa/lfa.redis', () => ({ getLFAState: jest.fn() }));
jest.mock('../../src/features/lfa/lfa.waterfall', () => ({
  LFAWaterfallService: { calculateDrop: jest.fn().mockReturnValue('Common') },
}));
jest.mock('../../src/features/lfa/lfa.leaderboard', () => ({
  LFALeaderboardService: { updateRank: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('../../src/features/lfa/lfa.drop', () => ({
  resolveDrop: jest.fn().mockResolvedValue(null),
}));
jest.mock('../../src/features/lfa/lfa.config', () => ({
  LFA_CONFIG: { OMEGATSU_PHASE_MS: 0 },
}));
jest.mock('../../src/features/mission/mission.progress.service', () => ({
  recordActivity: jest.fn().mockResolvedValue({
    progress: { currentStreak: 1, currentChainCount: 1 },
    dailyP1xReward: '0',
    isFirstChainOfDay: true,
  }),
}));
jest.mock('../../src/features/user/item/identity-mastery.service', () => ({
  registerIdentityMasteryTick: jest.fn().mockResolvedValue(undefined),
}));

import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import * as tmeService from '../../src/features/tme/tme.service';
import { handleLFAAction } from '../../src/features/lfa/lfa.socket';
import { LFAService } from '../../src/features/lfa/lfa.service';
import { getLFAState } from '../../src/features/lfa/lfa.redis';
import { resolveDrop } from '../../src/features/lfa/lfa.drop';
import { createMarketDeployment } from '../../src/features/marketplace/deployment/market.deployment.service';
import {
  closeActiveMission,
  closeAllActiveMissions,
} from '../../src/features/leverage/activeMission/activeMission.service';
import {
  getCurrentPrice,
  getQuotedPrice,
} from '../../src/features/leverage/data-provider/grid-feed.service';
import { resetDatabase } from '../utils/resetDatabase';

const mockedHandleAction = LFAService.handleAction as jest.Mock;
const mockedGetLFAState = getLFAState as jest.Mock;
const mockedResolveDrop = resolveDrop as jest.Mock;
const mockedGetCurrentPrice = getCurrentPrice as jest.Mock;
const mockedGetQuotedPrice = getQuotedPrice as jest.Mock;
const mockedSIsMember = (redisClient as unknown as { sIsMember: jest.Mock }).sIsMember;

// ── Casus: gerçek `tickTme` de çalışır (davranış + imza birlikte pinlenir) ───

type TickCall = {
  userId: string;
  metric: string;
  opts?: tmeService.TickTmeOptions;
  observed?: unknown;
};

const realTickTme = tmeService.tickTme;
let tickCalls: TickCall[] = [];
/** Tick ANINDA çalışan gözlem (POST-COMMIT kanıtı). */
let observer: (() => Promise<unknown>) | null = null;

let seq = 0;
function uid(tag: string): string {
  seq += 1;
  return `tmew${String(seq).padStart(3, '0')}${tag}`.slice(0, 40);
}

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

async function setTmeFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'TME_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'TME_ENABLED', enabled, rolloutPercent: 100 },
  });
}

async function waitForTicks(count: number, timeoutMs = 8000): Promise<void> {
  const started = Date.now();
  while (tickCalls.length < count) {
    if (Date.now() - started > timeoutMs) {
      throw new Error(`tick bekleniyordu (${count}), gelen: ${tickCalls.length}`);
    }
    await new Promise(r => setTimeout(r, 10));
  }
  // Fire-and-forget kuyruğunun boşalmasını bekle (fazladan çağrı var mı?)
  await new Promise(r => setTimeout(r, 120));
}

/** Hiç tick GELMEDİĞİNİ kanıtla — sessiz bir pencere boyunca bekle. */
async function expectNoTick(windowMs = 400): Promise<void> {
  await new Promise(r => setTimeout(r, windowMs));
  expect(tickCalls).toHaveLength(0);
}

async function tmeDayOf(userId: string) {
  return prisma.tmeDay.findFirst({ where: { userId } });
}

/**
 * 🔴 SATIRIN DB'YE İNMESİNİ **SONUCA GÖRE** BEKLE — süreye göre DEĞİL (2026-08-29).
 *
 * `waitForTicks` yalnız tick ÇAĞRISINI bekliyor; defter yazımı fire-and-forget
 * olduğu için ardından **sabit 120 ms** uyunuyordu. İzole koşumda yetiyordu,
 * **tam süit yükünde yetmedi**: `movements` 0 okundu ve nöbet ürünü haksız yere
 * suçladı (5 izole tur 5/5 yeşil, tam süitte kırmızı ⇒ kusur üründe değil
 * nöbetteydi).
 *
 * ⚠ Ve gevşetme DEĞİL, SIKILAŞTIRMA: yazım hiç gelmezse artık zaman aşımıyla
 * ve **okunan değeri söyleyerek** kırılır ([[feedback_koruma_zamanlamaya_birakilmaz]]:
 * bir korumayı zamanlamaya bırakmak, onu kumara bırakmaktır).
 */
async function tmeDayBekle(
  userId: string,
  alan: 'movements' | 'crestDay' | 'crestVolumeDay',
  beklenen: number,
  timeoutMs = 8000,
) {
  const basladi = Date.now();
  let son: Awaited<ReturnType<typeof tmeDayOf>> = null;
  while (Date.now() - basladi < timeoutMs) {
    son = await tmeDayOf(userId);
    if (son && (son as unknown as Record<string, number>)[alan] === beklenen) return son;
    await new Promise(r => setTimeout(r, 25));
  }
  throw new Error(
    `TmeDay.${alan} ${beklenen} bekleniyordu; okunan: ${
      son ? (son as unknown as Record<string, number>)[alan] : 'satır YOK'
    }`,
  );
}

// ── Fixture'lar ──────────────────────────────────────────────────────────────

async function mkMemoryCore(userId: string) {
  const core = await prisma.memoryCore.create({ data: { userId, p1xBalance: 10_000 } });
  await prisma.memoryCorePoolBalance.create({
    data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: 10_000 },
  });
  return core;
}

/**
 * ⚠ `symbol` SEÇENEĞİ NEDEN VAR (2026-08-29): `MISSION` kaynaklı pozisyonlarda
 * (userId, symbol) başına tek açık satır artık DB'de zorlanıyor — kısmi unique
 * index (`ActiveMission_mission_tek_acik_pozisyon`). Kısıt ürünün ZATEN var olan
 * niyetini çiviliyor: `reconcileSignalPositions` sembol başına tek pozisyon
 * bulur (`bySymbol` yalnız İLKİNİ tutar) ve yoksa açar, varsa ölçekler.
 * ⇒ İki açık MISSION pozisyonu isteyen fixture'lar AYRI SEMBOL kullanır.
 * `MARKETPLACE` kısıt DIŞINDA — elle ticarette kademeli giriş meşrudur.
 */
async function mkPosition(
  userId: string,
  patch: Partial<{ source: 'MARKETPLACE' | 'MISSION'; missionLocked: boolean; symbol: string }> = {},
) {
  return prisma.activeMission.create({
    data: {
      userId,
      symbol: patch.symbol ?? 'BTCUSDT',
      side: 'REINFORCE',
      powerMultiplier: 1,
      deploymentIndex: new Decimal(100),
      energyP1x: new Decimal(100),
      baseEnergy: new Decimal(100),
      status: 'OPEN',
      mode: 'MARKET',
      source: patch.source ?? 'MARKETPLACE',
      missionLocked: patch.missionLocked ?? false,
    },
  });
}

async function mkTradePair(tag: string) {
  const item = await prisma.item.create({
    data: {
      name: `TME ${tag}`,
      imageUrl: 'https://example.com/i.png',
      itemCode: `TME_WIRE_${tag}_${seq}`,
      consumable: false,
      description: 'TME wiring fixture',
      status: 'ACTIVE',
    },
  });
  const pair = await prisma.techNetwork.create({
    data: { baseItemId: item.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 },
  });
  return { item, pair };
}

// ── Kurulum ──────────────────────────────────────────────────────────────────

beforeAll(async () => {
  await resetDatabase();
  await setTmeFlag(true);
  jest.spyOn(tmeService, 'tickTme').mockImplementation(async (userId, metric, opts, now) => {
    const observed = observer ? await observer() : undefined;
    tickCalls.push({ userId, metric, opts, observed });
    await realTickTme(userId, metric, opts, now);
  });
}, 120000);

beforeEach(() => {
  tickCalls = [];
  observer = null;
  mockedSIsMember.mockResolvedValue(false);
  mockedResolveDrop.mockResolvedValue(null);
  mockedGetCurrentPrice.mockResolvedValue(new Decimal(100));
  // Künye PROXY = ÖLÇÜLMÜŞ fiyat ⇒ para hareketi yapan yollar çalışır.
  mockedGetQuotedPrice.mockResolvedValue({ price: new Decimal(100), source: 'PROXY' });
  mockedHandleAction.mockResolvedValue({
    isOmegatsuTriggered: true,
    isOmegatsuActive: false,
    rawCombo: '1000',
  });
  mockedGetLFAState.mockResolvedValue({
    consumed_combo: '1000',
    score: '5000',
    peak_aps: '7.5',
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

const omegatsu = async (userId: string) =>
  handleLFAAction(userId, { action: 'Ultimate', timestamp: Date.now() }, () => false /* sendToClient: testin muhatabı yok — "teslim edilmedi" dürüst cevaptır */);

// ─────────────────────────────────────────────────────────────────────────────
// A. LFA — OMEGATSU_COMPLETE, YALNIZ BİYOLOJİK DAL (G3 kapısı)
// ─────────────────────────────────────────────────────────────────────────────

describe('kablo — LFA Omegatsu (OMEGATSU_COMPLETE)', () => {
  it('biyolojik koşu TEK bir OMEGATSU_COMPLETE tick üretir ve hareketi yazar', async () => {
    const u = await mkUser('lfa');
    await omegatsu(u);
    await waitForTicks(1);

    expect(tickCalls).toHaveLength(1);
    expect(tickCalls[0].userId).toBe(u);
    expect(tickCalls[0].metric).toBe('OMEGATSU_COMPLETE');
    expect(tickCalls[0].opts).toBeUndefined(); // varsayılan volume 1 / crestSteps 1

    const day = await tmeDayBekle(u, 'movements', 1);
    expect(day?.crestDay).toBe(1);
  });

  it('G3: anti-cheat FLAG\'li koşu Mind League\'e GİRMEZ — tick yok, satır yok', async () => {
    const u = await mkUser('flag');
    mockedSIsMember.mockResolvedValue(true);
    await omegatsu(u);
    await expectNoTick();

    expect(await prisma.tmeState.findUnique({ where: { userId: u } })).toBeNull();
    expect(await tmeDayOf(u)).toBeNull();
  });

  it('drop düşse bile TEK tick — LFA_DROP MOVEMENT DEĞİLDİR', async () => {
    const u = await mkUser('drop');
    mockedResolveDrop.mockResolvedValue({ itemCode: 'FIRE', tier: 'Common' });
    await omegatsu(u);
    await waitForTicks(1);

    expect(tickCalls.map(c => c.metric)).toEqual(['OMEGATSU_COMPLETE']);
    const day = await tmeDayBekle(u, 'movements', 1);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// B. Terminal — TRADE_COMPLETE (yalnız MARKET emri)
// ─────────────────────────────────────────────────────────────────────────────

describe('kablo — Terminal al-sat (TRADE_COMPLETE)', () => {
  it('MARKET emri tamamlanışı TEK bir TRADE_COMPLETE tick üretir', async () => {
    const u = await mkUser('mkt');
    const { item, pair } = await mkTradePair('mkt');
    await prisma.userItem.create({ data: { userId: u, itemId: item.id, level: 0, quantity: 5 } });

    await createMarketDeployment({
      userId: u,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'MARKET',
      quantity: 1,
    });
    await waitForTicks(1);

    expect(tickCalls).toHaveLength(1);
    expect(tickCalls[0]).toMatchObject({ userId: u, metric: 'TRADE_COMPLETE' });
    await tmeDayBekle(u, 'movements', 1);
  });

  it('LIMIT emri AÇILIŞI hareket değildir — tick yok (dolum da v1\'de sayılmaz)', async () => {
    const u = await mkUser('lim');
    const { item, pair } = await mkTradePair('lim');
    await prisma.userItem.create({ data: { userId: u, itemId: item.id, level: 0, quantity: 5 } });

    await createMarketDeployment({
      userId: u,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      price: '10',
      quantity: 1,
    });
    await expectNoTick();
    expect(await prisma.tmeState.findUnique({ where: { userId: u } })).toBeNull();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// C. Pozisyon kapanışı — POSITION_CLOSE (N1 kapısı: yalnız MANUAL)
// ─────────────────────────────────────────────────────────────────────────────

describe('kablo — pozisyon kapanışı (POSITION_CLOSE)', () => {
  it('MANUAL kapanış TEK tick üretir; hacim 1, crest adımı 1', async () => {
    const u = await mkUser('man');
    await mkMemoryCore(u);
    const pos = await mkPosition(u);

    await closeActiveMission({
      positionId: pos.id,
      userId: u,
      closeReason: 'MANUAL',
      closePrice: '100',
    });
    await waitForTicks(1);

    expect(tickCalls).toHaveLength(1);
    expect(tickCalls[0]).toMatchObject({ userId: u, metric: 'POSITION_CLOSE' });
    const day = await tmeDayBekle(u, 'movements', 1);
    expect(day?.crestDay).toBe(1);
  });

  it('POST-COMMIT: tick anında satır zaten CLOSED — transaction İÇİNDEN çağrılmıyor', async () => {
    const u = await mkUser('post');
    await mkMemoryCore(u);
    const pos = await mkPosition(u);
    // Gözlem AYRI bir bağlantıdan okur: tick transaction'ın içinden çağrılsaydı
    // burası ya OPEN görürdü ya da kilitte beklerdi.
    observer = async () =>
      prisma.activeMission.findUnique({
        where: { id: pos.id },
        select: { status: true, closedAt: true },
      });

    await closeActiveMission({
      positionId: pos.id,
      userId: u,
      closeReason: 'MANUAL',
      closePrice: '100',
    });
    await waitForTicks(1);

    const observed = tickCalls[0].observed as { status: string; closedAt: Date | null };
    expect(observed.status).toBe('CLOSED');
    expect(observed.closedAt).not.toBeNull();
  });

  it('N1: LIQUIDATION kapanışı MOVEMENT DEĞİLDİR', async () => {
    const u = await mkUser('liq');
    await mkMemoryCore(u);
    const pos = await mkPosition(u);

    await closeActiveMission({
      positionId: pos.id,
      userId: u,
      closeReason: 'LIQUIDATION',
      closePrice: '100',
    });
    await expectNoTick();
    expect(await prisma.tmeState.findUnique({ where: { userId: u } })).toBeNull();
  });

  it('N1: SIGNAL_CLOSE kapanışı MOVEMENT DEĞİLDİR', async () => {
    const u = await mkUser('sig');
    await mkMemoryCore(u);
    const pos = await mkPosition(u);

    await closeActiveMission({
      positionId: pos.id,
      userId: u,
      closeReason: 'SIGNAL_CLOSE',
      closePrice: '100',
    });
    await expectNoTick();
  });

  it('N1: 409 (POSITION_STATE_CHANGED) — kapanmamış kapanış tick üretmez', async () => {
    const u = await mkUser('409');
    await mkMemoryCore(u);
    const pos = await mkPosition(u);
    await prisma.activeMission.update({ where: { id: pos.id }, data: { status: 'CLOSED' } });

    const res = await closeActiveMission({
      positionId: pos.id,
      userId: u,
      closeReason: 'MANUAL',
      closePrice: '100',
    });
    expect(res).toBeNull(); // OPEN satır bulunamadı → hiç kapanış olayı yok
    await expectNoTick();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// D. Toplu kapanış — TEK KARAR (volume = N, crestSteps = 1)
// ─────────────────────────────────────────────────────────────────────────────

describe('kablo — toplu kapanış (tek karar)', () => {
  it('3 pozisyonun toplu kapanışı TEK tick: volume 3, crestSteps 1', async () => {
    const u = await mkUser('bulk');
    await mkMemoryCore(u);
    await mkPosition(u);
    await mkPosition(u);
    await mkPosition(u);
    observer = async () =>
      prisma.activeMission.count({ where: { userId: u, status: 'OPEN' } });

    const closed = await closeAllActiveMissions(u);
    expect(closed).toHaveLength(3);
    await waitForTicks(1);

    expect(tickCalls).toHaveLength(1);
    expect(tickCalls[0]).toMatchObject({ userId: u, metric: 'POSITION_CLOSE' });
    expect(tickCalls[0].opts).toEqual({ volume: 3, crestSteps: 1 });
    // POST-COMMIT: tick anında üç satır da kapanmış.
    expect(tickCalls[0].observed).toBe(0);

    const day = await tmeDayBekle(u, 'movements', 3); // HACİM 3
    expect(day?.crestDay).toBe(1); // KARAR 1 — tek tıkla üç basamak YOK
    expect(day?.crestVolumeDay).toBe(3);
  });

  it('SIGNAL kaynaklı toplu kapanış (SIGNAL_CLOSE) hiç tick üretmez', async () => {
    const u = await mkUser('bsig');
    await mkMemoryCore(u);
    // İkisi AYRI sembolde: bu testin ölçtüğü şey "toplu kapanış tick üretmez",
    // sembol değil. Aynı sembol yalnız fixture kolaylığıydı ve ürünün
    // üretemeyeceği bir duruma (iki açık MISSION pozisyonu, tek sembol)
    // bağımlıydı — iddia birebir korunuyor (2 satır kapanır).
    await mkPosition(u, { source: 'MISSION', symbol: 'BTCUSDT' });
    await mkPosition(u, { source: 'MISSION', symbol: 'ETHUSDT' });

    const closed = await closeAllActiveMissions(u, undefined, 'MISSION');
    expect(closed).toHaveLength(2);
    await expectNoTick();
    expect(await prisma.tmeState.findUnique({ where: { userId: u } })).toBeNull();
  });

  it('kapatılacak pozisyon yoksa tick de yoktur', async () => {
    const u = await mkUser('bnone');
    await mkMemoryCore(u);
    const closed = await closeAllActiveMissions(u);
    expect(closed).toHaveLength(0);
    await expectNoTick();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// E. KARANLIK — TME_ENABLED kapalıyken sıfır iz
// ─────────────────────────────────────────────────────────────────────────────

describe('kablo — TME_ENABLED kapalıyken SIFIR SATIR', () => {
  afterAll(async () => {
    await setTmeFlag(true);
  });

  it('flag kapalıyken üç kablo noktası da hiçbir TME satırı yaratmaz', async () => {
    await setTmeFlag(false);

    const u1 = await mkUser('off1');
    await omegatsu(u1);
    await waitForTicks(1);

    const u2 = await mkUser('off2');
    await mkMemoryCore(u2);
    const pos = await mkPosition(u2);
    await closeActiveMission({
      positionId: pos.id,
      userId: u2,
      closeReason: 'MANUAL',
      closePrice: '100',
    });
    await waitForTicks(2);

    const u3 = await mkUser('off3');
    const { item, pair } = await mkTradePair('off');
    await prisma.userItem.create({ data: { userId: u3, itemId: item.id, level: 0, quantity: 5 } });
    await createMarketDeployment({
      userId: u3,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'MARKET',
      quantity: 1,
    });
    await waitForTicks(3);

    // Tick'ler ÇAĞRILDI (kablo canlı) ama servis içinde no-op kaldı.
    expect(tickCalls).toHaveLength(3);
    expect(await prisma.tmeState.count({ where: { userId: { in: [u1, u2, u3] } } })).toBe(0);
    expect(await prisma.tmeDay.count({ where: { userId: { in: [u1, u2, u3] } } })).toBe(0);
    expect(await prisma.tmeSealGrant.count({ where: { userId: { in: [u1, u2, u3] } } })).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════
// ATTACK ROTASI — TÜRETİLİR, ELLE YAZILMAZ (indeks:5.1 · R6 T-serisi)
//
// Eskiden `ctaRoute` sabit `'terminal'`di ve yanındaki yorum kendi kuralını
// yazıyordu: *"çağrı noktaları artarsa bu satır ONLARA GÖRE dallanır — sabit
// kalırsa sessizce yanlışa döner."* Noktalar 2 → 4 oldu, satır dallanmadı.
// Kural artık HESAPLANIYOR; bu blok hesabın kendisini pinler.
// ═══════════════════════════════════════════════════════════════════════
describe('ATTACK rotası — hareket metriğinden türetilir', () => {
  it('her MOVEMENT metriğinin bir kapısı vardır', () => {
    for (const metrik of tmeService.TME_MOVEMENT_METRICS) {
      expect(tmeService.TME_METRIC_ROUTE[metrik]).toBeDefined();
      expect(tmeService.TME_CTA_ROUTES).toContain(tmeService.TME_METRIC_ROUTE[metrik]);
    }
  });

  it('rota, DOKTRİN ZİNCİRİNİN ilk halkasının kapısıdır', () => {
    // Zincir: LFA(ItemTerminal(CryptoMarket)) — ilk halka ODAK.
    expect(tmeService.TME_MOVEMENT_METRICS[0]).toBe('OMEGATSU_COMPLETE');
    expect(tmeService.tmeCtaRoute()).toBe(tmeService.TME_METRIC_ROUTE[tmeService.TME_MOVEMENT_METRICS[0]]);
    expect(tmeService.tmeCtaRoute()).toBe('lfa');
  });

  it('LFA gerçekten hareket SAYIYOR — rota boş bir kapıya bakmıyor', () => {
    // Var olmak anlamlı olmak değildir: rota ancak o metrik SAYILIYORSA
    // dürüsttür ([[feedback_var_olmak_anlamli_degil]]).
    expect(tmeService.TME_MOVEMENT_METRICS).toContain('OMEGATSU_COMPLETE');
  });
});
