import { PrismaClient } from '@prisma/client';
import { cancelMarketOrder } from '../../src/features/marketplace/order/market.order.service';
import logger from '../../src/core/config/logger';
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

const prisma = new PrismaClient();

async function main() {
  const cutoffTime = new Date(Date.now() - 60 * 60 * 1000); // 1 hour ago
  console.log(`Searching for OPEN orders created before ${cutoffTime.toISOString()}...`);

  const orders = await prisma.marketOrder.findMany({
    where: {
      status: 'OPEN',
      createdAt: {
        lt: cutoffTime,
      },
    },
    select: {
      id: true,
      userId: true,
      createdAt: true,
    },
  });

  console.log(`Found ${orders.length} orders to cancel.`);

  if (orders.length === 0) {
    console.log('No orders to cancel.');
    return;
  }

  let successCount = 0;
  let failCount = 0;

  for (const order of orders) {
    try {
      console.log(`Cancelling order ${order.id} (User: ${order.userId})...`);

      // We masquerade as the user to cancel their own order
      await cancelMarketOrder({
        orderId: order.id,
        userId: order.userId,
      });

      successCount++;
    } catch (error) {
      console.error(`Failed to cancel order ${order.id}:`, error);
      failCount++;
    }
  }

  console.log('------------------------------------------------');
  console.log(`Finished processing orders.`);
  console.log(`Success: ${successCount}`);
  console.log(`Failed: ${failCount}`);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
