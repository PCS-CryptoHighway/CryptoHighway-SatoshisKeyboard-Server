/**
 * MİSAFİR B3 geri-doldurma — mevcut EarlyUserReward satırları için kimlik
 * çapası (EarlyUserGrantAnchor) yazar. İdempotent: çapası olan atlanır.
 * Bir kez prod'da koşturulur; sonrası tembel geri-doldurma + grant yolunun
 * kendi yazımıyla sürer. Kullanım: npx ts-node scripts/backfill-early-anchor.ts
 */
import prisma from '../src/core/config/db';
import { hashEmailForAnchor } from '../src/features/reward/early-user-reward.service';

async function main() {
  const rewards = await prisma.earlyUserReward.findMany({
    include: { user: { select: { email: true } } },
  });
  let created = 0;
  let skipped = 0;
  for (const r of rewards) {
    if (!r.user?.email) {
      skipped++;
      continue;
    }
    const emailHash = hashEmailForAnchor(r.user.email);
    const existing = await prisma.earlyUserGrantAnchor.findUnique({ where: { emailHash } });
    if (existing) {
      skipped++;
      continue;
    }
    await prisma.earlyUserGrantAnchor.create({ data: { emailHash, segment: r.segment } });
    created++;
  }
  console.log(`Çapa geri-doldurma tamam: ${created} yeni, ${skipped} atlandı (toplam ${rewards.length}).`);
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
