import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import logger from '../../src/core/config/logger';
import * as economyService from '../../src/features/memoryCore/economy.service';
import {
  settleConvergence,
  settleDueConvergences,
  type SettleDueSummary,
} from '../../src/features/orders/orders.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * COMMUNITY — Order Convergence SETTLEMENT DAYANIKLILIĞI (PK-guvenlik-04).
 *
 * Bu süit VAR OLMADAN önce ödül dağıtımının HİÇBİR hata yolu sınanmamıştı:
 * `grep -rl settleDueConvergences tests/` BOŞ dönüyordu. Mevcut orders.test.ts
 * yalnız mutlu yolu ve tek bir idempotency turunu ölçüyor.
 *
 * Burada ölçülen üç şey — üçü de PARA:
 *  1) KISMİ DAĞITIM KALICI DEĞİL: 50 üyenin 3'ü ödüllendikten sonra süreç
 *     patlarsa, ikinci tur kalan 47'yi öder ve İLK 3'E İKİNCİ KEZ ÖDEMEZ.
 *  2) KUYRUK BAŞTAN BOŞALIR: 4 haftadan uzun bir birikme, en eski haftayı
 *     KALICI olarak kapsam dışı bırakmaz.
 *  3) BİR HAFTA PATLARSA TUR ÖLMEZ: kalan haftalar settle edilir ve düşen
 *     hafta ADIYLA raporlanır (sessiz ölüm yok).
 *
 * NOT — vakum: her hata-enjeksiyonlu testin yanında enjeksiyonSUZ bir
 * ölçüm var. Yoksa "devam etti" ile "zaten hiç kırılmamıştı" aynı şekle
 * sahip olur.
 */

const NOW = new Date('2026-07-21T12:00:00Z'); // Salı → current weekKey 2026-07-20
const GOLD_PER_MEMBER = 250; // orders.service · WINNING_MEMBER_GOLD

// Ayrık kullanıcı kümeleri: her senaryo kendi Gold bakiyesini ölçer,
// bir testin ödülü diğerinin iddiasını kirletmez.
const SET_CLEAN = Array.from({ length: 50 }, (_, i) => `ordSetClean${String(i).padStart(3, '0')}`);
const SET_PARTIAL = Array.from({ length: 50 }, (_, i) => `ordSetPart${String(i).padStart(3, '0')}`);
const USER_BACKLOG = 'ordSetBacklog00001';

const WEEK_CLEAN = '2026-06-01';
const WEEK_PARTIAL = '2026-06-08';
const BACKLOG_WEEKS = ['2026-05-04', '2026-05-11', '2026-05-18', '2026-05-25', '2026-06-15'];
const ISO_WEEKS = ['2026-04-06', '2026-04-13', '2026-04-20']; // ortadaki patlayacak

async function createUsers(ids: string[]) {
  await prisma.user.createMany({
    data: ids.map(id => ({
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    })),
    skipDuplicates: true,
  });
}

async function goldBalance(userId: string): Promise<number> {
  const ui = await prisma.userItem.findFirst({
    where: { userId, item: { itemCode: 'GOLD' } },
    select: { quantity: true },
  });
  return ui?.quantity ?? 0;
}

async function goldBalances(ids: string[]): Promise<number[]> {
  const out: number[] = [];
  for (const id of ids) out.push(await goldBalance(id));
  return out;
}

async function seedContributions(weekKey: string, userIds: string[], points = 10) {
  await prisma.orderContribution.createMany({
    data: userIds.map(userId => ({ order: 'BUSHIDO', weekKey, userId, points })),
    skipDuplicates: true,
  });
}

beforeAll(async () => {
  await resetDatabase();
  await createUsers([...SET_CLEAN, ...SET_PARTIAL, USER_BACKLOG]);
  await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'ord-settle-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'g',
      status: 'ACTIVE',
      consumable: true,
    },
  });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

