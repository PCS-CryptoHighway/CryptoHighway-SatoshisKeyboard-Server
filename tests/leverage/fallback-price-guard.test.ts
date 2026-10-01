/**
 * UYDURMA FİYATTAN PARA HAREKETİ.
 *
 * Besleme karardığında `proxy:price:*` 60 sn TTL'iyle boşalır ve
 * `getCurrentPrice` SESSİZCE `FALLBACK_PRICES` yer tutucusunu döner
 * (BTC = 50.000 — grid-feed.service.ts:24). İki para yolu bu korumasız
 * okuyucuyu kullanıyordu:
 *
 *   • `deployment.service.ts` MARKET dolumu — `reserveFunds` + ücret
 *     tüketimiyle AYNI transaction'ın içinde: marj ve ücret GERÇEKTEN
 *     düşerken emir uydurma fiyattan `FILLED` yazılıyordu.
 *   • `deployment.worker.ts` LIMIT dolum kararı — hangi emrin dolacağına ve
 *     hangi fiyattan dolduğuna yer tutucu karar veriyordu.
 *
 * Böyle açılan pozisyon KORUMASIZ da bekliyordu: besleme karanlıkken
 * `activeMission.worker.ts:234-243` o sembolü atlar → ne TP, ne SL, ne
 * likidasyon. Besleme dönünce pozisyon tek adımda gerçeğe çarpar.
 *
 * Kalkan (`getQuotedPrice`) ZATEN VARDI; kendi sözleşmesi
 * (grid-feed.service.ts:92-94) "para hareketi yapan çağıranlar bu fonksiyona
 * geçer ve FALLBACK görünce İŞLEM YAPMAZ" diyordu — iki çağıran
 * geçirilmemişti.
 *
 * ── NEDEN BU TEST BÖYLE YAZILDI ─────────────────────────────────────────
 * İlk yazımda yalnız `getQuotedPrice`i İZOLE ölçen testler yazdım ve
 * MUTASYON YAKALAMADILAR: çağırandaki FALLBACK reddini `if (false)` yapınca
 * hepsi yeşil kaldı — çünkü hiçbiri ÇAĞIRANI çalıştırmıyordu. Bir kalkanı
 * izole ölçmek, kalkanın TAKILI olduğunu kanıtlamaz.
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
  publisher: { publish: jest.fn() },
  subscriber: { subscribe: jest.fn(), unsubscribe: jest.fn() },
  redisOptions: { url: 'redis://localhost:6379' },
}));

jest.mock('../../src/features/leverage/data-provider/grid-feed.service', () => ({
  getCurrentPrice: jest.fn(),
  getQuotedPrice: jest.fn(),
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
}));
// Kardeş tick'ler — kendi suite'lerinde ölçülür, burada yalnız gürültü.
// Liste `leverage.wallet-flow.test.ts:57-85` ile birebir: MARKET dolumu
// `createPosition` sonrası bu servislere dokunuyor.
jest.mock('../../src/features/leaderboard/leaderboard.queue', () => ({
  LEADERBOARD_QUEUE_NAME: 'leaderboard_entry',
  leaderboardQueue: { add: jest.fn().mockResolvedValue(undefined), addBulk: jest.fn() },
}));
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
import { createOrder } from '../../src/features/leverage/deployment/deployment.service';
import { getQuotedPrice } from '../../src/features/leverage/data-provider/grid-feed.service';

const mockedQuoted = getQuotedPrice as jest.Mock;

let seq = 0;
const uid = (tag: string) => `fbg${String(++seq).padStart(3, '0')}${tag}`.slice(0, 40);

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

const marketOrder = (userId: string) => ({
  userId,
  symbol: 'BTCUSDT',
  price: undefined,
  side: 'REINFORCE',
  type: 'MARKET',
  mode: 'MARKET',
  baseEnergy: '100',
  powerMultiplier: 10,
  source: 'MARKETPLACE',
});

beforeAll(async () => {
  await resetDatabase();
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(() => {
  mockedQuoted.mockReset();
});

describe('MARKET emri — besleme karanlıkken para hareketi YOK', () => {
  // S1-h30 (h.30): BTC · ETH · SOL Classic MARKET'i SK_1 doğar ve fiyatı
  // YALNIZ canlı tikten okur — grid künyesi o yolda hiç sorulmaz. CH_13 kalkanı
  // tablo dışı Pro coininde (PAXG) yaşar; iki yol da ayrı ayrı ölçülür.
  it('SK_1 yolu (BTC): canlı tik yoksa 503; grid künyesine HİÇ bakılmaz, para hareketi yok', async () => {
    const u = await mkUser('darksk');
    await mkCore(u);
    mockedQuoted.mockResolvedValue({ price: new Decimal(50000), source: 'FALLBACK' });
    const tikYok = { olc: async () => null, son: async () => null };

    await expect(createOrder(marketOrder(u) as never, tikYok)).rejects.toMatchObject({
      statusCode: 503,
      code: 'PRICE_FEED_UNAVAILABLE',
    });
    expect(mockedQuoted).not.toHaveBeenCalled();
    expect(await prisma.deployment.count({ where: { userId: u } })).toBe(0);
    expect(await pool(u)).toEqual({ balance: 10000, reserved: 0 });
  }, 60000);

  it('FALLBACK künyesinde reddedilir (CH_13 yolu); emir de rezervasyon da yazılmaz', async () => {
    const u = await mkUser('dark');
    await mkCore(u);
    // Beslemenin karanlık hâli: künye FALLBACK, değer yer tutucu 50.000.
    mockedQuoted.mockResolvedValue({ price: new Decimal(50000), source: 'FALLBACK' });

    await expect(createOrder({ ...marketOrder(u), symbol: 'PAXGUSDT' } as never)).rejects.toMatchObject({
      code: 'PRICE_FEED_UNAVAILABLE',
    });

    // TRANSACTION GERİ ALINDI — eski hâlde burada FILLED bir emir ve
    // düşülmüş bir marj olurdu.
    expect(await prisma.deployment.count({ where: { userId: u } })).toBe(0);
    expect(await pool(u)).toEqual({ balance: 10000, reserved: 0 });
  }, 60000);

  it('OFFLINE künyesinde (PAXG — yedek fiyatı yok, akış yok) reddedilir; para hareketi yok', async () => {
    const u = await mkUser('paxg');
    await mkCore(u);
    mockedQuoted.mockResolvedValue({ price: null, source: 'OFFLINE' });

    await expect(
      createOrder({ ...marketOrder(u), symbol: 'PAXGUSDT' } as never),
    ).rejects.toMatchObject({ code: 'PRICE_FEED_UNAVAILABLE' });

    // Eski `=== 'FALLBACK'` kontrolüyle burası FİYATSIZ bir PENDING emir
    // yazar ve marjı rezerve ederdi (tip `Decimal | null` geçiyordu).
    expect(await prisma.deployment.count({ where: { userId: u } })).toBe(0);
    expect(await pool(u)).toEqual({ balance: 10000, reserved: 0 });
  }, 60000);

  // MUTLU YOL BURADA TEKRARLANMAZ: `leverage.wallet-flow.test.ts:312`
  // ("MARKET emri ANINDA dolar, pozisyon açar") AYNI `createOrder`ı aynı
  // fixture'la çalıştırıyor. Kalkan mutlu yolu bozarsa O suite kırılır;
  // ikinci bir kopya fixture yazmak kapsam değil gürültü olurdu.
  // (Aşağıdaki regresyon koşusu bu dosyanın commit'inde kanıtlandı.)
});

/**
 * Yapısal kapı: para hareketi yapan iki dosya korumasız okuyucuyu
 * (`getCurrentPrice`) BİR DAHA çağırmamalı. Metin denetimi zayıftır ama
 * kapattığı şey gerçek: kalkanı delen tam olarak o çağrıydı.
 *
 * KAPSAM İTİRAFI: worker tarafının DAVRANIŞSAL testi burada YOK (kendi
 * fixture'ını ister). Worker için yalnız yapısal kapı var — kapsandığı
 * sanılmasın.
 */
describe('yapısal kapı — korumasız okuyucu geri dönmesin', () => {
  const fs = require('fs');
  const path = require('path');
  const ROOT = path.resolve(__dirname, '../..');

  it.each([
    'src/features/leverage/deployment/deployment.service.ts',
    'src/workers/deployment.worker.ts',
  ])('%s içinde getCurrentPrice ÇAĞRISI yok', file => {
    const src = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const calls = src
      .split('\n')
      .filter((l: string) => l.includes('getCurrentPrice(') && !l.trim().startsWith('//'));
    expect(calls).toEqual([]);
  });

  it('deployment.worker.ts PROXY dışı künyede (FALLBACK · OFFLINE) sembolü ATLAR', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/workers/deployment.worker.ts'), 'utf8');
    // 2026-09-28: künye üçlü (PROXY · FALLBACK · OFFLINE) — yalnız PROXY dolum yapar.
    expect(src).toMatch(/source !== 'PROXY'\)\s*continue;/);
  });
});
