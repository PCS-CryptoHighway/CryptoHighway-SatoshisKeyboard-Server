/**
 * FAZ-0 faz flag'lerini seed'ler (idempotent). Deploy sonrası bir kez:
 *   npx tsx scripts/seed-faz0-flags.ts
 */
import prisma from '../src/core/config/db';
import { seedPhaseFlags } from '../src/features/configuration/feature-flag.service';

seedPhaseFlags()
  .then(async created => {
    console.log(`Seed tamam: ${created} yeni flag (hepsi kapalı).`);
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async e => {
    console.error('HATA:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
