import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import {
  computeNextDailyStreakReward,
  getProgress,
  recordActivity,
} from '../../src/features/mission/mission.progress.service';

/**
 * X64 · KARAR 61 — İSTEMCİ HESAP YAPMAZ.
 *
 * StreakHub "yarın ödülü"nü iOS `(seri+1)×1000` diye kendisi türetiyordu:
 * kural iki yerde yazılıydı. Sunucu artık `getProgress` yanıtında
 * `nextDailyStreakReward` taşır. Çivilenen invaryant: **ekranın bastığı tutar,
 * ödeme hattının (`recordActivity`) o gün gerçekten ödediği tutarla AYNIDIR.**
 */

const GUN = 86_400_000;
const SIMDI = new Date('2026-01-15T15:00:00Z');
const BUGUN = new Date('2026-01-15T00:00:00Z');

describe('computeNextDailyStreakReward — seri dalının aynası', () => {
  it('bugün sayıldı → ödül yarın, seri +1', () => {
    expect(computeNextDailyStreakReward({ currentStreak: 4, lastActiveDate: BUGUN }, SIMDI)).toEqual({
      streak: 5,
      p1x: '5000',
      when: 'tomorrow',
      restart: false,
    });
  });

  it('son gün dün → ödül bugün, seri +1', () => {
    const dun = new Date(BUGUN.getTime() - GUN);
    expect(computeNextDailyStreakReward({ currentStreak: 4, lastActiveDate: dun }, SIMDI)).toEqual({
      streak: 5,
      p1x: '5000',
      when: 'today',
      restart: false,
    });
  });

  it('seri kırık (son gün evvelsi gün) → 1000, restart', () => {
    const evvelki = new Date(BUGUN.getTime() - 2 * GUN);
    expect(computeNextDailyStreakReward({ currentStreak: 9, lastActiveDate: evvelki }, SIMDI)).toEqual({
      streak: 1,
      p1x: '1000',
      when: 'today',
      restart: true,
    });
  });

  it('hiç oynamamış → 1000, restart değil', () => {
    expect(computeNextDailyStreakReward({ currentStreak: 0, lastActiveDate: null }, SIMDI)).toEqual({
      streak: 1,
      p1x: '1000',
      when: 'today',
      restart: false,
    });
  });
});

const KULLANICI = 'x64-next-reward';

beforeAll(async () => {
  await resetDatabase();
  await prisma.user.create({
    data: {
      id: KULLANICI,
      username: 'x64nextreward',
      email: `${KULLANICI}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
      isGuest: false,
      linkedAt: null,
      isVerified: true,
    },
  });
  // Ödeme `MemoryCore` bakiyesine yazılır; satır yoksa hat ödemez (memoryCoreMissing).
  await createMemoryCore(KULLANICI);
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('getProgress.nextDailyStreakReward = ödeme hattının gerçek ödemesi', () => {
  it('dün aktif, seri 4 → alan 5000/today; ilk EXECUTE tam 5000 öder; sonra alan 6000/tomorrow', async () => {
    const now = new Date();
    const bugun = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    await prisma.userMissionProgress.create({
      data: { userId: KULLANICI, currentStreak: 4, longestStreak: 4, lastActiveDate: new Date(bugun - GUN) },
    });

    const bakiye = async () =>
      (await prisma.memoryCore.findUniqueOrThrow({ where: { userId: KULLANICI } })).p1xBalance.toNumber();
    const bakiyeOnce = await bakiye();
    const once = await getProgress(KULLANICI);
    expect(once.dailyRewardEligible).toBe(true);
    expect(once.nextDailyStreakReward).toEqual({ streak: 5, p1x: '5000', when: 'today', restart: false });

    const r = await recordActivity(KULLANICI, 'EXECUTE');
    expect(r.dailyP1xReward).toBe(once.nextDailyStreakReward.p1x);
    expect((await bakiye()) - bakiyeOnce).toBe(5000);

    const sonra = await getProgress(KULLANICI);
    expect(sonra.nextDailyStreakReward).toEqual({ streak: 6, p1x: '6000', when: 'tomorrow', restart: false });
  }, 30000);
});
