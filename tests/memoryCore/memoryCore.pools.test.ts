/**
 * MEMORY CORE — mod / dağıtım / havuz transferi.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * BU DOSYA İKİYE AYRILDI: YARISI SİLİNDİ, YARISI YENİDEN YAZILDI
 *
 * Eski `tests/wallet/wallet.test.ts` 21 test taşıyordu ve 114 gündür import
 * anında patlıyordu (`tweetnacl` paketi `a30a24c` ile package.json'dan
 * kaldırıldı; `./seed/memoryCore.start` fixture'ı hiç yaratılmadı).
 *
 * (b) SİLİNEN — 10 test, ÖZELLİK GERÇEKTEN KALDIRILDI:
 *     `POST /memoryCores/solana/challenge` (3) ve `POST /memoryCores/solana/link` (7).
 *     Solana cüzdan bağlama `a30a24c`'nin "Deleted Modules: p2p/onchain"
 *     listesinde; bugün ne route var (`grep -rn solana src/features/memoryCore`
 *     → 0), ne şema alanı, ne `tweetnacl`/`bs58` bağımlılığı. KAYBEDİLEN
 *     KAPSAMA: challenge üretimi, imza doğrulama, süresi geçmiş/ geçersiz
 *     challenge (410), publicKey uyuşmazlığı (400), bozuk imza (400), 401.
 *     Bunlar var olmayan bir yüzeyi koruyordu — canlandırmak sahte güvence
 *     olurdu.
 *
 * (c) YENİDEN YAZILAN — 11 test, ÖZELLİK DURUYOR:
 *     mod değişimi (CROSS↔ISOLATED havuz taşıma/konsolidasyon), dağıtım
 *     yüzdeleri (toplam 100 kuralı), havuz transferi (NOT_ISOLATED / SAME_POOL
 *     / yetersiz bakiye). Rota adı `/memoryCores` → `/memory-cores` olduğu ve
 *     USD → P1X'e döndüğü için testler servis seviyesinden sürülür; ölçülen
 *     şey aynı: HAVUZLAR ARASINDAKİ PARANIN KORUNUMU.
 */

jest.mock('bullmq', () => ({
  Queue: class {
    add = jest.fn().mockResolvedValue(undefined);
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
}));

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  setMemoryCoreMode,
  setDistribution,
  transferBetweenPools,
} from '../../src/features/memoryCore/memoryCore.service';

const POOLS = ['MAIN', 'ACTIVITY', 'TERMINAL', 'MARKET'] as const;

let seq = 0;
const uid = (t: string) => `mc${String(++seq).padStart(3, '0')}${t}`.slice(0, 40);

