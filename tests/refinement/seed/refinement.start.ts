import { PrismaClient } from '@prisma/client';
import sharedPrisma from '../../../src/core/config/db';

// 🔴 KENDİ İSTEMCİSİ YOK — PAYLAŞILAN SINGLETON (2026-08-29).
// Kapatılmayan her `new PrismaClient()` süit boyunca bir Postgres
// bağlantısı tutar; `max_connections=100` tavanına varınca SUÇSUZ
// testler `too many clients` ile kırmızıya döner (ölçüldü: iki koşumda
// 18 ve 86 kırmızı, KURBANLAR FARKLI). Teardown zaten singleton'ı
// `$disconnect` ediyor — ikinci bir kapatma kapısı açılmaz.
const prisma = sharedPrisma;

const USER_1_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';

export async function refinementTestSeed() {
  console.log('🌱 Seeding Refinement Test Data...');

  // 1. Game
  const game = await prisma.game.upsert({
    where: { gameCode: 'LFA' },
    update: {},
    create: {
      id: 'lfa-game-id',
      name: 'LFA',
      slug: 'lfa',
      gameCode: 'LFA',
      description: 'LFA Game',
      status: 'ACTIVE',
      icon: 'icon',
    },
  });

  // 2. Refinement Config
  //
  // DİKKAT: refinement.service ARTIK bu tabloyu OKUMUYOR. Maliyet/şans kod
  // sabitlerinden geliyor (calcP1xCost = targetLevel × 1e9, calcGoldCost =
  // targetLevel, calcBaseChance). RefinementConfig yalnızca
  // src/seed/refinement-config.seed.ts tarafından YAZILIYOR, hiçbir yerde
  // okunmuyor. Satır burada sadece tablonun yazılabilir kaldığını doğrular;
  // testlerin beklentileri kod sabitlerine göre yazılmalıdır.
  await prisma.refinementConfig.deleteMany();
  await prisma.refinementConfig.create({
    data: {
      isActive: true,
      maxStandardLevel: 10,
      copyItemMaxLevelUsage: 9,
      paragonBaseChance: 25.0,
      paragonP1xAmount: 10000,
      paragonGoldAmount: 1,
      paragonCanDrop: true,
      paragonMinLevel: 10,
      boostItemCode: 'REFINEMENT_BOOST_SCROLL',
      boostMaxPerAttempt: 5,
      copyScrollItemCode: 'REFINEMENT_COPY_SCROLL',
      levels: {
        create: [
          { targetLevel: 1, chance: 100.0, p1xAmount: 1000, goldAmount: 1 },
          { targetLevel: 10, chance: 100.0, p1xAmount: 5000, goldAmount: 5 },
        ],
      },
    },
  });

  // 3. Items
  const items = [
    { itemCode: 'GOLD', name: 'Gold', description: 'Gold', imageUrl: 'img', status: 'ACTIVE' },
    { itemCode: 'ULTIMATE_MASTER', name: 'Ultimate Master', description: 'Ultimate Master', imageUrl: 'img', status: 'ACTIVE' },
    { itemCode: 'NOT_REFINEABLE', name: 'Not Refineable', description: 'Not Refineable', imageUrl: 'img', status: 'ACTIVE' },
    { itemCode: 'REFINEMENT_BOOST_SCROLL', name: 'Boost Scroll', description: 'Boost Scroll', imageUrl: 'img', status: 'ACTIVE', metadata: { boostChance: 10.0 } },
    { itemCode: 'REFINEMENT_COPY_SCROLL', name: 'Copy Scroll', description: 'Copy Scroll', imageUrl: 'img', status: 'ACTIVE' },
    // Refine Fire kapısı: hedefin currentLevel'ından düşük REFINE_MASTER
    // varsa refine 400 döner (REFINE_MASTER_INSUFFICIENT).
    { itemCode: 'REFINE_MASTER', name: 'Refine Master', description: 'Refine Fire', imageUrl: 'img', status: 'ACTIVE' },
  ];

  for (const item of items) {
    await prisma.item.upsert({
      where: { itemCode: item.itemCode },
      update: item,
      create: { ...item, gameId: game.id },
    });
  }

  // 4. MemoryCore for user
  const memoryCore = await prisma.memoryCore.upsert({
    where: { userId: USER_1_ID },
    update: {},
    create: { userId: USER_1_ID },
  });

  // Forge maliyeti targetLevel × 1e9 P1X — +1 için 1e9, +12 için 1.2e10.
  // Bakiye birkaç denemeyi karşılayacak kadar geniş tutulur.
  const SEED_P1X = '1000000000000'; // 1e12
  await prisma.memoryCorePoolBalance.upsert({
    where: { memoryCoreId_pool: { memoryCoreId: memoryCore.id, pool: 'MAIN' } },
    update: { p1xBalance: SEED_P1X },
    create: { memoryCoreId: memoryCore.id, pool: 'MAIN', p1xBalance: SEED_P1X },
  });
  await prisma.memoryCore.update({
    where: { id: memoryCore.id },
    data: { p1xBalance: SEED_P1X },
  });

  // 5. UserItems for tests
  await prisma.userItem.deleteMany({ where: { userId: USER_1_ID } });

  const goldItem = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  const ultimateItem = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
  const boostItem = await prisma.item.findUnique({ where: { itemCode: 'REFINEMENT_BOOST_SCROLL' } });
  const copyItem = await prisma.item.findUnique({ where: { itemCode: 'REFINEMENT_COPY_SCROLL' } });
  const notRefineableItem = await prisma.item.findUnique({ where: { itemCode: 'NOT_REFINEABLE' } });
  const refineFireItem = await prisma.item.findUnique({ where: { itemCode: 'REFINE_MASTER' } });

  // User has: 1000 Gold, 3 Ultimate (1 at +0, 2 at +10), 10 Boost, 2 Copy,
  // 1 NotRefineable, 1 Refine Fire @+50 (gate'i tüm test seviyeleri için açar)
  const userItems = [
    { itemId: goldItem!.id, userId: USER_1_ID, level: 0, quantity: 1000 },
    { itemId: ultimateItem!.id, userId: USER_1_ID, level: 0, quantity: 1 },
    // +10 stack'te 2 kopya: biri kurban, biri hedef (SACRIFICE_SAME_STACK).
    { itemId: ultimateItem!.id, userId: USER_1_ID, level: 10, quantity: 2 },
    { itemId: boostItem!.id, userId: USER_1_ID, level: 0, quantity: 10 },
    { itemId: copyItem!.id, userId: USER_1_ID, level: 0, quantity: 2 },
    { itemId: notRefineableItem!.id, userId: USER_1_ID, level: 0, quantity: 1 },
    { itemId: refineFireItem!.id, userId: USER_1_ID, level: 50, quantity: 1 },
  ];

  for (const ui of userItems) {
    await prisma.userItem.create({ data: ui });
  }

  console.log('✅ Refinement test data seeded!');
}
