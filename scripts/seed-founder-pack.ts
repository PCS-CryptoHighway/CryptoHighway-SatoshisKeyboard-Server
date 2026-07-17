/**
 * Genesis Founder pack tanımı (FAZ-1). İçerik PROVİZYONEL — lansmandan önce
 * ürün kararıyla ayarlanır (data-driven: DB'den güncellenebilir, deploy yok).
 * Çift karanlık: pack.active=false + OFFERS_ENABLED=false.
 *   npx tsx scripts/seed-founder-pack.ts
 */
import prisma from '../src/core/config/db';

prisma.packDefinition
  .upsert({
    where: { key: 'genesis_founder' },
    update: {},
    create: {
      key: 'genesis_founder',
      appleProductId: 'com.cryptohighway.pack.founder',
      googleProductId: 'com.cryptohighway.pack.founder',
      name: 'Genesis Founder Pack',
      description: 'One-time founder bundle for the first travelers of the Highway.',
      gold: 5000,
      itemsJson: [
        { itemCode: 'FIRE_MASTER', quantity: 1, level: 0 },
        { itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 5, level: 0 },
      ],
      priceUsd: 4.99,
      active: false,
      founderWindowHours: 72,
    },
  })
  .then(async pack => {
    console.log(`Founder pack hazır: ${pack.key} (active=${pack.active})`);
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async e => {
    console.error('HATA:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