async function mkUser(tag: string) {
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

/** 4 havuzu da yaratır (servis hepsini `update` ile bekler). */
async function mkCore(
  userId: string,
  balances: Partial<Record<(typeof POOLS)[number], number>> = { MAIN: 1_000 },
  mode: 'CROSS' | 'ISOLATED' = 'CROSS',
) {
  const core = await prisma.memoryCore.create({
    data: { userId, mode, distributionType: 'MANUAL' },
  });
  for (const pool of POOLS) {
    await prisma.memoryCorePoolBalance.create({
      data: { memoryCoreId: core.id, pool, p1xBalance: balances[pool] ?? 0, p1xReserved: 0 },
    });
    await prisma.memoryCoreDistribution.create({
      data: { memoryCoreId: core.id, pool, percentage: pool === 'MAIN' ? 100 : 0 },
    });
  }
  return core;
}

async function pools(userId: string) {
  const core = await prisma.memoryCore.findUniqueOrThrow({
    where: { userId },
    include: { poolBalances: true },
  });
  const out: Record<string, { balance: number; reserved: number }> = {};
  for (const pb of core.poolBalances) {
    out[pb.pool] = { balance: Number(pb.p1xBalance), reserved: Number(pb.p1xReserved) };
  }
  return out;
}

const total = (p: Record<string, { balance: number; reserved: number }>) =>
  Object.values(p).reduce((s, v) => s + v.balance + v.reserved, 0);

beforeAll(async () => {
  await resetDatabase();
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

// ─────────────────────────────────────────────────────────────────────────────
describe('mod değişimi — para KORUNUR', () => {
  it('CROSS → ISOLATED: tüm bakiye MAIN havuzunda toplanır', async () => {
    const u = await mkUser('c2i');
    await mkCore(u, { MAIN: 700, ACTIVITY: 300 });
    const before = total(await pools(u));

    const updated = await setMemoryCoreMode(u, 'ISOLATED');
    expect(updated.mode).toBe('ISOLATED');

    const after = await pools(u);
    expect(after.MAIN.balance).toBe(1_000);
    expect(after.ACTIVITY.balance).toBe(0);
    expect(total(after)).toBe(before);
  });

  it('ISOLATED → CROSS: havuzlar MAIN\'de konsolide olur ve dağıtım MANUAL\'a döner', async () => {
    const u = await mkUser('i2c');
    await mkCore(u, { MAIN: 100, ACTIVITY: 200, TERMINAL: 300, MARKET: 400 }, 'ISOLATED');
    const before = total(await pools(u));

    const updated = await setMemoryCoreMode(u, 'CROSS');
    expect(updated.mode).toBe('CROSS');
    expect(updated.distributionType).toBe('MANUAL');

    const after = await pools(u);
    expect(after.MAIN.balance).toBe(1_000);
    expect(after.ACTIVITY.balance + after.TERMINAL.balance + after.MARKET.balance).toBe(0);
    expect(total(after)).toBe(before);
  });

  it('rezerve edilmiş para da MAIN\'e taşınır (kaybolmaz)', async () => {
    const u = await mkUser('res');
    const core = await mkCore(u, { MAIN: 500, ACTIVITY: 500 });
    await prisma.memoryCorePoolBalance.update({
      where: { memoryCoreId_pool: { memoryCoreId: core.id, pool: 'ACTIVITY' } },
      data: { p1xBalance: 400, p1xReserved: 100 },
    });

    await setMemoryCoreMode(u, 'ISOLATED');

    const after = await pools(u);
    expect(after.MAIN).toEqual({ balance: 900, reserved: 100 });
    expect(total(after)).toBe(1_000);
  });

  it('aynı moda geçiş no-op (satır değişmez)', async () => {
    const u = await mkUser('noop');
    await mkCore(u, { MAIN: 250 });
    const before = await pools(u);

    await setMemoryCoreMode(u, 'CROSS');
    expect(await pools(u)).toEqual(before);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('dağıtım yüzdeleri', () => {
  it('ISOLATED modda geçerli dağıtım uygulanır (toplam korunur)', async () => {
    const u = await mkUser('dist');
    await mkCore(u, { MAIN: 1_000 }, 'ISOLATED');

    await setDistribution(u, [
      { pool: 'MAIN', percentage: 40 },
      { pool: 'ACTIVITY', percentage: 30 },
      { pool: 'TERMINAL', percentage: 20 },
      { pool: 'MARKET', percentage: 10 },
    ]);

    const after = await pools(u);
    expect(total(after)).toBe(1_000);
    expect(after.MAIN.balance).toBe(400);
    expect(after.ACTIVITY.balance).toBe(300);
    expect(after.TERMINAL.balance).toBe(200);
    expect(after.MARKET.balance).toBe(100);
  });

  it('yüzdeler 100 etmiyorsa 400 ve HİÇBİR satır değişmez', async () => {
    const u = await mkUser('dist90');
    await mkCore(u, { MAIN: 1_000 }, 'ISOLATED');
    const before = await pools(u);

    await expect(
      setDistribution(u, [
        { pool: 'MAIN', percentage: 40 },
        { pool: 'ACTIVITY', percentage: 50 },
      ]),
    ).rejects.toMatchObject({ statusCode: 400 });

    expect(await pools(u)).toEqual(before);
    expect(
      await prisma.memoryCoreDistribution.findFirst({
        where: { memoryCore: { userId: u }, pool: 'ACTIVITY' },
      }),
    ).toMatchObject({ percentage: 0 });
  });

  it('CROSS modda dağıtım reddedilir (400)', async () => {
    const u = await mkUser('distcross');
    await mkCore(u, { MAIN: 1_000 });

    await expect(
      setDistribution(u, [
        { pool: 'MAIN', percentage: 100 },
        { pool: 'ACTIVITY', percentage: 0 },
      ]),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('havuz transferi', () => {
  it('ISOLATED + MANUAL: MAIN → ACTIVITY transferi para korur', async () => {
    const u = await mkUser('pt');
    await mkCore(u, { MAIN: 1_000 }, 'ISOLATED');

    await prisma.$transaction(tx =>
      transferBetweenPools(tx, { userId: u, amount: 100, fromPool: 'MAIN', toPool: 'ACTIVITY' }),
    );

    const after = await pools(u);
    expect(after.MAIN.balance).toBe(900);
    expect(after.ACTIVITY.balance).toBe(100);
    expect(total(after)).toBe(1_000);
  });

  it('CROSS modda transfer 400 NOT_ISOLATED', async () => {
    const u = await mkUser('ptcross');
    await mkCore(u, { MAIN: 1_000 });

    await expect(
      prisma.$transaction(tx =>
        transferBetweenPools(tx, { userId: u, amount: 100, fromPool: 'MAIN', toPool: 'ACTIVITY' }),
      ),
    ).rejects.toMatchObject({ code: 'NOT_ISOLATED' });

    expect((await pools(u)).MAIN.balance).toBe(1_000);
  });

  it('aynı havuza transfer 400 SAME_POOL', async () => {
    const u = await mkUser('ptsame');
    await mkCore(u, { MAIN: 1_000 }, 'ISOLATED');

    await expect(
      prisma.$transaction(tx =>
        transferBetweenPools(tx, { userId: u, amount: 100, fromPool: 'MAIN', toPool: 'MAIN' }),
      ),
    ).rejects.toMatchObject({ code: 'SAME_POOL' });
  });

  it('kaynak havuzda para yetmezse 409 ve hiçbir havuz oynamaz', async () => {
    const u = await mkUser('ptpoor');
    await mkCore(u, { MAIN: 50 }, 'ISOLATED');
    const before = await pools(u);

    await expect(
      prisma.$transaction(tx =>
        transferBetweenPools(tx, { userId: u, amount: 100, fromPool: 'MAIN', toPool: 'ACTIVITY' }),
      ),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_USD' });

    expect(await pools(u)).toEqual(before);
  });

  it('AUTOMATIC dağıtımda elle transfer YASAK', async () => {
    const u = await mkUser('ptauto');
    await mkCore(u, { MAIN: 1_000 }, 'ISOLATED');
    await prisma.memoryCore.update({
      where: { userId: u },
      data: { distributionType: 'AUTOMATIC' },
    });

    await expect(
      prisma.$transaction(tx =>
        transferBetweenPools(tx, { userId: u, amount: 100, fromPool: 'MAIN', toPool: 'ACTIVITY' }),
      ),
    ).rejects.toMatchObject({ code: 'AUTO_MODE_POOL_TRANSFER_FORBIDDEN' });
  });
});
