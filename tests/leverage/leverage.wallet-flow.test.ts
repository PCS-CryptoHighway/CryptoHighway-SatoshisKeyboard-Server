/**
 * LEVERAGE PARA YOLU — deployment.service ekonomisi.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * BU DOSYA NEDEN YENİDEN YAZILDI (silinmedi)
 *
 * Önceki hâli 114 gündür ÇALIŞMIYORDU: `a30a24c` ("P1xelcrafts RPG Refactor")
 * `src/features/leverage/binance/binance.service` ve `.../position/position.service`
 * modüllerini kaldırdı, testin `jest.mock(...)` yolları güncellenmedi ⇒ suite
 * import anında patlıyor, 12 test HİÇ çalışmıyordu. Kapsama iddiası duruyordu,
 * koruma yoktu.
 *
 * TEST EDİLEN ÖZELLİK DURUYOR (yalnız adı değişti):
 *   binance.service           → data-provider/grid-feed.service (getCurrentPrice)
 *   position/position.service → activeMission/activeMission.service
 *   /orders, /positions       → /processing-queue, /active-intel
 *   Order/Position modeli     → Deployment/ActiveMission
 *   USD                       → P1X (memoryCorePoolBalance.p1xBalance/p1xReserved)
 * ⇒ karar: (c) YENİDEN YAZ.
 *
 * ÖNCEKİNDEN FARK: HTTP + firebase auth katmanı yerine SERVİS seviyesinden
 * sürülür. Sebep sadelik değil ölçüm: `deployment.service`'in 4 export'unun
 * DAVRANIŞSAL kapsaması bugün %0 (tek dokunan test `side.limit-fill` modülü
 * TAMAMEN mock'luyor). Rota/serializer değil PARA hareketinin kendisi pinlenir.
 */

// ── Dış dünya: bu suite'in ölçtüğü şey değil ────────────────────────────────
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

jest.mock('../../src/features/leverage/data-provider/grid-feed.service', () => ({
  getCurrentPrice: jest.fn(),
  getQuotedPrice: jest.fn(),
}));

// Kardeş tick'ler — kendi suite'lerinde ölçülür, burada yalnız gürültü.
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

import { Decimal } from '@prisma/client/runtime/library';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  createOrder,
  closeOrder,
  getOrders,
} from '../../src/features/leverage/deployment/deployment.service';
import { closeActiveMission, closeAllActiveMissions } from '../../src/features/leverage/activeMission/activeMission.service';
import { leaderboardQueue } from '../../src/features/leaderboard/leaderboard.queue';
import { pnlYuzdesi } from '../../src/features/leaderboard/pnl-yuzdesi';
import {
  getCurrentPrice,
  getQuotedPrice,
} from '../../src/features/leverage/data-provider/grid-feed.service';
import { HttpError } from '../../src/core/types/error';

const mockedPrice = getCurrentPrice as jest.Mock;
const mockedQuoted = getQuotedPrice as jest.Mock;

let seq = 0;
const uid = (tag: string) => `lvw${String(++seq).padStart(3, '0')}${tag}`.slice(0, 40);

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

