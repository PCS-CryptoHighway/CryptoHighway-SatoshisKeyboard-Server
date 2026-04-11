import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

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
  await prisma.refinementConfig.deleteMany();
  const config = await prisma.refinementConfig.create({
    data: {
      isActive: true,
      maxStandardLevel: 10,
      copyItemMaxLevelUsage: 9,
      paragonBaseChance: 25.0,
      paragonUsdAmount: 10000,
      paragonGoldAmount: 1,
      paragonCanDrop: true,
      paragonMinLevel: 10,
      boostItemCode: 'REFINEMENT_BOOST_SCROLL',
      boostMaxPerAttempt: 5,
      copyScrollItemCode: 'REFINEMENT_COPY_SCROLL',
      levels: {
        create: [
          { targetLevel: 1, chance: 100.0, usdAmount: 1000, goldAmount: 1 },
          { targetLevel: 10, chance: 100.0, usdAmount: 5000, goldAmount: 5 },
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

  await prisma.memoryCorePoolBalance.upsert({
    where: { memoryCoreId_pool: { memoryCoreId: memoryCore.id, pool: 'MAIN' } },
    update: { usdBalance: 1000000 },
    create: { memoryCoreId: memoryCore.id, pool: 'MAIN', usdBalance: 1000000 },
  });

  // 5. UserItems for tests
  await prisma.userItem.deleteMany({ where: { userId: USER_1_ID } });

  const goldItem = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  const ultimateItem = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
  const boostItem = await prisma.item.findUnique({ where: { itemCode: 'REFINEMENT_BOOST_SCROLL' } });
  const copyItem = await prisma.item.findUnique({ where: { itemCode: 'REFINEMENT_COPY_SCROLL' } });
  const notRefineableItem = await prisma.item.findUnique({ where: { itemCode: 'NOT_REFINEABLE' } });

  // User has: 1000 Gold, 2 Ultimate (1 at +0, 1 at +10), 10 Boost, 2 Copy, 1 NotRefineable
  const userItems = [
    { itemId: goldItem!.id, userId: USER_1_ID, level: 0, quantity: 1000 },
    { itemId: ultimateItem!.id, userId: USER_1_ID, level: 0, quantity: 1 },
    { itemId: ultimateItem!.id, userId: USER_1_ID, level: 10, quantity: 1 },
    { itemId: boostItem!.id, userId: USER_1_ID, level: 0, quantity: 10 },
    { itemId: copyItem!.id, userId: USER_1_ID, level: 0, quantity: 2 },
    { itemId: notRefineableItem!.id, userId: USER_1_ID, level: 0, quantity: 1 },
  ];

  for (const ui of userItems) {
    await prisma.userItem.create({ data: ui });
  }

  console.log('✅ Refinement test data seeded!');
}
