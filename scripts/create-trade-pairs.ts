import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Trade pair oluşturma scripti.
 * NOT: Trade pair'ler sadece level 0 itemler için oluşturulur.
 * Level > 0 (refined) itemler marketplace'te al-sat yapılamaz.
 */
async function createTradePairs() {
  console.log('🔄 Tüm itemlar çekiliyor...');

  const items = await prisma.item.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, name: true },
  });

  console.log(`📦 ${items.length} item bulundu`);

  let created = 0;
  let existed = 0;

  for (const item of items) {
    const existing = await prisma.tradePair.findFirst({
      where: {
        baseItemId: item.id,
        quoteAsset: 'USD',
      },
    });

    if (existing) {
      existed++;
      continue;
    }

    await prisma.tradePair.create({
      data: {
        baseItemId: item.id,
        quoteAsset: 'USD',
        status: 'ACTIVE',
        minQuantity: 1,
        pricePrecision: 2,
      },
    });

    created++;
    console.log(`✅ ${item.name} için TradePair oluşturuldu`);
  }

  console.log(`\n🎉 Tamamlandı! ${created} yeni, ${existed} zaten vardı.`);
}

createTradePairs()
  .catch(e => {
    console.error('❌ Hata:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
