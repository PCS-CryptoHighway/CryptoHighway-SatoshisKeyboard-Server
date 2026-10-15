import { PrismaClient } from '@prisma/client';
import sharedPrisma from '../core/config/db';

// 🔴 KENDİ İSTEMCİSİ YOK — PAYLAŞILAN SINGLETON (2026-08-29).
// Kapatılmayan her `new PrismaClient()` süit boyunca bir Postgres
// bağlantısı tutar; `max_connections=100` tavanına varınca SUÇSUZ
// testler `too many clients` ile kırmızıya döner (ölçüldü: iki koşumda
// 18 ve 86 kırmızı, KURBANLAR FARKLI). Teardown zaten singleton'ı
// `$disconnect` ediyor — ikinci bir kapatma kapısı açılmaz.
const prisma = sharedPrisma;

/**
 * Grants ATACK_MASTER (Attack Master) at Primal +0 (internal level: 11010) 
 * to user 'decision' and equips it for LFA.
 */
async function main() {
  console.log('🔍 Finding user "decision"...');
  
  const user = await prisma.user.findUnique({
    where: { username: 'decision' },
  });
  
  if (!user) {
    console.error('❌ User "decision" not found!');
    
    // List all users for reference
    const allUsers = await prisma.user.findMany({
      select: { id: true, username: true, email: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    console.log(`\n📋 All users (${allUsers.length}):`);
    for (const u of allUsers) {
      console.log(`  - ${u.username} (${u.email}) [${u.id}]`);
    }
    return;
  }
  
  console.log(`✅ Found user: ${user.username} (${user.id})`);
  
  // List user roles
  const roles = await prisma.userRole.findMany({
    where: { userId: user.id },
    include: { role: true },
  });
  console.log(`\n📋 Roles for ${user.username}:`);
  for (const r of roles) {
    console.log(`  - ${r.role.name} (${r.role.status})`);
  }
  
  // 1. Ensure ATACK_MASTER exists in Item table (seed it if missing)
  console.log('\n🌱 Ensuring ATACK_MASTER exists...');
  const lfaGame = await prisma.game.findUnique({ where: { gameCode: 'LFA' } });
  if (!lfaGame) {
    console.error('❌ LFA Game not found! Run master-items seed first.');
    return;
  }
  
  const item = await prisma.item.upsert({
    where: { itemCode: 'ATACK_MASTER' },
    update: {},
    create: {
      name: 'Attack Master',
      itemCode: 'ATACK_MASTER',
      description: 'The Controller. Amplifies all combo damage by its enhancement level.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/6941/6941697.png',
      status: 'ACTIVE',
      consumable: false,
      metadata: { type: 'Controller', stat: 'comboDamageBonus' },
      gameId: lfaGame.id,
    },
  });
  console.log(`✅ ATACK_MASTER ready (${item.id})`);
  
  // 2. Grant Primal +0 (internal level: 11010) to user
  const PRIMAL_LEVEL = 11010; // Primal +0
  console.log(`\n🎁 Granting ATACK_MASTER at Primal +0 (level ${PRIMAL_LEVEL})...`);
  
  const userItem = await prisma.userItem.upsert({
    where: {
      user_item_unique_user_item: {
        userId: user.id,
        itemId: item.id,
        level: PRIMAL_LEVEL,
      },
    },
    update: { quantity: 1 },
    create: {
      userId: user.id,
      itemId: item.id,
      level: PRIMAL_LEVEL,
      quantity: 1,
      // Tohum verisi — köken AÇIKÇA yazılır, şema varsayılanına bırakılmaz.
      origin: 'EARNED',
      acquisition: 'UNKNOWN',
    },
  });
  console.log(`✅ UserItem created: ${userItem.id} (level ${PRIMAL_LEVEL})`);
  
  // 3. Equip it for LFA
  console.log('\n⚔️ Equipping for LFA...');
  await prisma.userItemEquipment.upsert({
    where: {
      userItemId_gameSlug: {
        userItemId: userItem.id,
        gameSlug: 'lfa',
      },
    },
    update: {},
    create: {
      userId: user.id,
      userItemId: userItem.id,
      gameSlug: 'lfa',
      slot: 0,
    },
  });
  console.log('✅ Equipped in LFA slot 0!');
  
  // Summary
  console.log('\n' + '='.repeat(50));
  console.log(`🏆 DONE: ${user.username} now has ATACK_MASTER | Attack Master | Primal +0`);
  console.log(`   Internal Level: ${PRIMAL_LEVEL}`);
  console.log(`   comboDamageBonus: ${PRIMAL_LEVEL} (every tap = +${PRIMAL_LEVEL} extra combo)`);
  console.log('='.repeat(50));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
