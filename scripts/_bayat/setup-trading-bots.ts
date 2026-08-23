/**
 * Trading Bot Setup Script
 *
 * Creates bot users with memoryCores and items for marketplace trading simulation.
 *
 * Usage: npx ts-node scripts/setup-trading-bots.ts [count] [minUsd] [maxUsd]
 *
 * Example: npx ts-node scripts/setup-trading-bots.ts 50 5000 50000
 */

import prisma from '../../src/core/config/db';
import { v4 as uuidv4 } from 'uuid';
import { BotStrategy, Prisma } from '@prisma/client';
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

const DEFAULT_BOT_CONFIG = {
  minQuantity: 1,
  maxQuantity: 10,
  minUsdBalance: 100,
  priceDeviation: 0.05,
  marketOrderProbability: 0.3,
};

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickStrategy(): BotStrategy {
  const strategies: BotStrategy[] = ['MARKET_MAKER', 'RANDOM_TRADER', 'TREND_FOLLOWER'];
  const weights = [30, 50, 20]; // Distribution
  const total = weights.reduce((a, b) => a + b, 0);
  const rand = Math.random() * total;
  let cumulative = 0;

  for (let i = 0; i < strategies.length; i++) {
    cumulative += weights[i];
    if (rand <= cumulative) return strategies[i];
  }
  return 'RANDOM_TRADER';
}

async function createBotUser(index: number, usdBalance: number): Promise<string> {
  const botId = `bot_${uuidv4()}`;

  const user = await prisma.user.create({
    data: {
      id: botId,
      email: `bot_${index}@cryptohighway.internal`,
      username: `trader_${index}`,
      provider: 'SYSTEM',
      platform: 'SERVER',
      identities: {},
      status: 'ACTIVE',
      isBot: true,
    },
  });

  await prisma.memoryCore.create({
    data: {
      userId: user.id,
      usdBalance: new Prisma.Decimal(usdBalance),
    },
  });

  const userRole = await prisma.role.findUnique({ where: { name: 'USER' } });
  if (userRole) {
    await prisma.userRole.create({
      data: {
        userId: user.id,
        roleId: userRole.id,
        assignedBy: 'SYSTEM',
      },
    });
  }

  return user.id;
}

async function seedBotItems(userId: string, items: { id: string }[]): Promise<void> {
  for (const item of items) {
    const quantity = randomInt(10, 100);
    await prisma.userItem.upsert({
      where: {
        user_item_unique_user_item: {
          userId,
          itemId: item.id,
        },
      },
      update: {
        quantity: { increment: quantity },
      },
      create: {
        userId,
        itemId: item.id,
        quantity,
      },
    });
  }
}

async function main() {
  const args = process.argv.slice(2);
  const count = parseInt(args[0]) || 50;
  const minUsd = parseInt(args[1]) || 5000;
  const maxUsd = parseInt(args[2]) || 50000;

  console.log(`\n🤖 Starting Trading Bot Setup`);
  console.log(`   Count: ${count} bots`);
  console.log(`   USD Range: $${minUsd.toLocaleString()} - $${maxUsd.toLocaleString()}`);
  console.log('');

  // Check for existing bots
  const existingBots = await prisma.tradingBot.count();
  if (existingBots > 0) {
    console.log(`❌ ${existingBots} bots already exist. Delete them first with:`);
    console.log('   DELETE FROM "TradingBot"; DELETE FROM "User" WHERE "isBot" = true;');
    process.exit(1);
  }

  // Get all active items for inventory seeding
  const items = await prisma.item.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, name: true },
  });
  console.log(`📦 Found ${items.length} active items for inventory seeding`);

  const createdBots: string[] = [];
  const strategyCount = { MARKET_MAKER: 0, RANDOM_TRADER: 0, TREND_FOLLOWER: 0 };

  console.log('\n🚀 Creating bots...\n');

  for (let i = 1; i <= count; i++) {
    try {
      const usdBalance = randomInt(minUsd, maxUsd);
      const userId = await createBotUser(i, usdBalance);
      const strategy = pickStrategy();

      await prisma.tradingBot.create({
        data: {
          userId,
          strategy,
          isActive: true,
          config: DEFAULT_BOT_CONFIG as unknown as Prisma.JsonObject,
        },
      });

      // Give each bot 2-5 random items
      const botItems = items
        .sort(() => Math.random() - 0.5)
        .slice(0, randomInt(2, Math.min(5, items.length)));
      await seedBotItems(userId, botItems);

      strategyCount[strategy]++;
      createdBots.push(userId);

      if (i % 10 === 0 || i === count) {
        process.stdout.write(`   ✅ Created ${i}/${count} bots\r`);
      }
    } catch (error: any) {
      console.error(`\n❌ Error creating bot ${i}: ${error.message}`);
    }
  }

  console.log('\n\n📊 Bot Strategy Distribution:');
  console.log(
    `   Market Maker:   ${strategyCount.MARKET_MAKER} (${Math.round((strategyCount.MARKET_MAKER / count) * 100)}%)`,
  );
  console.log(
    `   Random Trader:  ${strategyCount.RANDOM_TRADER} (${Math.round((strategyCount.RANDOM_TRADER / count) * 100)}%)`,
  );
  console.log(
    `   Trend Follower: ${strategyCount.TREND_FOLLOWER} (${Math.round((strategyCount.TREND_FOLLOWER / count) * 100)}%)`,
  );

  console.log(`\n✅ Successfully created ${createdBots.length} trading bots!`);
  console.log('\n📋 Next steps:');
  console.log('   1. Run the worker: npm run worker');
  console.log('   2. Bots will automatically trade every 5 minutes');
  console.log('   3. Monitor with: GET /admin/bots');
  console.log('   4. Manual run: POST /admin/bots/run-all\n');

  await prisma.$disconnect();
}

main().catch(async error => {
  console.error('Fatal error:', error);
  await prisma.$disconnect();
  process.exit(1);
});
