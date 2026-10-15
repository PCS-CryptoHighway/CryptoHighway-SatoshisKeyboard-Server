import prisma from '../core/config/db';
import { Decimal } from '@prisma/client/runtime/library';

const USER_ID = 'UgNBrIcUmjP1TizoNiqbJE7alHz1';

/**
 * FULL PRODUCTION SYNC
 * Local DB'deki her item server'da da olacak.
 * Eksik item varsa oluşturulur, isim değişikliği varsa güncellenir.
 * Hiçbir şey atlanmaz.
 */

// Local DB'deki kesin item listesi. Server'da bunların hepsi olmalı.
const MASTER_ITEMS = [
  // LFA Items (game-5 / lfa-core)
  { itemCode: 'APS_MASTER', name: 'APS Master', desc: "Each APS adds +100% to a strike's combo. The APS ceiling equals item level.", consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ATACK_MASTER', name: 'Attack Master', desc: 'Every strike carries +1 combo per item level.', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'FIRE_MASTER', name: 'Fire Master', desc: 'Every 10 APS adds a fire stack. Each fire stack adds +1 combo every 0.1s. 100s lifetime.', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'OMEGATSU_MASTER', name: 'Omegatsu Master', desc: 'Inside Omegatsu the chain multiplies by item level, minimum 1x.', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'MOMENTUM_LENS', name: 'Momentum Lens', desc: 'Sees the wave before it names itself.', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'PRISM_REFRACTOR', name: 'Prism Refractor', desc: 'Omegatsu phase base rises from 10x by +1x per item level.', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'CRITICAL_OVERDRIVE', name: 'Critical Overdrive', desc: 'Past the red line lives a quieter mind.', consumable: false, gameSlug: 'lfa-core' },

  // Crypto Items (game-4 / crypto)
  { itemCode: 'KEYBOARD', name: 'Keyboard', desc: 'Crypto leverage key. Level + 1 = leverage multiplier. Equip in Crypto slot to trade.', consumable: false, gameSlug: 'crypto' },

  // Refinement (game-1)
  { itemCode: 'REFINE_MASTER', name: 'Refine Master', desc: 'Refinement level kilidini açar. Bu item olmadan hedef seviyeye basılamaz. Kendisi kilitten muaftır.', consumable: false, gameSlug: 'lfa-core' },

  // Legacy Items (game-1)
  { itemCode: 'ITM_001', name: 'Chaos Blade', desc: 'Kaotik güçlerle dolu bir kılıç', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ITM_002', name: 'Maymun Kılıcı', desc: 'Maymun kralın efsanevi silahı', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ITM_003', name: 'Şiş kebap bıçak', desc: 'Şiş kebap bıçak işte daha ne olsun', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ITM_004', name: 'Buldozer Ezerkan', desc: 'Her şeyi ezer geçer', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ITM_005', name: 'Para Kaldıran', desc: 'Para kaldırıyormuş', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ITM_006', name: 'Böcek Temizleyici', desc: 'Bug temizler', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ITM_007', name: 'Item Getiren', desc: 'Item getiriyor', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ITM_008', name: 'Kolluk Kuvvetleri', desc: 'Kolluk kuvvetleri', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ITM_009', name: 'Item Silici', desc: 'Item siler', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ITM_010', name: 'Kazıklayıcı', desc: 'Kazıklıyor', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ITM_011', name: 'Şafağın Mızrağı', desc: 'Şafağın ışığıyla parlar', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ITM_013', name: 'Ioslayıcı', desc: 'iOS platformunu domine eder', consumable: false, gameSlug: 'lfa-core' },
  { itemCode: 'ITM_015', name: 'Androidleyici', desc: 'Android platformunu domine eder', consumable: false, gameSlug: 'lfa-core' },

  // Consumables
  { itemCode: 'GOLD', name: 'Gold', desc: 'In-game currency', consumable: true, gameSlug: 'lfa-core' },
  { itemCode: 'REFINEMENT_COPY_SCROLL', name: 'Copy Scroll', desc: 'Kurban yerine kullanılır. Sadece Standard +0→+9 arası.', consumable: true, gameSlug: 'lfa-core' },
  { itemCode: 'REFINEMENT_BOOST_SCROLL', name: 'Boost Scroll', desc: 'Refinement başarı şansını +%5 artırır. Max 5 adet.', consumable: true, gameSlug: 'lfa-core' },
];

async function main() {
  console.log('🔧 FULL PRODUCTION SYNC — Starting\n');

  // Step 0: Rename game slug market → crypto if needed
  const marketGame = await prisma.game.findFirst({ where: { slug: 'market' } });
  if (marketGame) {
    await prisma.game.update({ where: { id: marketGame.id }, data: { slug: 'crypto' } });
    console.log('🎮 Renamed game slug: market → crypto');
  }

  // Resolve game slugs to IDs
  const games = await prisma.game.findMany();
  const gameMap: Record<string, string> = {};
  games.forEach(g => { if (g.slug) gameMap[g.slug] = g.id; });
  console.log('🎮 Games:', Object.keys(gameMap).join(', '));

  const category = await prisma.category.findFirst();
  if (!category) { console.log('❌ No category found'); return; }

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const master of MASTER_ITEMS) {
    const existing = await prisma.item.findUnique({ where: { itemCode: master.itemCode } });

    if (!existing) {
      // Create missing item
      const gameId = master.gameSlug ? gameMap[master.gameSlug] : null;
      if (!gameId && master.gameSlug) {
        console.log(`⚠️ SKIP ${master.itemCode} — game slug "${master.gameSlug}" not found`);
        skipped++;
        continue;
      }
      await prisma.item.create({
        data: {
          gameId: gameId || games[0].id,
          categoryId: category.id,
          name: master.name,
          itemCode: master.itemCode,
          description: master.desc,
          imageUrl: `https://placehold.co/200x200?text=${encodeURIComponent(master.name)}`,
          consumable: master.consumable,
          status: 'ACTIVE',
        },
      });
      console.log(`🆕 CREATED: ${master.itemCode} → ${master.name}`);
      created++;
    } else if (existing.name !== master.name) {
      // Update name if different
      await prisma.item.update({
        where: { itemCode: master.itemCode },
        data: { name: master.name, description: master.desc },
      });
      console.log(`🔄 RENAMED: ${master.itemCode}: "${existing.name}" → "${master.name}"`);
      updated++;
    } else {
      // Already correct
      skipped++;
    }
  }

  console.log(`\n📊 Items: ${created} created, ${updated} renamed, ${skipped} already OK`);

  // ─── Grant ALL items to decision user ───
  console.log('\n👤 Granting items to decision...');

  const allItems = await prisma.item.findMany({ where: { status: 'ACTIVE', consumable: false } });
  const TIERS = [
    { level: 0, qty: 100 },     // Standard +0
    { level: 10, qty: 100 },    // Paragon +0
    { level: 1010, qty: 100 },  // Ancient +0
    { level: 11010, qty: 1 },   // Primal Ancient
  ];

  for (const item of allItems) {
    for (const tier of TIERS) {
      const existing = await prisma.userItem.findUnique({
        where: { user_item_unique_user_item: { userId: USER_ID, itemId: item.id, level: tier.level } },
      });
      if (!existing) {
        await prisma.userItem.create({
          // Test verisi — köken AÇIKÇA yazılır, varsayılana bırakılmaz.
          data: {
            userId: USER_ID, itemId: item.id, level: tier.level, quantity: tier.qty,
            origin: 'EARNED', acquisition: 'UNKNOWN',
          },
        });
      }
    }
  }
  console.log(`✅ ${allItems.length} items × 4 tiers granted`);

  // Grant consumables
  for (const cData of [
    { code: 'GOLD', qty: 100000 },
    { code: 'REFINEMENT_COPY_SCROLL', qty: 1000 },
    { code: 'REFINEMENT_BOOST_SCROLL', qty: 1000 },
  ]) {
    const item = await prisma.item.findUnique({ where: { itemCode: cData.code } });
    if (item) {
      await prisma.userItem.upsert({
        where: { user_item_unique_user_item: { userId: USER_ID, itemId: item.id, level: 0 } },
        update: { quantity: { increment: cData.qty } },
        create: {
          userId: USER_ID, itemId: item.id, level: 0, quantity: cData.qty,
          origin: 'EARNED', acquisition: 'UNKNOWN',
        },
      });
      console.log(`✅ ${item.name} x${cData.qty}`);
    }
  }

  // P1X balance
  const mc = await prisma.memoryCore.findUnique({ where: { userId: USER_ID } });
  if (mc) {
    const pb = await prisma.memoryCorePoolBalance.findUnique({
      where: { memoryCoreId_pool: { memoryCoreId: mc.id, pool: 'MAIN' } },
    });
    if (pb && pb.p1xBalance.lt(new Decimal('250000000000'))) {
      await prisma.memoryCorePoolBalance.update({
        where: { memoryCoreId_pool: { memoryCoreId: mc.id, pool: 'MAIN' } },
        data: { p1xBalance: new Decimal('250000000000') },
      });
      await prisma.memoryCore.update({
        where: { id: mc.id },
        data: { p1xBalance: new Decimal('250000000000') },
      });
      console.log('💰 P1X balance set to $250B');
    } else {
      console.log('💰 P1X balance already ≥ $250B');
    }
  }

  // Final verification
  const totalItems = await prisma.item.count({ where: { status: 'ACTIVE' } });
  const totalStacks = await prisma.userItem.count({ where: { userId: USER_ID } });
  console.log(`\n🏆 SYNC COMPLETE — ${totalItems} items in game, ${totalStacks} stacks in decision inventory`);
}

main()
  .catch(e => console.error('❌ ERROR:', e.message))
  .finally(() => prisma.$disconnect());
