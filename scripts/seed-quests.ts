/**
 * Dalga 11 (FAZ-2 quest-engine v1) — günlük görev tanımları seed'i.
 * Idempotent (code upsert). TÜM tanımlar active:false doğar (karanlık);
 * QUESTS_ENABLED flag'i de kapalı — çifte karanlık. Ödül YALNIZ Gold +
 * scroll item'ları (P1X ASLA — oyunun kendisinden kazanılır).
 *
 * İÇERİK ARTIK BURADA DEĞİL: `src/features/quest/quest.katalogu.ts`.
 * Betik yalnız YAZAR; katalog testten geçer (`tests/quest/quest-katalogu.test.ts`).
 *
 * Çalıştırma: npx ts-node scripts/seed-quests.ts
 */

import prisma from '../src/core/config/db';
import { QUEST_KATALOGU } from '../src/features/quest/quest.katalogu';
import { seedSkGorevleri } from '../src/seed/sk-gorevler.seed';

async function main() {
  for (const q of QUEST_KATALOGU) {
    const row = await prisma.questDefinition.upsert({
      where: { code: q.code },
      create: {
        code: q.code,
        title: q.title,
        line: q.line,
        metric: q.metric,
        target: q.target,
        rewardGold: q.rewardGold,
        rewardItemsJson: (q.rewardItems as unknown as object) ?? undefined,
        cadence: 'DAILY',
        active: false, // KARANLIK doğar — açılış bilinçli el kararı
      },
      update: {
        title: q.title,
        line: q.line,
        metric: q.metric,
        target: q.target,
        rewardGold: q.rewardGold,
        rewardItemsJson: (q.rewardItems as unknown as object) ?? undefined,
        // active'e DOKUNMA — açılış kararını seed ezmez.
      },
    });
    console.log(`✓ ${row.code} (active=${row.active})`);
  }
  console.log(`— ${QUEST_KATALOGU.length} tanım yazıldı.`);
  // SK (2.0) · M2 S2-d — 6 SK görevi, cadence ONCE (`src/seed/sk-gorevler.seed.ts`).
  await seedSkGorevleri(prisma);
}

main()
  .then(() => process.exit(0))
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
