/**
 * F25.9 — KAPANIŞ MÜHRÜ (2026-09-04): *sessiz DB yazımı bir kapanış değildir.*
 *
 * ═══ ÖLÇÜM ═══════════════════════════════════════════════════════════════
 * Kapanan dönemin `LfaLeaderboard` satırı kalıcıdır (yalnız Redis ZSET
 * sıfırlanır); ödül dağıtım defteri (`LeaderboardRewardDistribution`) dönem
 * başına COMPLETED/FAILED/SKIPPED yazar. Kişi başına "mühürlendi" kaydı
 * YOKTU; profil geçmişi (`bestRanks`) sırayı `mr`siz ve bot dahil sayıyordu
 * — canlı liste ile farklı bir sıra anlatabilirdi.
 *
 * ═══ NE ÇİVİLER ═══════════════════════════════════════════════════════════
 * ① `sealed[]` yalnız KAPANMIŞ dönemleri içerir (bugün hariç), yeniden eskiye.
 * ② `sealedAt` yalnız fiilen DAĞITILMIŞ (COMPLETED*) defter satırından gelir;
 *    FAILED/SKIPPED/yok ⇒ `null` — tarih UYDURULMAZ.
 * ③ Sıra listeyle AYNI anahtardan (`lfaSira`): bot sayılmaz, `mr` tie-break.
 */
import prisma from '../../src/core/config/db';
import { getUserLeaderboardStatistics } from '../../src/features/statistics/statistics.service';
import { invalidateBotIdentityCache } from '../../src/features/bots/bot.identity';
import { resolveCurrentPeriod } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';

const GUN = 24 * 3600 * 1000;
const bugun = resolveCurrentPeriod('DAILY').periodStart;
const gun = (i: number) => new Date(bugun.getTime() - i * GUN);

let seq = 0;
async function mkUser(tag: string, isBot = false): Promise<string> {
  seq += 1;
  const id = `${isBot ? 'bot_' : ''}muhur${String(seq).padStart(3, '0')}${tag}`.slice(0, 40);
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: {},
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
      ...(isBot ? { isBot: true } : {}),
    } as any,
  });
  return id;
}
async function satir(userId: string, periodStart: Date, bestScore: number, mr = 10) {
  await prisma.lfaLeaderboard.create({
    data: { userId, periodType: 'DAILY', periodStart, bestScore, mr, bestScoredAt: periodStart, playCount: 1 },
  });
}

let U = '';
const T1 = new Date('2026-09-02T00:05:00.000Z');

beforeAll(async () => {
  await resetDatabase();
  invalidateBotIdentityCache();
  U = await mkUser('u');
  const R = await mkUser('r');
  const BOT = await mkUser('bot', true);
  invalidateBotIdentityCache();

  await satir(U, gun(1), 300); // dün — R önde ⇒ #2
  await satir(R, gun(1), 400);
  await satir(U, gun(2), 300); // 2 gün önce — yalnız BOT önde ⇒ bot sayılmaz ⇒ #1
  await satir(BOT, gun(2), 500);
  await satir(U, gun(3), 300); // 3 gün önce — tek başına ⇒ #1
  await satir(U, gun(0), 300); // BUGÜN — kapanmadı, mühür listesine GİRMEZ

  await prisma.leaderboardRewardDistribution.createMany({
    data: [
      { leaderboardId: 'lfa', periodType: 'DAILY', periodStart: gun(1), status: 'COMPLETED', processedAt: T1, meta: { rewarded: 2 } },
      { leaderboardId: 'lfa', periodType: 'DAILY', periodStart: gun(2), status: 'FAILED', processedAt: T1, meta: { reason: 'critical_error' } },
      // gun(3): defter satırı YOK
    ],
  });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('F25.9 · kapanış mührü', () => {
  it('🔴 VAKUM: geçmiş satırlar var ve istatistik döner', async () => {
    const s = await getUserLeaderboardStatistics('lfa', U);
    expect(s.sealed).toBeDefined();
    expect(s.sealed!.length).toBeGreaterThan(0);
  }, 60000);

  it('🔴 yalnız KAPANMIŞ dönemler, yeniden eskiye; bugün listede DEĞİL', async () => {
    const s = await getUserLeaderboardStatistics('lfa', U);
    expect(s.sealed!.map(m => m.periodStart)).toEqual([gun(1), gun(2), gun(3)].map(d => d.toISOString()));
  }, 60000);

  it('🔴 sıra listeyle AYNI anahtardan: dün #2 (R önde), 2 gün önce #1 (bot sayılmaz), 3 gün önce #1', async () => {
    const s = await getUserLeaderboardStatistics('lfa', U);
    expect(s.sealed!.map(m => m.rank)).toEqual([2, 1, 1]);
    expect(s.sealed!.map(m => m.score)).toEqual(['300', '300', '300']);
  }, 60000);

  it('🔴 mühür ANI yalnız COMPLETED defterden; FAILED ve defter-yok ⇒ null (tarih uydurulmaz)', async () => {
    const s = await getUserLeaderboardStatistics('lfa', U);
    expect(s.sealed!.map(m => m.sealedAt)).toEqual([T1.toISOString(), null, null]);
  }, 60000);
});
