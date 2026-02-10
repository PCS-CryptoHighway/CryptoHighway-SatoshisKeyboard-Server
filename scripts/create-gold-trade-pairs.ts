import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * GOLD item'ı ile tüm diğer itemler arasında TradePair oluşturur.
 * Bu sayede kullanıcılar GOLD ile diğer itemleri alıp satabilir.
 *
 * NOT: Trade pair'ler sadece level 0 itemler için geçerlidir.
 * Level > 0 (refined) itemler marketplace'te al-sat yapılamaz.
 *
 * Örnek: SILVER/GOLD, DIAMOND/GOLD, POTION/GOLD vb.
 */
async function createGoldTradePairs() {
  console.log('🔄 GOLD item aranıyor...');

  // GOLD item'ını bul (code veya name ile)
  const goldItem = await prisma.item.findFirst({
    where: {
      OR: [{ itemCode: 'GOLD' }, { name: { contains: 'GOLD', mode: 'insensitive' } }],
      status: 'ACTIVE',
    },
    select: { id: true, name: true, itemCode: true },
  });

  if (!goldItem) {
    console.error('❌ GOLD item bulunamadı! Önce GOLD item oluşturun.');
    console.log(
      '💡 İpucu: Item tablosunda code="GOLD" veya name içinde "GOLD" geçen bir item olmalı.',
    );
    process.exit(1);
  }

  console.log(`✅ GOLD item bulundu: ${goldItem.name} (${goldItem.id})`);
  console.log('🔄 Tüm diğer itemlar çekiliyor...');

  // GOLD hariç tüm aktif itemları çek
  const items = await prisma.item.findMany({
    where: {
      status: 'ACTIVE',
      id: { not: goldItem.id }, // GOLD kendisiyle pair olmaz
    },
    select: { id: true, name: true },
  });

  console.log(`📦 ${items.length} item bulundu (GOLD hariç)`);

  let created = 0;
  let existed = 0;

  for (const item of items) {
    // baseItem = diğer item, quoteAsset = ITEM, quoteItemId = GOLD
    // Yani: SILVER/GOLD, DIAMOND/GOLD şeklinde
    const existing = await prisma.tradePair.findFirst({
      where: {
        baseItemId: item.id,
        quoteAsset: 'ITEM',
        quoteItemId: goldItem.id,
      },
    });

    if (existing) {
      existed++;
      continue;
    }

    await prisma.tradePair.create({
      data: {
        baseItemId: item.id,
        quoteAsset: 'ITEM',
        quoteItemId: goldItem.id,
        status: 'ACTIVE',
        minQuantity: 1,
        pricePrecision: 6, // Item-to-item için daha fazla hassasiyet
      },
    });

    created++;
    console.log(`✅ ${item.name}/GOLD TradePair oluşturuldu`);
  }

  console.log(`\n🎉 Tamamlandı! ${created} yeni pair, ${existed} zaten vardı.`);
  console.log(`\n📊 Artık kullanıcılar şunları yapabilir:`);
  console.log(`   - GOLD karşılığında diğer itemları ALIP SATABİLİR`);
  console.log(`   - Örn: 10 SILVER'ı 5 GOLD'a satmak`);
}

createGoldTradePairs()
  .catch(e => {
    console.error('❌ Hata:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
