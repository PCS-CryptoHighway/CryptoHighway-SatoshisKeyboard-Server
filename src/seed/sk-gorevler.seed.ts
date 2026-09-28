/**
 * SK görev tanımları (M2 · S2-d) — `QuestDefinition`a, `cadence: 'ONCE'`.
 * İçerik `quest.katalogu.ts#SK_GOREV_KATALOGU`; burası yalnız YAZAR.
 * İdempotent (code upsert). `active: true` doğar: SK görevlerinin karanlık
 * anahtarı satır değil bayraktır (`SK_STREAK_ENABLED` kapalı doğar; modül
 * bayrakları ayrıca). Açılış kararını seed ezmez: `active`e update'te dokunulmaz.
 */
import type { PrismaClient } from '@prisma/client';

import { SK_GOREV_KATALOGU } from '../features/quest/quest.katalogu';

export async function seedSkGorevleri(prisma: PrismaClient): Promise<void> {
  for (const q of SK_GOREV_KATALOGU) {
    const alanlar = { title: q.title, line: q.line, metric: q.metric, target: q.target, rewardGold: q.rewardGold };
    await prisma.questDefinition.upsert({
      where: { code: q.code },
      create: { code: q.code, ...alanlar, cadence: 'ONCE', active: true },
      update: alanlar,
    });
  }
}