describe('orders — settlement kısmi dağıtım + devam', () => {
  it('VAKUM KORUMASI: hata enjeksiyonu YOKKEN 50 üyenin 50si ödül alır', async () => {
    // Bu test olmasa, aşağıdaki "devam etti" testi 50/50 ödülü zaten hiç
    // kırılmamış bir yoldan da alabilir ve fark edilmezdi.
    await seedContributions(WEEK_CLEAN, SET_CLEAN);

    const rewarded = await settleConvergence(WEEK_CLEAN, NOW);
    expect(rewarded).toBe(50);

    const result = await prisma.orderConvergenceResult.findUnique({ where: { weekKey: WEEK_CLEAN } });
    expect(result).toMatchObject({ winningOrder: 'BUSHIDO', rewardedCount: 50 });

    const balances = await goldBalances(SET_CLEAN);
    expect(balances).toEqual(Array(50).fill(GOLD_PER_MEMBER));
  }, 60000);

  it('3 üyeden sonra patlarsa kalan 47 İKİNCİ turda ödenir; ilk 3 İKİNCİ KEZ ÖDENMEZ', async () => {
    await seedContributions(WEEK_PARTIAL, SET_PARTIAL);

    // ── 1. TUR: 4. grant'ten itibaren taşıma katmanı patlıyor ──────────────
    // (orders.service üye döngüsünde per-üye catch var → kısmi dağıtım
    //  ÖNGÖRÜLEN durum; burada o öngörünün gerçekten kurtarılabilir olduğu
    //  ölçülüyor.)
    const realApply = economyService.applyMutation; // spy KURULMADAN ÖNCE yakala
    let calls = 0;
    const spy = jest
      .spyOn(economyService, 'applyMutation')
      .mockImplementation(async cmd => {
        calls++;
        if (calls > 3) throw new Error('injected: grant transport failed');
        return realApply(cmd);
      });

    const firstPass = await settleConvergence(WEEK_PARTIAL, NOW);
    spy.mockRestore();

    expect(firstPass).toBe(3);
    const afterFirst = await prisma.orderConvergenceResult.findUnique({
      where: { weekKey: WEEK_PARTIAL },
    });
    expect(afterFirst?.rewardedCount).toBe(3);

    const balancesFirst = await goldBalances(SET_PARTIAL);
    expect(balancesFirst.filter(b => b === GOLD_PER_MEMBER).length).toBe(3);
    expect(balancesFirst.filter(b => b === 0).length).toBe(47);
    expect(await prisma.userOrderCrest.count({ where: { weekKey: WEEK_PARTIAL } })).toBe(3);

    // ── 2. TUR: rezervasyon satırı ZATEN VAR (weekKey @unique) ─────────────
    // Eski davranış burada koşulsuz `return 0` diyordu → 47 üye ödülünü
    // hiçbir zaman alamıyordu. Devam yolu `idempotencyKey` üzerine kurulu.
    const secondPass = await settleConvergence(WEEK_PARTIAL, NOW);
    expect(secondPass).toBe(50);

    const afterSecond = await prisma.orderConvergenceResult.findUnique({
      where: { weekKey: WEEK_PARTIAL },
    });
    expect(afterSecond?.rewardedCount).toBe(50);

    // ÇİFT ÖDEME YOK: ilk 3 üye HÂLÂ tam olarak 250'de.
    const balancesSecond = await goldBalances(SET_PARTIAL);
    expect(balancesSecond).toEqual(Array(50).fill(GOLD_PER_MEMBER));

    // Muhasebe tarafı da tekil: hafta başına üye başına TEK economyMutation.
    const mutations = await prisma.economyMutation.count({
      where: { kind: 'ORDER_REWARD', refId: WEEK_PARTIAL },
    });
    expect(mutations).toBe(50);
    expect(await prisma.userOrderCrest.count({ where: { weekKey: WEEK_PARTIAL } })).toBe(50);
  }, 120000);
});

describe('orders — settleDueConvergences kuyruğu', () => {
  beforeEach(async () => {
    await prisma.orderContribution.deleteMany({});
    await prisma.orderConvergenceResult.deleteMany({});
  });

  it('4 haftadan uzun birikme: BEŞ haftanın hepsi tek turda settle edilir', async () => {
    for (const w of BACKLOG_WEEKS) await seedContributions(w, [USER_BACKLOG]);

    const summary = await settleDueConvergences(NOW);
    expect(summary).toEqual({ attempted: 5, settled: 5, failed: 0 });

    const settledWeeks = await prisma.orderConvergenceResult.findMany({
      select: { weekKey: true },
      orderBy: { weekKey: 'asc' },
    });
    // EN ESKİ hafta dahil hepsi: eski `take: 4` + `desc` bu listede
    // 2026-05-04'ü KALICI olarak düşürüyordu.
    expect(settledWeeks.map(r => r.weekKey)).toEqual([...BACKLOG_WEEKS].sort());
  }, 60000);

  it('ORTADAKİ hafta patlarsa diğer ikisi settle EDİLİR ve düşen hafta adıyla raporlanır', async () => {
    for (const w of ISO_WEEKS) await seedContributions(w, [USER_BACKLOG]);

    // Hata enjeksiyonu: `settleConvergence` aynı modül içinden çağrıldığı için
    // spy'lanamaz (CJS'te modül-içi çağrı exports üzerinden geçmez). Bunun
    // yerine o haftanın İLK sorgusu (computeOrderTotals → groupBy) patlatılır:
    // hafta hiçbir yan etki bırakmadan düşer. Hafta LİSTESİ sorgusu
    // `where.weekKey` olarak bir OBJE ({ lt: … }) verir, bu yüzden string
    // eşitliği yalnız tek haftayı vurur.
    const delegate = prisma.orderContribution as unknown as {
      groupBy: (args: { where?: { weekKey?: unknown } }) => Promise<unknown>;
    };
    const realGroupBy = delegate.groupBy.bind(prisma.orderContribution);
    delegate.groupBy = async args => {
      if (args?.where?.weekKey === ISO_WEEKS[1]) throw new Error('injected: week query failed');
      return realGroupBy(args);
    };
    const errSpy = jest.spyOn(logger, 'error').mockImplementation((() => logger) as never);

    let summary: SettleDueSummary | undefined;
    let errCalls: unknown[][] = [];
    try {
      summary = await settleDueConvergences(NOW); // FIRLATMAMALI
      // mockRestore() çağrı kaydını da siler → ÖNCE kopyala.
      errCalls = errSpy.mock.calls.map(c => Array.from(c) as unknown[]);
    } finally {
      delegate.groupBy = realGroupBy;
      errSpy.mockRestore();
    }

    expect(summary).toEqual({ attempted: 3, settled: 2, failed: 1 });

    const settledWeeks = await prisma.orderConvergenceResult.findMany({ select: { weekKey: true } });
    // Patlayan hafta SONRASINDAKİ hafta da settle edilmiş olmalı — kör
    // yutucu catch varken ilk hatadan sonrası hiç denenmiyordu.
    expect(settledWeeks.map(r => r.weekKey).sort()).toEqual([ISO_WEEKS[0], ISO_WEEKS[2]]);

    // Sessiz ölüm yok: düşen hafta ADIYLA dışarı çıkar.
    const reported = errCalls.some(
      c =>
        c[0] === 'orders.settle_due.week_failed' &&
        (c[1] as { weekKey?: string })?.weekKey === ISO_WEEKS[1],
    );
    expect(reported).toBe(true);
  }, 60000);
});
