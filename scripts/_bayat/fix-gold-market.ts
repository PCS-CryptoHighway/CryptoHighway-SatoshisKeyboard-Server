/**
 * Gold Market Fix Script
 *
 * Problems:
 * 1. Gold price is $1 but should be ~$10,000
 * 2. No SELL orders for Gold
 * 3. Massive BUY wall at $1 needs to be cancelled
 *
 * RUN: npx ts-node scripts/fix-gold-market.ts
 */

import { Prisma, MarketOrderStatus } from '@prisma/client';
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

const GOLD_TARGET_PRICE = 10000; // Target price: 1 Gold = $10,000 USD

async function main() {
  console.log('=== Gold Market Fix Script ===\n');

  // 1. Find Gold item
  const goldItem = await prisma.item.findFirst({
    where: { name: { contains: 'Gold', mode: 'insensitive' } },
  });

  if (!goldItem) {
    console.error('Gold item not found!');
    return;
  }

  console.log(`Found Gold item: ${goldItem.id}`);

  // 2. Find Gold/USD trade pair
  const goldUsdPair = await prisma.tradePair.findFirst({
    where: {
      baseItemId: goldItem.id,
      quoteAsset: 'USD',
    },
  });

  if (!goldUsdPair) {
    console.error('Gold/USD trade pair not found!');
    return;
  }

  console.log(`Found Gold/USD pair: ${goldUsdPair.id}`);
  console.log(`Current lastPrice: $${goldUsdPair.lastPrice}`);

  // 3. Cancel all OPEN/PARTIAL orders for Gold/USD (the $1 buy wall)
  console.log('\nCancelling all open Gold/USD orders...');

  const cancelResult = await prisma.marketOrder.updateMany({
    where: {
      tradePairId: goldUsdPair.id,
      status: { in: [MarketOrderStatus.OPEN, MarketOrderStatus.PARTIAL] },
    },
    data: {
      status: MarketOrderStatus.CANCELLED,
      cancelledAt: new Date(),
    },
  });

  console.log(`Cancelled ${cancelResult.count} orders.`);

  // 4. Release all fund reservations for cancelled orders
  // (This is important so bots get their money back)
  console.log('Releasing fund reservations...');

  // Get cancelled orders with reserved amounts
  const cancelledOrders = await prisma.marketOrder.findMany({
    where: {
      tradePairId: goldUsdPair.id,
      status: MarketOrderStatus.CANCELLED,
      reservedAmount: { not: null },
    },
    select: { userId: true, reservedAmount: true, side: true },
  });

  // For BUY orders, release USD back to memoryCore
  for (const order of cancelledOrders) {
    if (order.side === 'BUY' && order.reservedAmount) {
      await prisma.memoryCore.update({
        where: { userId: order.userId },
        data: {
          usdReserved: { decrement: order.reservedAmount },
        },
      });
    }
  }

  console.log(`Released reservations for ${cancelledOrders.length} orders.`);

  // 5. Update Gold/USD lastPrice to target price
  console.log(`\nUpdating Gold/USD lastPrice to $${GOLD_TARGET_PRICE}...`);

  await prisma.tradePair.update({
    where: { id: goldUsdPair.id },
    data: {
      lastPrice: new Prisma.Decimal(GOLD_TARGET_PRICE),
      volume24h: new Prisma.Decimal(0), // Reset volume
      priceChange24h: new Prisma.Decimal(0),
      high24h: new Prisma.Decimal(GOLD_TARGET_PRICE),
      low24h: new Prisma.Decimal(GOLD_TARGET_PRICE),
    },
  });

  console.log('Gold/USD price updated!');

  // 6. Give more Gold to bots (especially Whales and Pros who can sell)
  console.log('\nDistributing Gold to bots...');

  const bots = await prisma.tradingBot.findMany({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
    select: { userId: true },
  });

  let goldDistributed = 0;

  for (let i = 0; i < bots.length; i++) {
    const userId = bots[i].userId;
    let goldToGive = 0;

    // Whale bots (first 3) get more Gold
    if (i < 3) {
      goldToGive = randomInt(50, 100);
    }
    // Pro bots (next 17) get moderate Gold
    else if (i < 20) {
      goldToGive = randomInt(10, 30);
    }
    // Pleb bots get small amount
    else {
      goldToGive = randomInt(0, 5);
    }

    if (goldToGive > 0) {
      await prisma.userItem.upsert({
        where: { user_item_unique_user_item: { userId, itemId: goldItem.id } },
        create: { userId, itemId: goldItem.id, quantity: goldToGive },
        update: { quantity: { increment: goldToGive } },
      });
      goldDistributed += goldToGive;
    }
  }

  console.log(`Distributed ${goldDistributed} Gold to bots.`);

  // 7. Summary
  console.log('\n=== Summary ===');
  console.log(`- Cancelled orders: ${cancelResult.count}`);
  console.log(`- New Gold/USD price: $${GOLD_TARGET_PRICE}`);
  console.log(`- Gold distributed: ${goldDistributed}`);
  console.log('\nDone! Bots will now trade Gold around $10,000.');
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
