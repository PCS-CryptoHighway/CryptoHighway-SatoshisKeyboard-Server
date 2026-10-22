/**
 * GÜNLÜK MEYDAN OKUMA "BUGÜN"Ü BUGÜNE SORAR (2026-08-22)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `getUserChallengeStatus` / `claimDailyReward` eşiği `currentChainCount`a
 * soruyordu. O alan şemada BİLİNÇLİ olarak çok-günlüktür:
 *   *"Aktif streak boyunca tamamlanan Chain Complete (Omegatsu) sayisi…
 *     Aynı gün birden fazla chain olursa hepsi sayılır."*
 * ve yalnız seri KIRILINCA (≥2 gün boşluk) 1'e döner.
 *
 * Ölçüldü: hedefler 50–100 (`DAILY_CHALLENGE_MODIFIERS`) ve
 * `recordActivity(userId,'EXECUTE', …, { zincir: true })` HER Omegatsu'da çağrılıyor
 * (`lfa.socket.ts`). Yani eşiği ömründe bir kez geçen oyuncu, serisi
 * kırılmadığı sürece HER GÜNÜN meydan okumasını HİÇ OYNAMADAN geçmiş
 * sayılıyordu; claim kilidi UTC gece yarısı sıfırlandığı için her gün TAZE
 * P1X alıyordu. Ekrandaki `currentChain / targetChain` çubuğu da "bugün"
 * diye ömür sayacı gösteriyordu.
 *
 * NİYET ÜÇ AYRI YERDE YAZILI ve üçü de "bugün" diyor: servis başlığı
 * (*"user's progress vs today's target chain count"*), config yorumu
 * (*"minimum chain count to 'complete' the challenge"*) ve OYUNCU METNİ
 * (*"A short target, a modest purse. Show up and finish it."*).
 * Yani bu bir kalibrasyon tercihi değil — YANLIŞ ALANIN OKUNMASIYDI.
 *
 * ⚠ ZORLUK DEĞİŞTİ, GÖRÜNÜR OLSUN: hedefler (50–100) AYNEN korundu, yalnız
 * sayaç dürüstleşti. Bu, meydan okumayı bugüne kadar olduğundan ZOR yapar.
 * Sayı UYDURULMADI — config'te yazılı olan neyse o uygulanıyor. Kalibrasyon
 * bir config satırıdır ve Reader'ın veto hakkı saklıdır.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Ömür sayacı yüksekken bugün oynanmadıysa ilerleme 0'dır.
 * 2. 🔴 Bugün oynandıysa ilerleme bugünkü sayıdır.
 * 3. 🔴 Dünkü kayıt bugüne SAYILMAZ (tarih karşılaştırılır; sayı tek başına
 *    bayat mı taze mi olduğunu söyleyemez).
 * 4. `recordActivity` gün değişince sayacı 1'e kurar, aynı gün ARTIRIR.
 */
// Redis test ortamında kapalı — claim KİLİDİ bu süitin konusu DEĞİL, sabitlenir
// (tek değişken kuralı). Konu: eşiğin HANGİ SAYACA sorulduğu.
jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: { get: jest.fn().mockResolvedValue(null), set: jest.fn(), setEx: jest.fn(), del: jest.fn(), isOpen: false },
  redisOptions: { url: 'redis://localhost:6379' },
  publisher: { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') },
  subscriber: { subscribe: jest.fn(), unsubscribe: jest.fn(), isOpen: false },
}));

import prisma from '../../src/core/config/db';
import { getUserChallengeStatus } from '../../src/features/daily-challenge/daily-challenge.service';
import { recordActivity } from '../../src/features/mission/mission.progress.service';

let USER = '';

const utcBugun = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
};
const gunOnce = (n: number) => {
  const d = utcBugun();
  d.setUTCDate(d.getUTCDate() - n);
  return d;
};

