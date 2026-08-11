import prisma from '../../src/core/config/db';
import { getStreakLeaderboard } from '../../src/features/mission/mission.leaderboard.service';
import { invalidateBotIdentityCache, BOT_ID_PREFIX } from '../../src/features/bots/bot.identity';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * STREAK TAHTASI — "kim ŞU AN en uzun canlı seride".
 *
 * Üç invaryant çivilenir (2026-08-11 streak denetimi):
 *  1. ÖLÇÜ CANLI SERİDİR. Serisi kırılmış bir REKORTMEN, serisi hâlâ yaşayan
 *     oyuncunun ÜSTÜNDE duramaz. Eski hâl `longestStreak` sıralıyordu; 300'de
 *     kırılan oyuncu, 299'u canlı olanın önünde SONSUZA KADAR kalıyordu.
 *  2. EŞİTLİK BOZUCU BAYAT OYUNCUYU ÖDÜLLENDİRMEZ. Eski `updatedAt:'asc'`
 *     eşitlikte "en uzun süredir dokunmayan"ı yukarı alıyordu.
 *  3. BOT VE MİSAFİR SIRA İŞGAL ETMEZ. Filtre hiç yoktu; botlar recordActivity'ye
 *     kadar gidiyor.
 */

const LIVE = 'streaklb-live'; // current 299, longest 299
const RECORD = 'streaklb-record'; // current 3,  longest 900  ← kırılmış rekortmen
const TIE_A = 'streaklb-tie-a'; // current 50, longest 400
const TIE_B = 'streaklb-tie-b'; // current 50, longest 60
const BOT = `${BOT_ID_PREFIX}streaklb`; // current 5000
const GUEST = 'streaklb-guest'; // current 4000

async function makeUser(id: string, opts: { isBot?: boolean; isGuest?: boolean } = {}) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: opts.isBot ? 'SYSTEM' : 'password',
      platform: opts.isBot ? 'SERVER' : 'IOS',
      identities: {},
      status: 'ACTIVE',
      isBot: opts.isBot ?? false,
      isGuest: opts.isGuest ?? false,
    },
  });
}

async function setStreak(userId: string, current: number, longest: number, updatedLongAgo = false) {
  await prisma.userMissionProgress.create({
    data: { userId, currentStreak: current, longestStreak: longest },
  });
  if (updatedLongAgo) {
    // Eski eşitlik bozucunun (updatedAt asc) tetiklendiği durumu üret.
    await prisma.$executeRawUnsafe(
      `UPDATE "UserMissionProgress" SET "updatedAt" = NOW() - INTERVAL '400 days' WHERE "userId" = $1`,
      userId,
    );
  }
}

beforeAll(async () => {
  await resetDatabase();
  invalidateBotIdentityCache();
  await makeUser(LIVE);
  await makeUser(RECORD);
  await makeUser(TIE_A);
  await makeUser(TIE_B);
  await makeUser(BOT, { isBot: true });
  await makeUser(GUEST, { isGuest: true });
  invalidateBotIdentityCache();

  await setStreak(LIVE, 299, 299);
  await setStreak(RECORD, 3, 900);
  await setStreak(TIE_A, 50, 400);
  await setStreak(TIE_B, 50, 60, true); // en bayat — eski kural onu öne alırdı
  await setStreak(BOT, 5000, 5000);
  await setStreak(GUEST, 4000, 4000);
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('streak tahtası', () => {
  it('KIRILMIŞ REKOR, CANLI SERİYİ EZMEZ — ölçü currentStreak', async () => {
    const res = await getStreakLeaderboard(LIVE, 50);
    const ids = res.data.map(e => e.userId);

    expect(ids.indexOf(LIVE)).toBeLessThan(ids.indexOf(RECORD));
    // Gösterilen değer de canlı seridir, rekor değil.
    expect(res.data.find(e => e.userId === LIVE)?.value).toBe(299);
    expect(res.data.find(e => e.userId === RECORD)?.value).toBe(3);
  }, 30000);

  it('EŞİTLİKTE bayat oyuncu değil, REKORU YÜKSEK olan önde', async () => {
    const res = await getStreakLeaderboard(TIE_A, 50);
    const ids = res.data.map(e => e.userId);
    // İkisi de currentStreak 50; TIE_B 400 gün önce güncellendi (eski kural onu
    // öne alırdı), TIE_A'nın rekoru daha yüksek → TIE_A önde olmalı.
    expect(ids.indexOf(TIE_A)).toBeLessThan(ids.indexOf(TIE_B));
  }, 30000);

  it('BOT ve MİSAFİR tahtada YOK — sıra da işgal etmezler', async () => {
    const res = await getStreakLeaderboard(LIVE, 50);
    const ids = res.data.map(e => e.userId);

    expect(ids).not.toContain(BOT);
    expect(ids).not.toContain(GUEST);
    // İkisi de 4000+ seriyle listenin tepesinde olurdu; dışlanınca LIVE 1. olur.
    expect(ids[0]).toBe(LIVE);
  }, 30000);

  it('userRank tahtayla AYNI ölçüyü kullanır (oyuncu kendini yanlış sırada görmez)', async () => {
    const res = await getStreakLeaderboard(RECORD, 50);
    expect(res.userRank?.value).toBe(3); // rekor 900 DEĞİL
    const inList = res.data.find(e => e.userId === RECORD);
    expect(res.userRank?.rank).toBe(inList?.rank);
  }, 30000);
});
