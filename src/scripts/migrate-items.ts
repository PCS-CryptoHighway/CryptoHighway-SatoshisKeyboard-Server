import prisma from '../core/config/db';

/**
 * Production DB migration script.
 * 1. ITM_012 → REFINE_MASTER (itemCode + name + description)
 * 2. Çoklayıcı → AttackMaster (name)
 * 3. Create scroll items if missing
 */
async function main() {
  console.log('🔧 Production DB Migration — Starting\n');

  // 1. Rename ITM_012 → REFINE_MASTER
  const refine = await prisma.item.updateMany({
    where: { itemCode: 'ITM_012' },
    data: {
      itemCode: 'REFINE_MASTER',
      name: 'RefineMaster',
      description: 'Refinement level kilidini açar. Bu item olmadan hedef seviyeye basılamaz. Kendisi kilitten muaftır.',
    },
  });
  console.log(`✅ ITM_012 → REFINE_MASTER: ${refine.count} updated`);

  // 2. Rename Çoklayıcı → AttackMaster
  const attack = await prisma.item.updateMany({
    where: { itemCode: 'ATACK_MASTER' },
    data: { name: 'AttackMaster' },
  });
  console.log(`✅ Çoklayıcı → AttackMaster: ${attack.count} updated`);

  // 3. Create scroll items if they don't exist
  // Find any game and category that exist
  const anyGame = await prisma.game.findFirst();
  const anyCategory = await prisma.category.findFirst();

  if (!anyGame || !anyCategory) {
    console.log('❌ No game or category found — cannot create scrolls');
    return;
  }

  for (const scroll of [
    {
      itemCode: 'REFINEMENT_COPY_SCROLL',
      name: 'Copy Scroll',
      desc: 'Kurban yerine kullanılır. Sadece Standard +0→+9 arası.',
    },
    {
      itemCode: 'REFINEMENT_BOOST_SCROLL',
      name: 'Boost Scroll',
      desc: 'Refinement başarı şansını +%5 artırır. Max 5 adet kullanılabilir.',
    },
  ]) {
    const existing = await prisma.item.findUnique({ where: { itemCode: scroll.itemCode } });
    if (!existing) {
      await prisma.item.create({
        data: {
          gameId: anyGame.id,
          categoryId: anyCategory.id,
          name: scroll.name,
          itemCode: scroll.itemCode,
          description: scroll.desc,
          imageUrl: 'https://placehold.co/200x200?text=Scroll',
          consumable: true,
          status: 'ACTIVE',
        },
      });
      console.log(`📜 Created: ${scroll.name}`);
    } else {
      console.log(`📜 Already exists: ${scroll.name}`);
    }
  }

  // 4. Grant scrolls to decision user
  const USER_ID = 'UgNBrIcUmjP1TizoNiqbJE7alHz1';
  for (const code of ['REFINEMENT_COPY_SCROLL', 'REFINEMENT_BOOST_SCROLL']) {
    const scroll = await prisma.item.findUnique({ where: { itemCode: code } });
    if (scroll) {
      await prisma.userItem.upsert({
        where: { user_item_unique_user_item: { userId: USER_ID, itemId: scroll.id, level: 0 } },
        update: { quantity: { increment: 1000 } },
        create: { userId: USER_ID, itemId: scroll.id, level: 0, quantity: 1000 },
      });
      console.log(`📜 Granted ${scroll.name} x1,000 to decision`);
    }
  }

  // 5. Verify final state
  const items = await prisma.item.findMany({
    where: { itemCode: { in: ['REFINE_MASTER', 'ATACK_MASTER', 'REFINEMENT_COPY_SCROLL', 'REFINEMENT_BOOST_SCROLL'] } },
    select: { itemCode: true, name: true },
  });
  console.log('\n📋 Verified items:');
  items.forEach((i) => console.log(`   ${i.itemCode} → ${i.name}`));

  console.log('\n🏆 Migration DONE');
}

main()
  .catch((e) => console.error('❌ ERROR:', e.message))
  .finally(() => prisma.$disconnect());
