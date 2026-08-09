/**
 * Dalga 11 (FAZ-2 quest-engine v1) — günlük görev tanımları seed'i.
 * Idempotent (code upsert). TÜM tanımlar active:false doğar (karanlık);
 * QUESTS_ENABLED flag'i de kapalı — çifte karanlık. Ödül YALNIZ Gold +
 * scroll item'ları (P1X ASLA — oyunun kendisinden kazanılır).
 *
 * Çalıştırma: npx ts-node scripts/seed-quests.ts
 */

import prisma from '../src/core/config/db';

const QUESTS = [
  {
    code: 'daily_omegatsu_1',
    title: 'FIRST CHAIN',
    line: 'Complete 1 Omegatsu',
    metric: 'OMEGATSU_COMPLETE',
    target: 1,
    rewardGold: 150,
    rewardItemsJson: null as unknown,
  },
  {
    code: 'daily_omegatsu_3',
    title: 'CHAIN DISCIPLINE',
    line: 'Complete 3 Omegatsu',
    metric: 'OMEGATSU_COMPLETE',
    target: 3,
    rewardGold: 400,
    rewardItemsJson: [{ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 1, level: 0 }],
  },
  {
    code: 'daily_omegatsu_5',
    title: 'IT WILL HURT MORE.', // kanonik kısa form (üçüncü varyant yasak)
    line: 'Complete 5 Omegatsu — attack again',
    metric: 'OMEGATSU_COMPLETE',
    target: 5,
    rewardGold: 800,
    rewardItemsJson: [{ itemCode: 'REFINEMENT_COPY_SCROLL', quantity: 1, level: 0 }],
  },
  {
    code: 'daily_drop_1',
    title: 'THE DROP',
    line: 'Earn 1 Omegatsu drop',
    metric: 'LFA_DROP',
    target: 1,
    rewardGold: 200,
    rewardItemsJson: null as unknown,
  },
  {
    code: 'daily_trade_1',
    title: 'MARKET PULSE',
    line: 'Complete 1 Terminal trade',
    metric: 'TRADE_COMPLETE',
    target: 1,
    rewardGold: 150,
    rewardItemsJson: null as unknown,
  },
  {
    code: 'daily_trade_3',
    title: 'CARAVAN HANDS',
    line: 'Complete 3 Terminal trades',
    metric: 'TRADE_COMPLETE',
    target: 3,
    rewardGold: 350,
    rewardItemsJson: null as unknown,
  },
];

async function main() {
  for (const q of QUESTS) {
    const row = await prisma.questDefinition.upsert({
      where: { code: q.code },
      create: {
        code: q.code,
        title: q.title,
        line: q.line,
        metric: q.metric,
        target: q.target,
        rewardGold: q.rewardGold,
        rewardItemsJson: (q.rewardItemsJson as object) ?? undefined,
        cadence: 'DAILY',
        active: false, // KARANLIK doğar — açılış bilinçli el kararı
      },
      update: {
        title: q.title,
        line: q.line,
        metric: q.metric,
        target: q.target,
        rewardGold: q.rewardGold,
        rewardItemsJson: (q.rewardItemsJson as object) ?? undefined,
        // active'e DOKUNMA — açılış kararını seed ezmez.
      },
    });
    console.log(`✓ ${row.code} (active=${row.active})`);
  }
}

main()
  .then(() => process.exit(0))
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
