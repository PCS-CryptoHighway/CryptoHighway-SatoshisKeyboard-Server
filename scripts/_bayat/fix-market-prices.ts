/**
 * Fix Market Prices
 *
 * Cancels absurd orders (way off fair value) and resets prices.
 *
 * Problem: SpeedMaster/Gold = 2,500 Gold but SpeedMaster/USD = $1,238
 * If Gold = $10,000, then 2,500 Gold = $25M which is absurd!
 *
 * This script:
 * 1. Cancels all orders on Item/Gold pairs that are way off
 * 2. Sets reasonable lastPrice based on USD pair price / Gold price
 *
 * RUN: npx ts-node scripts/fix-market-prices.ts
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

// Target Gold price
const GOLD_USD_TARGET = 10000;

async function main() {
  console.log('=== Fix Market Prices ===\n');

  // 1. Get all trade pairs
  const pairs = await prisma.tradePair.findMany({
    include: { baseItem: true, quoteItem: true },
  });

  console.log(`Found ${pairs.length} trade pairs\n`);

  // 2. Find Gold/USD pair and fix its price
  const goldUsdPair = pairs.find(
    p => p.baseItem.name.toLowerCase().includes('gold') && p.quoteAsset === 'USD',
  );

  if (goldUsdPair) {
    console.log('Fixing Gold/USD pair...');

    // Cancel all OPEN/PARTIAL orders on Gold/USD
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
    console.log(`  Cancelled ${cancelResult.count} Gold/USD orders`);

    // Set lastPrice to target
    await prisma.tradePair.update({
      where: { id: goldUsdPair.id },
      data: {
        lastPrice: new Prisma.Decimal(GOLD_USD_TARGET),
        high24h: new Prisma.Decimal(GOLD_USD_TARGET),
        low24h: new Prisma.Decimal(GOLD_USD_TARGET),
      },
    });
    console.log(`  Set Gold/USD lastPrice to $${GOLD_USD_TARGET}\n`);
  }

  // 3. Fix all Item/Gold pairs
  const goldItemPairs = pairs.filter(
    p => p.quoteAsset === 'ITEM' && p.quoteItem?.name.toLowerCase().includes('gold'),
  );

  console.log(`Found ${goldItemPairs.length} Item/Gold pairs to fix\n`);

  for (const pair of goldItemPairs) {
    const itemName = pair.baseItem.name;

    // Find the USD pair for same item
    const usdPair = pairs.find(p => p.baseItemId === pair.baseItemId && p.quoteAsset === 'USD');

    if (!usdPair) {
      console.log(`  ${itemName}/Gold: No USD pair found, skipping`);
      continue;
    }

    const usdPrice = usdPair.lastPrice ? Number(usdPair.lastPrice) : 0;

    // Calculate fair Gold price: USD price / Gold USD price
    const fairGoldPrice = usdPrice / GOLD_USD_TARGET;

    // Round to reasonable precision
    const roundedGoldPrice = Math.max(0.01, Number(fairGoldPrice.toFixed(3)));

    console.log(`${itemName}:`);
    console.log(`  USD price: $${usdPrice}`);
    console.log(`  Fair Gold price: ${roundedGoldPrice} Gold`);
    console.log(`  Current Gold price: ${pair.lastPrice}`);

    // Cancel all absurd orders on this pair
    const cancelResult = await prisma.marketOrder.updateMany({
      where: {
        tradePairId: pair.id,
        status: { in: [MarketOrderStatus.OPEN, MarketOrderStatus.PARTIAL] },
      },
      data: {
        status: MarketOrderStatus.CANCELLED,
        cancelledAt: new Date(),
      },
    });
    console.log(`  Cancelled ${cancelResult.count} orders`);

    // Set fair price
    await prisma.tradePair.update({
      where: { id: pair.id },
      data: {
        lastPrice: new Prisma.Decimal(roundedGoldPrice),
        high24h: new Prisma.Decimal(roundedGoldPrice),
        low24h: new Prisma.Decimal(roundedGoldPrice),
      },
    });
    console.log(`  Set lastPrice to ${roundedGoldPrice} Gold\n`);
  }

  console.log('=== Done ===');
  console.log('Market prices have been fixed. Run boost-bots.ts next.');
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
