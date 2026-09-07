import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const USER_ID = 'KFlCr4bv35P6YJYcRwbe2yc2Onl2';
  const AMOUNT = 100;

  console.log('Fetching all items...');
  const allItems = await prisma.item.findMany();

  if (allItems.length === 0) {
    console.log('No items found in the database.');
    return;
  }

  console.log(`Found ${allItems.length} items. Adding ${AMOUNT} of each to user ${USER_ID}...`);

  let addedCount = 0;

  for (const item of allItems) {
    // Upsert to either add or update quantity
    await prisma.userItem.upsert({
      where: {
        user_item_unique_user_item: {
          userId: USER_ID,
          itemId: item.id,
          level: 0,
        },
      },
      create: {
        userId: USER_ID,
        itemId: item.id,
        quantity: AMOUNT,
        level: 0,
        // Geliştirici aleti — köken AÇIKÇA yazılır; şema varsayılanına
        // bırakılan alan bir karar değil bir kazadır.
        origin: 'EARNED',
        acquisition: 'UNKNOWN',
      },
      update: {
        quantity: { increment: AMOUNT },
      },
    });
    addedCount++;
  }

  console.log(`Successfully added/updated ${addedCount} distinct items for user ${USER_ID}.`);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
