import prisma from '../core/config/db';
import { Decimal } from '@prisma/client/runtime/library';

// FIX (audit LOW): prod-guard — bu script test item'larını HARDCODED bir user'a grant eder;
// prod'a karşı kazara çalıştırılırsa o kullanıcının ekonomisini bozar. Bilinçli override için
// ALLOW_PROD_SCRIPT=1 gerekir. (migrate-items.ts kasıtlı prod-sync olduğundan guard'lanmadı.)
if (process.env.NODE_ENV === 'production' && process.env.ALLOW_PROD_SCRIPT !== '1') {
  console.error(
    '[grant-test-items] Refusing to run in production. Set ALLOW_PROD_SCRIPT=1 to override.',
  );
  process.exit(1);
}

const USER_ID = 'UgNBrIcUmjP1TizoNiqbJE7alHz1';
const STANDARD = 0;
const PARAGON = 10;
const ANCIENT = 1010;
const PRIMAL = 11010;

async function main() {
  console.log('🔧 Starting inventory grant for user: decision');

  // 0. Create scroll items if they don't exist
  for (const scroll of [
    { itemCode: 'REFINEMENT_COPY_SCROLL', name: 'Copy Scroll', desc: 'Kurban yerine kullanılır. Sadece Standard +0→+9 arası.' },
    { itemCode: 'REFINEMENT_BOOST_SCROLL', name: 'Boost Scroll', desc: 'Refinement başarı şansını +%5 artırır. Max 5 adet.' },
  ]) {
    const existing = await prisma.item.findUnique({ where: { itemCode: scroll.itemCode } });
    if (!existing) {
      // Find LFA game for category
      const game = await prisma.game.findFirst({ where: { slug: 'lfa-core' } });
      const category = await prisma.category.findFirst();
      if (game && category) {
        await prisma.item.create({
          data: {
            gameId: game.id,
            categoryId: category.id,
            name: scroll.name,
            itemCode: scroll.itemCode,
            description: scroll.desc,
            imageUrl: 'https://placehold.co/200x200?text=Scroll',
            consumable: true,
            status: 'ACTIVE',
          },
        });
        console.log('📜 Created:', scroll.name);
      }
    } else {
      console.log('📜 Already exists:', scroll.name);
    }
  }

  // 1. Non-consumable items — grant at all 4 tiers
  const items = await prisma.item.findMany({ where: { status: 'ACTIVE', consumable: false } });
  console.log(`\n📦 Found ${items.length} non-consumable items`);

  const tiers = [
    { level: STANDARD, qty: 100, label: 'Standard +0' },
    { level: PARAGON, qty: 100, label: 'Paragon +0' },
    { level: ANCIENT, qty: 100, label: 'Ancient +0' },
    { level: PRIMAL, qty: 1, label: 'Primal Ancient' },
  ];

  for (const item of items) {
    for (const tier of tiers) {
      await prisma.userItem.upsert({
        where: {
          user_item_unique_user_item: {
            userId: USER_ID,
            itemId: item.id,
            level: tier.level,
          },
        },
        update: { quantity: { increment: tier.qty } },
        // Test verisi — kazanım rozeti kavramı yok; köken AÇIKÇA yazılır
        // (şema varsayılanına bırakılan alan bir karar değil bir kazadır).
        create: {
          userId: USER_ID,
          itemId: item.id,
          level: tier.level,
          quantity: tier.qty,
          origin: 'EARNED', acquisition: 'UNKNOWN',
        },
      });
    }
    console.log('  ✅', item.name, '— 100 Std, 100 Par, 100 Anc, 1 Primal');
  }

  // 2. GOLD x 100,000
  const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  if (gold) {
    await prisma.userItem.upsert({
      where: { user_item_unique_user_item: { userId: USER_ID, itemId: gold.id, level: 0 } },
      update: { quantity: { increment: 100000 } },
      create: { userId: USER_ID, itemId: gold.id, level: 0, quantity: 100000, origin: 'EARNED', acquisition: 'UNKNOWN' },
    });
    console.log('\n🪙 GOLD x100,000');
  }

  // 3. Scrolls x 1,000
  for (const code of ['REFINEMENT_COPY_SCROLL', 'REFINEMENT_BOOST_SCROLL']) {
    const scroll = await prisma.item.findUnique({ where: { itemCode: code } });
    if (scroll) {
      await prisma.userItem.upsert({
        where: { user_item_unique_user_item: { userId: USER_ID, itemId: scroll.id, level: 0 } },
        update: { quantity: { increment: 1000 } },
        create: { userId: USER_ID, itemId: scroll.id, level: 0, quantity: 1000, origin: 'EARNED', acquisition: 'UNKNOWN' },
      });
      console.log('📜', scroll.name, 'x1,000');
    }
  }

  // 4. P1X: $250B via MemoryCore MAIN pool
  const mc = await prisma.memoryCore.findUnique({ where: { userId: USER_ID } });
  if (mc) {
    await prisma.memoryCorePoolBalance.update({
      where: { memoryCoreId_pool: { memoryCoreId: mc.id, pool: 'MAIN' } },
      data: { p1xBalance: { increment: new Decimal('250000000000') } },
    });
    await prisma.memoryCore.update({
      where: { id: mc.id },
      data: { p1xBalance: { increment: new Decimal('250000000000') } },
    });
    console.log('💰 $250B P1X added');
  } else {
    console.log('⚠️ MemoryCore not found for this user!');
  }

  // 5. Verify
  const count = await prisma.userItem.count({ where: { userId: USER_ID } });
  console.log(`\n🏆 DONE — ${count} total item stacks in inventory`);
}

main()
  .catch((e) => console.error('❌ ERROR:', e.message))
  .finally(() => prisma.$disconnect());
