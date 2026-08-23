/**
 * Top-up Bot Resources
 *
 * Gives bots USD, Gold, and Items based on their tier:
 * - Whale (ilk 10): $500k-$1M, 50-100 Gold, 10-20 item
 * - Pro (11-30): $100k-$300k, 10-30 Gold, 5-10 item
 * - Pleb (31+): $10k-$50k, 1-5 Gold, 1-3 item
 *
 * RUN: npx ts-node scripts/topup-bots.ts
 */

import { Prisma } from '@prisma/client';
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

// Tier configurations
const TIERS = {
  whale: {
    usd: [500000, 1000000],
    gold: [50, 100],
    items: [10, 20],
  },
  pro: {
    usd: [100000, 300000],
    gold: [10, 30],
    items: [5, 10],
  },
  pleb: {
    usd: [10000, 50000],
    gold: [1, 5],
    items: [1, 3],
  },
};

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function getTier(index: number): 'whale' | 'pro' | 'pleb' {
  if (index < 10) return 'whale';
  if (index < 30) return 'pro';
  return 'pleb';
}

async function main() {
  console.log('=== Top-up Bot Resources ===\n');

  // Get all active bots
  const bots = await prisma.tradingBot.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
    include: { user: { include: { memoryCore: true } } },
  });

  console.log(`Found ${bots.length} active bots\n`);

  // Get Gold item
  const goldItem = await prisma.item.findFirst({
    where: { name: { contains: 'Gold', mode: 'insensitive' } },
  });

  if (!goldItem) {
    console.error('Gold item not found!');
    return;
  }

  // Get all tradeable items (excluding Gold)
  const items = await prisma.item.findMany({
    where: {
      status: 'ACTIVE',
      id: { not: goldItem.id },
    },
  });

  console.log(`Found ${items.length} tradeable items (excluding Gold)\n`);

  let totalUsd = 0;
  let totalGold = 0;
  let totalItems = 0;

  for (let i = 0; i < bots.length; i++) {
    const bot = bots[i];
    const tier = getTier(i);
    const config = TIERS[tier];

    // Add USD
    const usdToAdd = randomInt(config.usd[0], config.usd[1]);
    await prisma.memoryCore.update({
      where: { userId: bot.userId },
      data: {
        usdBalance: { increment: new Prisma.Decimal(usdToAdd) },
      },
    });
    totalUsd += usdToAdd;

    // Add Gold
    const goldToAdd = randomInt(config.gold[0], config.gold[1]);
    await prisma.userItem.upsert({
      where: {
        user_item_unique_user_item: {
          userId: bot.userId,
          itemId: goldItem.id,
        },
      },
      create: {
        userId: bot.userId,
        itemId: goldItem.id,
        quantity: goldToAdd,
      },
      update: {
        quantity: { increment: goldToAdd },
      },
    });
    totalGold += goldToAdd;

    // Add random items
    const itemCount = randomInt(config.items[0], config.items[1]);
    const selectedItems = items.sort(() => Math.random() - 0.5).slice(0, itemCount);

    for (const item of selectedItems) {
      const qty = randomInt(1, 5);
      await prisma.userItem.upsert({
        where: {
          user_item_unique_user_item: {
            userId: bot.userId,
            itemId: item.id,
          },
        },
        create: {
          userId: bot.userId,
          itemId: item.id,
          quantity: qty,
        },
        update: {
          quantity: { increment: qty },
        },
      });
      totalItems += qty;
    }

    if (i < 10 || i % 20 === 0) {
      console.log(
        `Bot ${i + 1} (${tier}): +$${usdToAdd.toLocaleString()}, +${goldToAdd} Gold, +${selectedItems.length} items`,
      );
    }
  }

  console.log('\n=== Summary ===');
  console.log(`Bots topped up: ${bots.length}`);
  console.log(`Total USD added: $${totalUsd.toLocaleString()}`);
  console.log(`Total Gold added: ${totalGold}`);
  console.log(`Total Items added: ${totalItems}`);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