beforeAll(async () => {
  const t = Date.now();
  USER = `dc${t}`.slice(0, 20);
  await prisma.user.create({
    data: {
      id: USER,
      username: USER.toLowerCase(),
      email: `${USER.toLowerCase()}@cryptohighway.com`,
      name: USER,
      identities: { email: [`${USER.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
});

const kur = (yama: Record<string, unknown>) =>
  prisma.userMissionProgress.upsert({
    where: { userId: USER },
    create: { userId: USER, ...yama },
    update: yama,
  });

describe('Daily Challenge — "bugün" bugüne sorulur', () => {
  it('🔴 VAKUM KORUMASI: hedef gerçekten 50+ ve durum okunabiliyor', async () => {
    await kur({ currentChainCount: 0, dailyChainCount: 0, dailyChainDate: null });
    const s = await getUserChallengeStatus(USER);
    expect(s.targetChain).toBeGreaterThanOrEqual(50);
    expect(s.currentChain).toBe(0);
    expect(s.hasMet).toBe(false);
  });

  it('🔴 ÖMÜR SAYACI YÜKSEK AMA BUGÜN OYNANMADI → ilerleme 0, hak YOK', async () => {
    // Kusurun tam hâli: 999 chain ömür boyunca birikmiş, bugün hiç oynanmamış.
    await kur({ currentChainCount: 999, dailyChainCount: 0, dailyChainDate: null });
    const s = await getUserChallengeStatus(USER);
    expect(s.currentChain).toBe(0);
    expect(s.hasMet).toBe(false);
  });

  it('🔴 DÜNKÜ KAYIT BUGÜNE SAYILMAZ — tarih karşılaştırılır', async () => {
    await kur({ currentChainCount: 999, dailyChainCount: 500, dailyChainDate: gunOnce(1) });
    const s = await getUserChallengeStatus(USER);
    expect(s.currentChain).toBe(0);
    expect(s.hasMet).toBe(false);
  });

  it('BUGÜN OYNANDIYSA bugünkü sayı okunur ve eşik geçilebilir', async () => {
    await kur({ currentChainCount: 3, dailyChainCount: 500, dailyChainDate: utcBugun() });
    const s = await getUserChallengeStatus(USER);
    expect(s.currentChain).toBe(500);
    expect(s.hasMet).toBe(true);
  });

  it('🔴 `recordActivity` gün değişince 1\'e kurar, aynı gün ARTIRIR', async () => {
    // Dünden kalma bir sayaçla başla.
    await kur({ dailyChainCount: 77, dailyChainDate: gunOnce(1), lastActiveDate: gunOnce(1) });
    await recordActivity(USER, 'EXECUTE', 0, undefined, { zincir: true }); // LFA Omegatsu (KARAR 129)
    const p1 = await prisma.userMissionProgress.findUniqueOrThrow({ where: { userId: USER } });
    expect(p1.dailyChainCount).toBe(1); // dünkü 77 taşınmadı

    await recordActivity(USER, 'EXECUTE', 0, undefined, { zincir: true }); // LFA Omegatsu (KARAR 129)
    const p2 = await prisma.userMissionProgress.findUniqueOrThrow({ where: { userId: USER } });
    expect(p2.dailyChainCount).toBe(2); // aynı gün artıyor
    expect(p2.dailyChainDate?.getTime()).toBe(utcBugun().getTime());
  }, 30000);

  it('ÇOK-GÜNLÜK SAYAÇ BOZULMADI — `currentChainCount` hâlâ birikiyor', async () => {
    // Bu alanın çok-günlüğü BİLİNÇLİ (şema yorumu); düzeltme onu değiştirmez.
    const once = await prisma.userMissionProgress.findUniqueOrThrow({ where: { userId: USER } });
    await recordActivity(USER, 'EXECUTE', 0, undefined, { zincir: true }); // LFA Omegatsu (KARAR 129)
    const sonra = await prisma.userMissionProgress.findUniqueOrThrow({ where: { userId: USER } });
    expect(sonra.currentChainCount).toBe(once.currentChainCount + 1);
  }, 30000);
});
