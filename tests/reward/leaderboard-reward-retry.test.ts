import prisma from '../../src/core/config/db';
import { distributeLeaderboardRewards } from '../../src/features/leaderboard/reward/leaderboard.reward.service';
import { invalidateBotIdentityCache } from '../../src/features/bots/bot.identity';
import { resolvePeriodDates } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * SIRALAMA ÖDÜLÜ — KISMİ DAĞITIMIN TEKRARI ÇİFT ÖDÜL VERMEZ.
 *
 * Çivilenen invaryant: bir dağıtım turunda bazı kullanıcıların grant'i patlarsa,
 * cron tekrar koştuğunda **yalnız patlayanlar** yeniden denenir; başarılı olanlara
 * ikinci kez ödül VERİLMEZ.
 *
 * NEDEN VAR (2026-08-11 skill denetimi): atlama kapısı yalnız `COMPLETED` arıyordu,
 * oysa kısmi başarısızlıkta satıra `COMPLETED_WITH_ERRORS` yazılıyor. Zincir:
 *   tek grant patlar → satır COMPLETED_WITH_ERRORS → cron tekrar koşar → kapı açık →
 *   HERKESE ödül yeniden verilir → sonra `create` unique'ine çarpıp P2002 ile patlar →
 *   satır COMPLETED_WITH_ERRORS'ta DONAR → bir sonraki koşuda aynısı.
 * Yani hata tek seferlik değil, **kalıcı tekrarlayan** çift dağıtımdı.
 */

const WINNER = 'lbretry-winner';
const LOSER = 'lbretry-loser';
const PERIOD = 'DAILY' as const;
const BOARD = 'lfa';

async function makeUser(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
}

/** Ödül dağıtımının okuduğu dönem — servisle AYNI formülle türetilir. */
function targetPeriodStart(offsetDays = 1): Date {
  const target = new Date();
  target.setDate(new Date().getDate() - offsetDays);
  return resolvePeriodDates(PERIOD, target).periodStart;
}

async function goldQuantity(userId: string): Promise<number> {
  const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  if (!gold) return 0;
  const ui = await prisma.userItem.findFirst({
    where: { userId, itemId: gold.id },
    select: { quantity: true },
  });
  return ui?.quantity ?? 0;
}

let periodStart: Date;

beforeAll(async () => {
  await resetDatabase();
  invalidateBotIdentityCache();
  await makeUser(WINNER);
  await makeUser(LOSER);

  const game = await prisma.game.create({
    data: {
      name: 'LBRetry Game',
      slug: 'lbretry-game',
      description: 'reward retry test',
      status: 'ACTIVE',
      icon: '',
      gameCode: 'LBRETRY',
    },
  });
  const category = await prisma.category.create({
    data: { name: 'LBRetry Cat', gameId: game.id },
  });
  await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      name: 'Gold',
      itemCode: 'GOLD',
      imageUrl: '',
      description: 'Gold (test)',
      status: 'ACTIVE',
      consumable: true,
      gameId: game.id,
      categoryId: category.id,
    },
  });

  periodStart = targetPeriodStart();

  // İki oyuncu, iki farklı skor → deterministik rank 1 ve 2.
  for (const [userId, score] of [
    [WINNER, 500],
    [LOSER, 100],
  ] as const) {
    await prisma.lfaLeaderboard.create({
      data: {
        userId,
        periodType: PERIOD,
        periodStart,
        bestScore: score,
        mr: score,
        bestScoredAt: periodStart,
        playCount: 1,
      },
    });
  }

  // Her iki rank da ödül alacak şekilde tek tier.
  await prisma.leaderboardRewardConfig.create({
    data: {
      leaderboardId: BOARD,
      periodType: PERIOD,
      isActive: true,
      tiers: {
        createMany: {
          // grantReward şekli: { type, amount|quantity } (reward.service.ts:24-35)
          data: [{ minRank: 1, maxRank: 2, rewards: { type: 'GOLD', amount: 100 } }],
        },
      },
    },
  });
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('sıralama ödülü — kısmi dağıtımın tekrarı', () => {
  it('COMPLETED_WITH_ERRORS tekrarında YALNIZ başarısız olan yeniden denenir', async () => {
    // Önceki turda WINNER ödülünü aldı, LOSER'ınki patladı — kaydı elle kuruyoruz.
    await prisma.leaderboardRewardDistribution.create({
      data: {
        leaderboardId: BOARD,
        periodType: PERIOD,
        periodStart,
        status: 'COMPLETED_WITH_ERRORS',
        meta: { distributedCount: 1, totalUsers: 2, failedCount: 1, failedUserIds: [LOSER] },
      },
    });
    const winnerBefore = await goldQuantity(WINNER);
    const loserBefore = await goldQuantity(LOSER);

    const res = await distributeLeaderboardRewards(BOARD, PERIOD, 1);

    // ASIL İDDİA: başarılı olan İKİNCİ KEZ ödül ALMAZ.
    expect(await goldQuantity(WINNER)).toBe(winnerBefore);
    // Başarısız olan ise gerçekten telafi edilir.
    expect(await goldQuantity(LOSER)).toBeGreaterThan(loserBefore);
    expect(res.status).toBe('COMPLETED');

    // Kayıt upsert edildi (create değil) → P2002 yok, status düzeldi.
    const row = await prisma.leaderboardRewardDistribution.findUniqueOrThrow({
      where: {
        leaderboardId_periodType_periodStart: { leaderboardId: BOARD, periodType: PERIOD, periodStart },
      },
    });
    expect(row.status).toBe('COMPLETED');
  }, 60000);

  it('COMPLETED olan dağıtım tekrar koşmaz (mevcut koruma bozulmadı)', async () => {
    const winnerBefore = await goldQuantity(WINNER);
    const loserBefore = await goldQuantity(LOSER);

    const res = await distributeLeaderboardRewards(BOARD, PERIOD, 1);

    expect(res.status).toBe('SKIPPED_ALREADY_PROCESSED');
    expect(await goldQuantity(WINNER)).toBe(winnerBefore);
    expect(await goldQuantity(LOSER)).toBe(loserBefore);
  }, 60000);

  it('failedUserIds BİLİNMİYORSA tekrar dağıtılmaz — çift grant riskine girilmez', async () => {
    await prisma.leaderboardRewardDistribution.update({
      where: {
        leaderboardId_periodType_periodStart: { leaderboardId: BOARD, periodType: PERIOD, periodStart },
      },
      data: { status: 'COMPLETED_WITH_ERRORS', meta: { distributedCount: 2 } },
    });
    const winnerBefore = await goldQuantity(WINNER);

    const res = await distributeLeaderboardRewards(BOARD, PERIOD, 1);

    expect(res.status).toBe('SKIPPED_ALREADY_PROCESSED');
    expect(await goldQuantity(WINNER)).toBe(winnerBefore);
  }, 60000);
});
