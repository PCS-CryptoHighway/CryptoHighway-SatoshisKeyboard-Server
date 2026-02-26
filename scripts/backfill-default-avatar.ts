/**
 * Backfill Default Avatar
 *
 * avatarUrl'u null olan tüm kullanıcılara default avatar atar.
 *
 * RUN: npx ts-node scripts/backfill-default-avatar.ts
 */

import prisma from '../src/core/config/db';
import { getDefaultAvatar } from '../src/features/avatar/avatar.service';

async function main() {
  const result = await prisma.user.updateMany({
    where: { avatarUrl: null },
    data: { avatarUrl: getDefaultAvatar },
  });

  console.log(`✓ ${result.count} kullanıcıya default avatar atandı.`);
}

main()
  .catch(err => {
    console.error('Hata:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
