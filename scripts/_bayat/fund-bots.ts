/**
 * Bot Funding & Scaling Script
 *
 * Creates a realistic tiered economy:
 * - Whales (3%): $1M+ USD, rare items
 * - Traders (17%): $10k-$100k USD
 * - Minnows (80%): $10-$1k USD, almost no items
 *
 * RUN: npx ts-node scripts/fund-bots.ts
 */

import { Prisma, BotStrategy, TradePairStatus } from '@prisma/client';
import prisma from '../../src/core/config/db';
// ═══════════════════════════════════════════════════════════════════════════
// 🔴 BAYAT SCRIPT — KOŞMAZ. Bu kapı bilerek buradadır.
//
// Bu dosya şema göçünde geride kaldı: dayandığı Prisma modeli ya da alanı
// artık YOK (MarketOrder · TradePair · MemoryCore.usdBalance · UserItem.level).
// Silinmedi — dönüştürüldü. Ama koşulursa SESSİZCE yanlış davranmak yerine
// burada DURUR: bayat bir script'in en tehlikeli hâli, yarısına kadar
// çalışıp ardında yarım veri bırakmasıdır.
//
// NİYE FARK EDİLMEDİ: `tsconfig.json` `include: ["src"]` taşıyordu; yani
// 85 script'in HİÇBİRİ tip denetiminden geçmiyordu. Kapı vardı — tsc —
// ama bu dizinde hiç koşturulmuyordu.
//
// DİRİLTMEK İSTİYORSAN: `npx tsc -p tsconfig.scripts.json` koş, bu dosyanın
// hatalarını oku, şemanın BUGÜNKÜ karşılığına bağla, sonra bu bloğu sil.
// ⚠ Kapıyı silmek dosyayı çalışır YAPMAZ — tsc'yi yeşile boyamak yapar.
// ═══════════════════════════════════════════════════════════════════════════
if (!process.env.BAYAT_ONAY) {
  console.error(
    '\n🔴 BAYAT SCRIPT — KOŞMAZ.' +
    '\n   Sebep: dayandığı Prisma modeli/alanı şemadan kalktı.' +
    '\n   Önce onar (npx tsc -p tsconfig.scripts.json), sonra dosyanın' +
    '\n   başındaki kapı bloğunu kaldır.\n',
  );
  process.exit(1);
}

const TARGET_BOT_COUNT = 100;

// Wealth distribution config
const TIERS = {
  WHALE: {
    count: 3,
    usdMin: 1_000_000,
    usdMax: 5_000_000,
    itemCountRange: [2, 5], // Per tradeable item type
    goldRange: [50, 100],
    strategy: 'MARKET_MAKER' as BotStrategy,
  },
  PRO: {
    count: 17,
    usdMin: 10_000,
    usdMax: 100_000,
    itemCountRange: [1, 2],
    goldRange: [10, 50],
    strategy: 'TREND_FOLLOWER' as BotStrategy,
  },
  PLEB: {
    count: 80,
    usdMin: 10,
    usdMax: 1_000,
    itemCountRange: [0, 1],
    goldRange: [0, 10],
    strategy: 'RANDOM_TRADER' as BotStrategy,
  },
};

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

async function getOrCreateBots(): Promise<string[]> {
  // Get existing bot user IDs
  const existingBots = await prisma.tradingBot.findMany({
    select: { userId: true, id: true },
  });

  const existingCount = existingBots.length;
  const neededCount = TARGET_BOT_COUNT - existingCount;

  console.log(`Existing bots: ${existingCount}, Need to create: ${Math.max(0, neededCount)}`);

  const botUserIds = existingBots.map(b => b.userId);

  if (neededCount > 0) {
    for (let i = 0; i < neededCount; i++) {
      const idx = existingCount + i + 1;
      const strategy = pickStrategyForIndex(idx);

      const userId = await createBotUser(idx, strategy);
      botUserIds.push(userId);
      console.log(`Created bot #${idx} with strategy: ${strategy}`);
    }
  }

  return botUserIds;
}

function pickStrategyForIndex(index: number): BotStrategy {
  // First 3 are Whales -> MARKET_MAKER
  if (index <= TIERS.WHALE.count) return TIERS.WHALE.strategy;
  // Next 17 are Pros -> TREND_FOLLOWER
  if (index <= TIERS.WHALE.count + TIERS.PRO.count) return TIERS.PRO.strategy;
  // Rest are Plebs -> RANDOM_TRADER
  return TIERS.PLEB.strategy;
}

function getTierForIndex(index: number): 'WHALE' | 'PRO' | 'PLEB' {
  if (index <= TIERS.WHALE.count) return 'WHALE';
  if (index <= TIERS.WHALE.count + TIERS.PRO.count) return 'PRO';
  return 'PLEB';
}

