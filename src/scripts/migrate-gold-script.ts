import prisma from '../core/config/db';

async function migrateGoldByCode() {
  try {
    const goldItem = await prisma.item.findUnique({
      where: { itemCode: 'GOLD' },
    });

    if (!goldItem) {
      console.error("HATA: 'GOLD' koduna sahip item veritabanında bulunamadı.");
      return;
    }

    const wallets = await prisma.wallet.findMany({
      where: {
        OR: [{ goldBalance: { gt: 0 } }, { goldReserved: { gt: 0 } }],
      },
    });

    console.log(`${wallets.length} cüzdan için taşıma başlıyor...`);

    for (const wallet of wallets) {
      const totalQuantity = Number(wallet.goldBalance) + Number(wallet.goldReserved);

      if (totalQuantity > 0) {
        await prisma.$transaction([
          prisma.userItem.upsert({
            where: {
              user_item_unique_user_item: {
                userId: wallet.userId,
                itemId: goldItem.id,
              },
            },
            update: {
              quantity: {
                increment: totalQuantity,
              },
            },
            create: {
              userId: wallet.userId,
              itemId: goldItem.id,
              quantity: totalQuantity,
            },
          }),
          prisma.wallet.update({
            where: { id: wallet.id },
            data: {
              goldBalance: 0,
              goldReserved: 0,
            },
          }),
        ]);
      }
    }

    console.log('İşlem başarıyla tamamlandı.');
  } catch (error) {
    console.error('Migration hatası:', error);
  } finally {
    await prisma.$disconnect();
  }
}

migrateGoldByCode();
