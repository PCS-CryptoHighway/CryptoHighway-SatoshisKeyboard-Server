/**
 * FAZ-4 (Live Events) — örnek etkinlik seed'i. Idempotent (code upsert).
 * Hepsi KARANLIK doğar: active:false + status SCHEDULED (+ EVENTS_ENABLED flag
 * arkasında). rewardConfigJson TAM GÖRÜNÜR rank ödül tablosu (loot-box/şans
 * yok); ödül yalnız Gold (item'lar itemsJson ile eklenebilir).
 *
 * Çalıştırma: npx ts-node scripts/seed-events.ts
 */

import prisma from '../src/core/config/db';

const EVENTS = [
  {
    code: 'lfa_tournament_launch',
    title: 'LFA GRAND PRIX',
    theme: 'neon-highway',
    type: 'LFA_TOURNAMENT',
    scoreMetric: 'OMEGATSU_COMPLETE',
    goalTarget: null as number | null,
    // rank-based ödül tablosu (tam görünür)
    rewardConfig: [
      { rankStart: 1, rankEnd: 1, gold: 5000 },
      { rankStart: 2, rankEnd: 3, gold: 2500 },
      { rankStart: 4, rankEnd: 10, gold: 1000 },
      { rankStart: 11, rankEnd: 50, gold: 300 },
    ],
    durationHours: 72,
  },
  {
    code: 'trading_cup_launch',
    title: 'TRADING CUP',
    theme: 'gold-circuit',
    type: 'TRADING_COMPETITION',
    scoreMetric: 'TRADE_COMPLETE',
    goalTarget: null as number | null,
    rewardConfig: [
      { rankStart: 1, rankEnd: 1, gold: 4000 },
      { rankStart: 2, rankEnd: 5, gold: 1500 },
      { rankStart: 6, rankEnd: 25, gold: 500 },
    ],
    durationHours: 48,
  },
  {
    code: 'double_yield_weekend',
    title: 'DOUBLE YIELD WEEKEND',
    theme: 'aurora',
    type: 'DOUBLE_YIELD',
    scoreMetric: null as string | null, // skorsuz temalı etkinlik
    goalTarget: null as number | null,
    rewardConfig: [] as Array<{ rankStart: number; rankEnd: number; gold?: number }>,
    durationHours: 60,
  },
];

async function main() {
  const now = new Date();
  for (const e of EVENTS) {
    const startsAt = now;
    const endsAt = new Date(now.getTime() + e.durationHours * 60 * 60 * 1000);
    const row = await prisma.liveEvent.upsert({
      where: { code: e.code },
      create: {
        code: e.code,
        title: e.title,
        theme: e.theme,
        type: e.type,
        scoreMetric: e.scoreMetric,
        status: 'SCHEDULED',
        active: false, // KARANLIK — açılış ayrı, bilinçli karar
        startsAt,
        endsAt,
        rewardConfigJson: e.rewardConfig,
        goalTarget: e.goalTarget,
      },
      update: {
        // active + status'a DOKUNMA (açılış/rollover elle); içerik güncellenebilir.
        title: e.title,
        theme: e.theme,
        type: e.type,
        scoreMetric: e.scoreMetric,
        rewardConfigJson: e.rewardConfig,
        goalTarget: e.goalTarget,
      },
    });
    console.log(`✓ ${row.code} (active=${row.active}, status=${row.status})`);
  }
}

main()
  .then(() => process.exit(0))
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