/** memoryCore + MAIN havuzu. Bakiye 10.000 ⇒ BARBELL tavanı 1.000. */
async function mkCore(userId: string, balance = 10_000) {
  const core = await prisma.memoryCore.create({
    data: { userId, p1xBalance: balance, strategyMode: 'BARBELL' },
  });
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

/** KEYBOARD + crypto slot equip — `resolveKeyboardMultiplier` yolunu açar. */
async function equipKeyboard(userId: string, level: number) {
  const item = await prisma.item.create({
    data: {
      name: `KB ${uid('kb')}`,
      imageUrl: 'https://example.com/kb.png',
      itemCode: `KEYBOARD`,
      consumable: false,
      description: 'leverage fixture keyboard',
      status: 'ACTIVE',
    },
  });
  const userItem = await prisma.userItem.create({
    data: { userId, itemId: item.id, level, quantity: 1 },
  });
  await prisma.userItemEquipment.create({
    data: { userId, userItemId: userItem.id, gameSlug: 'crypto', slot: 0 },
  });
  return { item, userItem };
}

/**
 * S1-h30 (2026-10-01, h.30 "tek kural seti"): BTC · ETH · SOL'de Classic
 * MARKET emri artık SK_1 doğar (canlı tik, %0,1 ücret — kendi suite'i
 * `klasik-sk1-acilis.test.ts`). Aşağıdaki MARKET muhasebesi CH_13 PARA
 * YOLUNU sabitler; o yol SK kural tablosunda parametresi olmayan Pro coini
 * (PAXG, dar istisna `KLASIK_CH13_ISTISNASI`) ve açık CH_13 satırları için
 * M9'a dek yaşar. Konu aynı, sembol CH_13'te kalan pazara taşındı.
 */
const CH13_SEMBOL = 'PAXGUSDT';

/** SK_1 yolu için bellekteki canlı tik (sözleşme `terminal.fiyat`). */
const tikKaynagi = (price: number) => ({
  async olc() {
    return { price, at: Date.now() };
  },
  async son() {
    return { price, at: Date.now() };
  },
});

const baseOrder = (userId: string, patch: Record<string, unknown> = {}) => ({
  userId,
  symbol: 'BTCUSDT',
  side: 'REINFORCE',
  type: 'LIMIT',
  mode: 'MARKET',
  price: '100',
  baseEnergy: '100',
  powerMultiplier: 10,
  source: 'MARKETPLACE',
  ...patch,
});

beforeAll(async () => {
  await resetDatabase();
}, 120000);

beforeEach(() => {
  jest.clearAllMocks();
  mockedPrice.mockResolvedValue(new Decimal(100));
  mockedQuoted.mockResolvedValue({ price: new Decimal(100), source: 'PROXY' });
});

afterAll(async () => {
  await prisma.$disconnect();
});

// ─────────────────────────────────────────────────────────────────────────────
describe('LIMIT emri — rezervasyon', () => {
  it('teminatı MAIN havuzunda REZERVE eder; bakiyeden düşer, pozisyon AÇMAZ', async () => {
    const u = await mkUser('limres');
    await mkCore(u);

    const order = await createOrder(baseOrder(u));

    expect(order.status).toBe('PENDING');
    expect(order.filledPrice).toBeNull();
    expect(await pool(u)).toEqual({ balance: 9900, reserved: 100 });
    expect(await prisma.activeMission.count({ where: { userId: u } })).toBe(0);
    // LIMIT açılışında fiyat OKUNMAZ (yalnız MARKET okur).
    expect(mockedPrice).not.toHaveBeenCalled();
  });

  it('bakiye yetmezse INSUFFICIENT_USD; hiçbir satır yazılmaz (tx geri alınır)', async () => {
    const u = await mkUser('limpoor');
    await mkCore(u, 50);

    await expect(createOrder(baseOrder(u, { baseEnergy: '30' }))).rejects.toMatchObject({
      code: 'BARBELL_RISK_EXCEEDED',
    });

    // Tavanı aşmayan ama bakiyeyi aşan emir: INSUFFICIENT_USD
    await prisma.memoryCore.update({
      where: { userId: u },
      data: { strategyMode: 'BARBELL' },
    });
    await prisma.activeMission.create({
      data: {
        userId: u,
        symbol: 'BTCUSDT',
        side: 'REINFORCE',
        powerMultiplier: 1,
        deploymentIndex: new Decimal(100),
        energyP1x: new Decimal(100_000),
        baseEnergy: new Decimal(100_000),
        status: 'OPEN',
        mode: 'MARKET',
        source: 'MISSION',
      },
    });
    // Sermaye artık 100.050 ⇒ tavan 10.005; bakiye hâlâ 50.
    await expect(createOrder(baseOrder(u, { baseEnergy: '100' }))).rejects.toMatchObject({
      code: 'INSUFFICIENT_USD',
    });

    expect(await pool(u)).toEqual({ balance: 50, reserved: 0 });
    expect(await prisma.deployment.count({ where: { userId: u } })).toBe(0);
  });

  it("BARBELL tavanı: sermayenin %10'unu aşan teminat 409 BARBELL_RISK_EXCEEDED", async () => {
    const u = await mkUser('barbell');
    await mkCore(u, 1_000); // tavan = 100

    await expect(createOrder(baseOrder(u, { baseEnergy: '101' }))).rejects.toMatchObject({
      code: 'BARBELL_RISK_EXCEEDED',
    });
    expect(await pool(u)).toEqual({ balance: 1000, reserved: 0 });
  });

  it('MISSION_FOLLOW modunda manuel emir 403 BARBELL_OFF', async () => {
    const u = await mkUser('mfollow');
    await mkCore(u);
    await prisma.memoryCore.update({
      where: { userId: u },
      data: { strategyMode: 'MISSION_FOLLOW' },
    });

    await expect(createOrder(baseOrder(u))).rejects.toMatchObject({ code: 'BARBELL_OFF' });
    expect(await pool(u)).toEqual({ balance: 10_000, reserved: 0 });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('LIMIT iptali — rezervin İADESİ', () => {
  it('closeOrder rezervi TAM iade eder ve emri CANCELED yapar', async () => {
    const u = await mkUser('cancel');
    await mkCore(u);
    const order = await createOrder(baseOrder(u));
    expect(await pool(u)).toEqual({ balance: 9900, reserved: 100 });

    const res = await closeOrder(order.id, u);
    expect(res).toMatchObject({ status: 'CANCELED' });

    expect(await pool(u)).toEqual({ balance: 10_000, reserved: 0 });
    const after = await prisma.deployment.findUniqueOrThrow({ where: { id: order.id } });
    expect(after.status).toBe('CANCELED');
    expect(after.canceledAt).not.toBeNull();
  });

  it('ikinci iptal 409 — rezerv İKİ KEZ iade edilmez', async () => {
    const u = await mkUser('dblcancel');
    await mkCore(u);
    const order = await createOrder(baseOrder(u));
    await closeOrder(order.id, u);

    await expect(closeOrder(order.id, u)).rejects.toMatchObject({
      code: 'ORDER_NOT_FOUND_OR_ALREADY_CLOSED',
    });
    expect(await pool(u)).toEqual({ balance: 10_000, reserved: 0 });
  });

  it('BAŞKASININ emri iptal edilemez ve o emrin parası oynamaz', async () => {
    const owner = await mkUser('owner');
    const other = await mkUser('other');
    await mkCore(owner);
    await mkCore(other);
    const order = await createOrder(baseOrder(owner));

    await expect(closeOrder(order.id, other)).rejects.toBeInstanceOf(HttpError);
    expect(await pool(owner)).toEqual({ balance: 9900, reserved: 100 });
    expect(await pool(other)).toEqual({ balance: 10_000, reserved: 0 });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('MARKET emri — açılış ve kapanış muhasebesi', () => {
  it('MARKET emri ANINDA dolar, pozisyon açar; rezerv teminata döner', async () => {
    const u = await mkUser('mktopen');
    await mkCore(u);
    mockedPrice.mockResolvedValue(new Decimal(100));

    const order = await createOrder(baseOrder(u, { symbol: CH13_SEMBOL, type: 'MARKET', price: undefined }));

    expect(order.status).toBe('FILLED');
    expect(Number(order.filledPrice)).toBe(100);
    // Teminat rezervden ÇEKİLDİ: reserved 0, balance düştü.
    expect(await pool(u)).toEqual({ balance: 9900, reserved: 0 });

    const pos = await prisma.activeMission.findFirstOrThrow({ where: { userId: u } });
    expect(pos.status).toBe('OPEN');
    expect(Number(pos.deploymentIndex)).toBe(100);
    expect(Number(pos.baseEnergy)).toBe(100);
    expect(pos.side).toBe('REINFORCE');
  });

  it('REINFORCE kârla kapanır: iade = teminat + pnl (10x, +%5 ⇒ +50)', async () => {
    const u = await mkUser('profit');
    await mkCore(u);
    await createOrder(baseOrder(u, { symbol: CH13_SEMBOL, type: 'MARKET', price: undefined }));
    const pos = await prisma.activeMission.findFirstOrThrow({ where: { userId: u } });

    await closeActiveMission({
      positionId: pos.id,
      userId: u,
      closePrice: '105',
      closeReason: 'MANUAL',
    });

    // size = 100*10/100 = 10 ; pnl = (105-100)*10 = +50 ; iade = 150
    expect(await pool(u)).toEqual({ balance: 10_050, reserved: 0 });
    const closed = await prisma.activeMission.findUniqueOrThrow({ where: { id: pos.id } });
    expect(closed.status).toBe('CLOSED');
    expect(Number(closed.craftedP1x)).toBe(50);
  });

  it('REINFORCE zararla kapanır: iade = teminat + (negatif) pnl', async () => {
    const u = await mkUser('loss');
    await mkCore(u);
    await createOrder(baseOrder(u, { symbol: CH13_SEMBOL, type: 'MARKET', price: undefined }));
    const pos = await prisma.activeMission.findFirstOrThrow({ where: { userId: u } });

    await closeActiveMission({
      positionId: pos.id,
      userId: u,
      closePrice: '97',
      closeReason: 'MANUAL',
    });

    // pnl = (97-100)*10 = -30 ; iade = 70
    expect(await pool(u)).toEqual({ balance: 9970, reserved: 0 });
    expect(
      Number((await prisma.activeMission.findUniqueOrThrow({ where: { id: pos.id } })).craftedP1x),
    ).toBe(-30);
  });

  it('ATTACK yönü TERS matematiktir: fiyat DÜŞERSE kazanır', async () => {
    const u = await mkUser('attack');
    await mkCore(u);
    await createOrder(baseOrder(u, { symbol: CH13_SEMBOL, type: 'MARKET', price: undefined, side: 'ATTACK' }));
    const pos = await prisma.activeMission.findFirstOrThrow({ where: { userId: u } });
    expect(pos.side).toBe('ATTACK');

    await closeActiveMission({
      positionId: pos.id,
      userId: u,
      closePrice: '95',
      closeReason: 'MANUAL',
    });

    // ATTACK: pnl = (100-95)*10 = +50
    expect(await pool(u)).toEqual({ balance: 10_050, reserved: 0 });
  });

  it('LIQUIDATION teminatla TAVANLANIR — oyuncu teminatından fazlasını kaybetmez', async () => {
    const u = await mkUser('liq');
    await mkCore(u);
    await createOrder(baseOrder(u, { symbol: CH13_SEMBOL, type: 'MARKET', price: undefined }));
    const pos = await prisma.activeMission.findFirstOrThrow({ where: { userId: u } });

    // pnl = (50-100)*10 = -500  (teminatın 5 katı)
    await closeActiveMission({
      positionId: pos.id,
      userId: u,
      closePrice: '50',
      closeReason: 'LIQUIDATION',
    });

    const closed = await prisma.activeMission.findUniqueOrThrow({ where: { id: pos.id } });
    expect(Number(closed.craftedP1x)).toBe(-100); // max(pnl, -baseEnergy)
    expect(await pool(u)).toEqual({ balance: 9900, reserved: 0 }); // iade 0, EKSİYE düşmez
  });

  it("MANUAL kapanışta tavan YOKTUR — tavan yalnız LIQUIDATION'a aittir", async () => {
    const u = await mkUser('nocap');
    await mkCore(u);
    await createOrder(baseOrder(u, { symbol: CH13_SEMBOL, type: 'MARKET', price: undefined }));
    const pos = await prisma.activeMission.findFirstOrThrow({ where: { userId: u } });

    await closeActiveMission({
      positionId: pos.id,
      userId: u,
      closePrice: '50',
      closeReason: 'MANUAL',
    });

    const closed = await prisma.activeMission.findUniqueOrThrow({ where: { id: pos.id } });
    expect(Number(closed.craftedP1x)).toBe(-500); // tavansız
    expect(await pool(u)).toEqual({ balance: 9900, reserved: 0 }); // refund max(0, 100-500)=0
  });

  it('kapanmış pozisyon TEKRAR kapanmaz — para iki kez ödenmez', async () => {
    const u = await mkUser('dblclose');
    await mkCore(u);
    await createOrder(baseOrder(u, { symbol: CH13_SEMBOL, type: 'MARKET', price: undefined }));
    const pos = await prisma.activeMission.findFirstOrThrow({ where: { userId: u } });

    await closeActiveMission({
      positionId: pos.id,
      userId: u,
      closePrice: '105',
      closeReason: 'MANUAL',
    });
    const afterFirst = await pool(u);

    // İkinci çağrı: satır OPEN değil ⇒ servis null döner, para OYNAMAZ.
    const second = await closeActiveMission({
      positionId: pos.id,
      userId: u,
      closePrice: '105',
      closeReason: 'MANUAL',
    });
    expect(second).toBeNull();
    expect(await pool(u)).toEqual(afterFirst);
  });

  it('fiyat künyesi FALLBACK iken kapanış REDDEDİLİR ve pozisyon dokunulmaz kalır', async () => {
    const u = await mkUser('fallback');
    await mkCore(u);
    await createOrder(baseOrder(u, { symbol: CH13_SEMBOL, type: 'MARKET', price: undefined }));
    const pos = await prisma.activeMission.findFirstOrThrow({ where: { userId: u } });
    const before = await pool(u);

    mockedQuoted.mockResolvedValue({ price: new Decimal(50_000), source: 'FALLBACK' });

    await expect(
      closeActiveMission({ positionId: pos.id, userId: u, closeReason: 'MANUAL' }),
    ).rejects.toMatchObject({ code: 'PRICE_FEED_UNAVAILABLE' });

    expect((await prisma.activeMission.findUniqueOrThrow({ where: { id: pos.id } })).status).toBe(
      'OPEN',
    );
    expect(await pool(u)).toEqual(before);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('KEYBOARD kapısı — kaldıraç oyuncunun seçimi DEĞİLDİR', () => {
  it('klavye takılı değilse 403 KEYBOARD_REQUIRED (powerMultiplier gönderilmediğinde)', async () => {
    const u = await mkUser('nokb');
    await mkCore(u);

    const noLeverage = baseOrder(u) as Record<string, unknown>;
    delete noLeverage.powerMultiplier;
    await expect(createOrder(noLeverage)).rejects.toMatchObject({ code: 'KEYBOARD_REQUIRED' });
    expect(await pool(u)).toEqual({ balance: 10_000, reserved: 0 });
  });

  it('klavye seviyesi kaldıracı belirler (level N ⇒ N+1x) ve snapshot HAM kalır', async () => {
    const u = await mkUser('kb');
    await mkCore(u);
    await equipKeyboard(u, 4);

    const noLeverage = baseOrder(u, { type: 'MARKET', price: undefined }) as Record<
      string,
      unknown
    >;
    delete noLeverage.powerMultiplier;
    // S1-h30: BTC SK_1 doğar — kaldıraç kaynağı yine klavye (motor sorgulamaz).
    const order = await createOrder(noLeverage, tikKaynagi(100));

    expect(order.powerMultiplier).toBe(5);
    const pos = await prisma.activeMission.findFirstOrThrow({ where: { userId: u } });
    expect(pos.rulesVersion).toBe('SK_1');
    expect(pos.powerMultiplier).toBe(5);
    expect(pos.keyboardLevel).toBe(4);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('emir listesi', () => {
  it('yalnız çağıranın emirlerini döner', async () => {
    const a = await mkUser('lista');
    const b = await mkUser('listb');
    await mkCore(a);
    await mkCore(b);
    await createOrder(baseOrder(a));
    await createOrder(baseOrder(b));

    const res = await getOrders({ query: {} } as never, a);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].userId).toBe(a);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// DENETIM-FLOAT-2026-10-02 › A: tekil kapanış tam yüzde, "hepsini kapat"
// `toFixed(2)` gönderiyordu → ödül sıralaması kapanış biçimine bağlıydı.
describe('Pro liderlik yüzdesi — tekil = toplu (CH_13)', () => {
  it('aynı pozisyon tekil ve "hepsini kapat" ile AYNI pnlPercent dizesini gönderir; 2 haneye kırpılmaz', async () => {
    // Teminat 33, 10x, giriş 100 → kapanış 100.123457: PnL 0.4074081 (7 hane) —
    // sütun 6 haneye yuvarlar; toplu yol bellekteki 7 haneliyi taşır.
    const KAPANIS = '100.123457';
    const tek = await mkUser('pnltek');
    const toplu = await mkUser('pnltop');
    for (const u of [tek, toplu]) {
      await mkCore(u);
      await createOrder(baseOrder(u, { symbol: CH13_SEMBOL, type: 'MARKET', price: undefined, baseEnergy: '33' }));
    }
    const add = leaderboardQueue.add as unknown as jest.Mock;
    const addBulk = leaderboardQueue.addBulk as unknown as jest.Mock;
    addBulk.mockResolvedValue(undefined);

    const pTek = await prisma.activeMission.findFirstOrThrow({ where: { userId: tek } });
    await closeActiveMission({ positionId: pTek.id, userId: tek, closePrice: KAPANIS, closeReason: 'MANUAL' });
    mockedQuoted.mockResolvedValue({ price: new Decimal(KAPANIS), source: 'PROXY' });
    await closeAllActiveMissions(toplu);

    const tekIs = add.mock.calls.map(([, d]) => d).find((d) => d.positionId === pTek.id);
    const topluIs = addBulk.mock.calls.flatMap(([jobs]) => jobs.map((j: { data: unknown }) => j.data)).find((d) => d.userId === toplu);
    expect(tekIs).toBeDefined();
    expect(topluIs).toBeDefined();

    const satir = await prisma.activeMission.findFirstOrThrow({ where: { userId: toplu } });
    expect(satir.craftedP1x.toString()).toBe('0.407408');
    expect(topluIs.pnlPercent).toBe(pnlYuzdesi(satir.craftedP1x, satir.baseEnergy));
    expect(tekIs.pnlPercent).toBe(topluIs.pnlPercent);
    // 2 haneye kırpılmadı (eski toplu yol: 1.23)
    expect(new Decimal(topluIs.pnlPercent).toDecimalPlaces(4).toString()).toBe('1.2346');
  });

  it('pnlYuzdesi: craftedP1x sütun ölçeğine (6 hane, yarım sıfırdan uzağa) getirilir, dize döner', () => {
    expect(pnlYuzdesi('0.4074081', '33')).toBe(pnlYuzdesi('0.407408', '33'));
    expect(pnlYuzdesi('0.0000005', '1')).toBe('0.0001');
    expect(pnlYuzdesi('-0.0000005', '1')).toBe('-0.0001');
    expect(typeof pnlYuzdesi(new Decimal(50), new Decimal(100))).toBe('string');
    expect(pnlYuzdesi(50, 100)).toBe('50');
  });
});
