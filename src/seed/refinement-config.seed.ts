import { PrismaClient } from '@prisma/client';
import sharedPrisma from '../core/config/db';

// 🔴 KENDİ İSTEMCİSİ YOK — PAYLAŞILAN SINGLETON (2026-08-29).
// Kapatılmayan her `new PrismaClient()` süit boyunca bir Postgres
// bağlantısı tutar; `max_connections=100` tavanına varınca SUÇSUZ
// testler `too many clients` ile kırmızıya döner (ölçüldü: iki koşumda
// 18 ve 86 kırmızı, KURBANLAR FARKLI). Teardown zaten singleton'ı
// `$disconnect` ediyor — ikinci bir kapatma kapısı açılmaz.
const prisma = sharedPrisma;

export async function seedRefinementConfig() {
  console.log('🌱 Seeding NEW Refinement Configuration (100% Success & Dual Currency)...');

  // Önce eski aktif configleri pasife çekelim
  await prisma.refinementConfig.updateMany({
    where: { isActive: true },
    data: { isActive: false },
  });

  const config = await prisma.refinementConfig.create({
    data: {
      isActive: true,
      maxStandardLevel: 10,
      copyItemMaxLevelUsage: 9,
      paragonBaseChance: 25.0, // Fixed 25% for Paragon
      paragonP1xAmount: 10000, // Fixed 10k P1X for Paragon
      paragonGoldAmount: 1,    // Fixed 1 Gold for Paragon
      paragonCanDrop: true,    // Fails can drop level
      paragonMinLevel: 10,     // Cannot drop below +10
      boostItemCode: 'REFINEMENT_BOOST_SCROLL',
      boostMaxPerAttempt: 5,
      copyScrollItemCode: 'REFINEMENT_COPY_SCROLL',
      levels: {
        create: Array.from({ length: 10 }).map((_, i) => {
          const level = i + 1;
          return {
            targetLevel: level,
            chance: 100.0, // 100% Success up to +10
            p1xAmount: 10000 * Math.pow(2, i), // 10k, 20k, 40k...
            goldAmount: Math.pow(2, i),        // 1, 2, 4, 8...
          };
        }),
      },
    },
  });

  console.log(`✅ NEW Refinement Config created with ID: ${config.id}`);
}
