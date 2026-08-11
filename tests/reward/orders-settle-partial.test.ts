import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { settleConvergence } from '../../src/features/orders/orders.service';
import { seedGames, seedCategories } from '../../src/seed/start';

/**
 * ORDER CONVERGENCE — KISMİ DAĞITIM KALICI OLAMAZ.
 *
 * `settleConvergence` haftayı ÖNCE rezerve ediyor (`OrderConvergenceResult`
 * unique `weekKey`), ödülleri SONRA dağıtıyor. Dağıtım döngüsü per-üye
 * `catch` ile hatayı yutuyor — yani kısmi dağıtım ÖNGÖRÜLEN bir durum.
 *
 * Eski hâl rezervasyon çakışmasında koşulsuz `return 0` diyordu. Sonuç:
 * süreç 50 üyenin 3'ünü ödüllendirdikten sonra yeniden başlarsa, kalan
 * 47 üye ödülünü **hiçbir zaman** alamıyordu — ve geri dönüş yolu yoktu.
 *
 * Çivilenen invaryant: **eksik dağıtılmış hafta yeniden girilebilir; tam
 * dağıtılmış hafta girilemez.** Yeniden giriş güvenli çünkü her grant
 * `idempotencyKey` taşıyor (çift ödeme imkânsız).
 *
 * Not: `memberCount` alanıyla karşılaştırma YAPILMAZ — o `_count.userId`
 * (puanı 0 olanlar dahil), ödül kümesi ise `points > 0`.
 */

const WEEK = '2026-W02';
const WEEK_FULL = '2026-W03';
const ORDER = 'BUSHIDO'; // ORDER_KEYS kanonik: BUSHIDO | TEMPEST | TETSU

async function makeUser(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
  await createMemoryCore(id);
}

async function contribute(userId: string, weekKey: string, points: number) {
  await prisma.orderContribution.create({
    data: { userId, order: ORDER, weekKey, points },
  });
}

async function goldOf(userId: string): Promise<number> {
  const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' }, select: { id: true } });
  if (!gold) return 0;
  const ui = await prisma.userItem.findFirst({ where: { userId, itemId: gold.id } });
  return ui?.quantity ?? 0;
}

const A = 'ordsettle-a';
const B = 'ordsettle-b';
const C = 'ordsettle-c';

beforeAll(async () => {
  await resetDatabase();
  await seedGames();
  await seedCategories();
  // Gold grant'ı GOLD item'ına yazılır — yoksa applyMutation her üyede
  // fırlar, döngü hatayı yutar ve settle sessizce 0 döner.
  const game = await prisma.game.findFirstOrThrow();
  const category = await prisma.category.findFirstOrThrow();
  await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      name: 'GOLD',
      itemCode: 'GOLD',
      imageUrl: 'https://placehold.co/200x200?text=GOLD',
      description: 'test',
      status: 'ACTIVE',
      consumable: false,
      gameId: game.id,
      categoryId: category.id,
    },
  });
  await makeUser(A);
  await makeUser(B);
  await makeUser(C);
  await contribute(A, WEEK, 100);
  await contribute(B, WEEK, 80);
  await contribute(C, WEEK_FULL, 50);
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('order convergence — kısmi settle', () => {
  it('YARIM KALMIŞ HAFTA YENİDEN GİRİLİR — kalan üyeler ödülünü alır', async () => {
    // Süreç 2 üyenin 1'ini ödüllendirip düştü: satır var, rewardedCount=1.
    await prisma.orderConvergenceResult.create({
      data: {
        weekKey: WEEK,
        winningOrder: ORDER,
        winningPerCapita: 90,
        memberCount: 2,
        rewardedCount: 1,
      },
    });

    const rewarded = await settleConvergence(WEEK);

    // Eski hâlde burası 0 olurdu (koşulsuz return) ve B ödülünü ASLA almazdı.
    expect(rewarded).toBeGreaterThanOrEqual(2);

    const res = await prisma.orderConvergenceResult.findUniqueOrThrow({ where: { weekKey: WEEK } });
    expect(res.rewardedCount).toBe(2);

    // Her iki üyenin de Crest'i var.
    const crests = await prisma.userOrderCrest.count({ where: { weekKey: WEEK } });
    expect(crests).toBe(2);
  }, 30000);

  it('TAM DAĞITILMIŞ HAFTA YENİDEN GİRİLMEZ — çift ödeme yok', async () => {
    const goldBefore = await goldOf(A);

    const rewarded = await settleConvergence(WEEK); // aynı hafta, artık tam
    expect(rewarded).toBe(0);

    expect(await goldOf(A)).toBe(goldBefore);
  }, 30000);

  it('İLK SETTLE normal akar (regresyon yok)', async () => {
    const rewarded = await settleConvergence(WEEK_FULL);
    expect(rewarded).toBe(1);

    const res = await prisma.orderConvergenceResult.findUniqueOrThrow({
      where: { weekKey: WEEK_FULL },
    });
    expect(res.rewardedCount).toBe(1);
  }, 30000);

  it('YENİDEN GİRİŞ ÇİFT ÖDEME ÜRETMEZ (idempotencyKey kanıtı)', async () => {
    const before = await goldOf(C);
    // rewardedCount'u elle düşür → tur "eksik" sanıp yeniden girer.
    await prisma.orderConvergenceResult.update({
      where: { weekKey: WEEK_FULL },
      data: { rewardedCount: 0 },
    });

    await settleConvergence(WEEK_FULL);

    // Grant yeniden çalıştı ama idempotencyKey aynı → Gold DEĞİŞMEDİ.
    expect(await goldOf(C)).toBe(before);
  }, 30000);
});