async function createBotUser(index: number, strategy: BotStrategy): Promise<string> {
  const botId = `bot_${crypto.randomUUID()}`;

  await prisma.$transaction(async tx => {
    await tx.user.create({
      data: {
        id: botId,
        email: `bot_${index}_${Date.now()}@cryptohighway.internal`,
        username: `trader_${index}`,
        provider: 'SYSTEM',
        platform: 'SERVER',
        identities: {},
        status: 'ACTIVE',
        isBot: true,
      },
    });

    await tx.memoryCore.create({
      data: {
        userId: botId,
        usdBalance: new Prisma.Decimal(0), // Will be funded later
      },
    });

    const userRole = await tx.role.findUnique({ where: { name: 'USER' } });
    if (userRole) {
      await tx.userRole.create({
        data: {
          userId: botId,
          roleId: userRole.id,
          assignedBy: 'SYSTEM',
        },
      });
    }

    await tx.tradingBot.create({
      data: {
        userId: botId,
        strategy,
        isActive: true,
        config: {
          priceDeviation: 0.05,
          minQuantity: 1,
          maxQuantity: 5,
          marketOrderProbability: 0.3,
          minUsdBalance: 10,
        },
      },
    });
  });

  return botId;
}

async function fundBots(botUserIds: string[]) {
  console.log('\n--- Funding Bots ---');

  // Get tradeable items (non-currency items for scarcity)
  const tradePairs = await prisma.tradePair.findMany({
    where: { status: TradePairStatus.ACTIVE },
    include: { baseItem: true },
  });
  const tradeableItemIds = [...new Set(tradePairs.map(p => p.baseItemId))];

  // Get Gold item if exists (treat as currency, more generous)
  const goldItem = await prisma.item.findFirst({
    where: { name: { contains: 'Gold', mode: 'insensitive' } },
  });

  for (let i = 0; i < botUserIds.length; i++) {
    const userId = botUserIds[i];
    const tier = getTierForIndex(i + 1);
    const tierConfig = TIERS[tier];

    // Fund USD
    const targetUsd = randomInt(tierConfig.usdMin, tierConfig.usdMax);
    const memoryCore = await prisma.memoryCore.findUnique({ where: { userId } });

    if (memoryCore) {
      const currentUsd = Number(memoryCore.usdBalance);
      if (currentUsd < targetUsd) {
        const topUp = targetUsd - currentUsd;
        await prisma.memoryCore.update({
          where: { userId },
          data: { usdBalance: { increment: topUp } },
        });
        console.log(`Bot ${i + 1} (${tier}): +$${topUp.toLocaleString()} USD`);
      }
    }

    // Fund Items (scarcity logic)
    for (const itemId of tradeableItemIds) {
      // Skip Gold from scarce items, handle separately
      if (goldItem && itemId === goldItem.id) continue;

      const [minQty, maxQty] = tierConfig.itemCountRange;
      const targetQty = randomInt(minQty, maxQty);

      if (targetQty === 0) continue; // Plebs often get 0

      const existing = await prisma.userItem.findFirst({
        where: { userId, itemId },
      });

      const currentQty = existing?.quantity ?? 0;

      if (currentQty < targetQty) {
        await prisma.userItem.upsert({
          where: { user_item_unique_user_item: { userId, itemId, level: 0 } },
          create: { userId, itemId, quantity: targetQty, level: 0 },
          update: { quantity: { increment: targetQty - currentQty } },
        });
      }
    }

    // Fund Gold separately (more generous as currency)
    if (goldItem) {
      const [minGold, maxGold] = tierConfig.goldRange;
      const targetGold = randomInt(minGold, maxGold);

      if (targetGold > 0) {
        const existingGold = await prisma.userItem.findFirst({
          where: { userId, itemId: goldItem.id },
        });

        const currentGold = existingGold?.quantity ?? 0;

        if (currentGold < targetGold) {
          await prisma.userItem.upsert({
            where: { user_item_unique_user_item: { userId, itemId: goldItem.id, level: 0 } },
            create: { userId, itemId: goldItem.id, quantity: targetGold, level: 0 },
            update: { quantity: { increment: targetGold - currentGold } },
          });
        }
      }
    }
  }

  console.log('Funding complete!');
}

async function updateBotStrategies(botUserIds: string[]) {
  console.log('\n--- Updating Bot Strategies ---');

  for (let i = 0; i < botUserIds.length; i++) {
    const userId = botUserIds[i];
    const tier = getTierForIndex(i + 1);
    const tierConfig = TIERS[tier];

    await prisma.tradingBot.updateMany({
      where: { userId },
      data: { strategy: tierConfig.strategy },
    });
  }

  console.log('Strategy update complete!');
}

async function main() {
  console.log('=== Bot Funding & Scaling Script ===\n');

  const botUserIds = await getOrCreateBots();

  // Sort by creation order (assuming IDs are roughly ordered)
  // Actually, we should sort by createdAt. Let's fetch again properly.
  const sortedBots = await prisma.tradingBot.findMany({
    orderBy: { createdAt: 'asc' },
    select: { userId: true },
  });

  const sortedUserIds = sortedBots.map(b => b.userId);

  await fundBots(sortedUserIds);
  await updateBotStrategies(sortedUserIds);

  const summary = await prisma.tradingBot.groupBy({
    by: ['strategy'],
    _count: { id: true },
  });

  console.log('\n=== Summary ===');
  summary.forEach(s => console.log(`${s.strategy}: ${s._count.id} bots`));
  console.log('\nDone!');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
