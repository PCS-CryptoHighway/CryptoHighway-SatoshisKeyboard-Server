/**
 * SIRALAMA ÖDÜLÜ — DAĞITIM SAHİPLENMESİ (rapor 08 §9b, 2026-08-29)
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `distributeLeaderboardRewards` sırası şuydu:
 *   `findUnique` (defter satırı var mı) → TÜM ÖDÜLLER DAĞITILIR → `upsert`
 * Yani defter satırı ödemeler BİTTİKTEN SONRA yazılıyordu ve arada koca bir
 * pencere vardı.
 *
 * ═══ YARIŞ ULAŞILABİLİR — ÖLÇÜLDÜ, VARSAYILMADI ═════════════════════════
 *   · cron: `scheduler.ts:319` bu fonksiyonu 00:05'te çağırıyor
 *   · HTTP: `leaderboard.reward.controller.ts:114` AYNI fonksiyonu bir
 *     uçtan çağırıyor (elle/admin tetik)
 * İkisi aynı ana denk gelirse İKİSİ de `existing === null` görür ve İKİSİ
 * de her hak sahibine ödül verir. **Çift ödeme sessizdir:** hiçbir test
 * kırılmaz, hiçbir log kırmızı yanmaz, defterde tek satır kalır.
 *
 * ⚠ `ecosystem.config.js` tek örnek (`instances: 1`) — bu cron'un KENDİ
 *   kendiyle örtüşmesini engeller ama HTTP ucunu ENGELLEMEZ. Tek örnek bu
 *   yarışı kapatmaz; kapattığını sanmak en pahalı yanılgı olurdu.
 *
 * ⇒ Çözüm bu depoda kanonik ve aynı gün üç kez uygulandı (O-2 · O-3 ·
 *   `daily-return.service.ts`: *"claim insert'i transaction'ın İLK
 *   yazısıdır"*): `createMany({ skipDuplicates })` = `ON CONFLICT DO
 *   NOTHING`. Hata doğmaz, dolayısıyla yakalanması da gerekmez.
 *
 * ⚠ VE ÇÖKEN BİR KOŞUM SONSUZA DEK BLOKLAMAZ: bayat `IN_PROGRESS`
 *   devralınır. Aksi hâlde çift ödemeyi kapatırken o dönemin ödülünü
 *   KALICI olarak öldürürdük — farklı ama eşit derecede sessiz bir kayıp.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { distributeLeaderboardRewards } from '../../src/features/leaderboard/reward/leaderboard.reward.service';
import { invalidateBotIdentityCache } from '../../src/features/bots/bot.identity';
import { resolvePeriodDates } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';

const A = 'sahip-oyuncu-a';
const B = 'sahip-oyuncu-b';
const PERIOD = 'DAILY' as const;
const BOARD = 'lfa';
const ODUL = 100;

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

/** Servisin okuduğu dönem — AYNI formülle türetilir, elle yazılmaz. */
function hedefDonem(offsetDays = 1): Date {
  const t = new Date();
  t.setDate(new Date().getDate() - offsetDays);
  return resolvePeriodDates(PERIOD, t).periodStart;
}

async function goldMiktari(userId: string): Promise<number> {
  const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  if (!gold) return 0;
  const ui = await prisma.userItem.findFirst({
    where: { userId, itemId: gold.id },
    select: { quantity: true },
  });
  return ui?.quantity ?? 0;
}

/** Her testin kendi temiz zemini: defter satırı ve Gold sıfırlanır. */
async function sifirla() {
  await prisma.leaderboardRewardDistribution.deleteMany({ where: { leaderboardId: BOARD } });
  const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  if (gold) await prisma.userItem.deleteMany({ where: { itemId: gold.id } });
}

let periodStart: Date;

beforeAll(async () => {
  await resetDatabase();
  invalidateBotIdentityCache();
  await makeUser(A);
  await makeUser(B);

  // ⚠ Fikstür UYDURULMADI: `tests/reward/leaderboard-reward-retry.test.ts`
  // emsali birebir (`Game` `gameCode`/`status`/`icon` ister, `Category`
  // `gameId` ister — ikisi de tsc tarafından zorunlu).
  const game = await prisma.game.create({
    data: {
      name: 'Sahip Game',
      slug: 'sahip-game',
      description: 'dagitim sahiplenmesi',
      status: 'ACTIVE',
      icon: '',
      gameCode: 'SAHIP',
    },
  });
  const category = await prisma.category.create({
    data: { name: 'Sahip Cat', gameId: game.id },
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

  periodStart = hedefDonem();
  for (const [userId, score] of [
    [A, 500],
    [B, 100],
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

  await prisma.leaderboardRewardConfig.create({
    data: {
      leaderboardId: BOARD,
      periodType: PERIOD,
      isActive: true,
      tiers: {
        createMany: {
          data: [{ minRank: 1, maxRank: 2, rewards: { type: 'GOLD', amount: ODUL } }],
        },
      },
    },
  });
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('sıralama ödülü — dağıtım sahiplenmesi', () => {
  it('🔴 VAKUM KORUMASI: temiz dağıtım GERÇEKTEN ödüyor', async () => {
    // Bu olmadan aşağıdaki "ödemedi" iddiaları boşluğa bakar: hiç ödemiyorsa
    // hepsi bedavaya yeşil kalır ([[feedback_vakum_basari]]).
    await sifirla();
    const r = await distributeLeaderboardRewards(BOARD, PERIOD, 1);
    expect({
      durum: r?.status,
      a: await goldMiktari(A),
      b: await goldMiktari(B),
    }).toEqual({ durum: 'COMPLETED', a: ODUL, b: ODUL });
  }, 90000);

  it('🔴 BAŞKA KOŞUM İÇERİDEYKEN ÖDEME YAPILMAZ (asıl iddia)', async () => {
    await sifirla();
    // Karşı koşum sahiplenmeyi az önce aldı ve hâlâ dağıtıyor.
    await prisma.leaderboardRewardDistribution.create({
      data: {
        leaderboardId: BOARD,
        periodType: PERIOD,
        periodStart,
        status: 'IN_PROGRESS',
        processedAt: new Date(),
        meta: { processId: 'karsi-kosum' },
      },
    });

    const r = await distributeLeaderboardRewards(BOARD, PERIOD, 1);

    // 🔴 Eski kodda bu dal `COMPLETED` de `COMPLETED_WITH_ERRORS` de
    // olmadığı için AÇIKTI ⇒ ikinci koşum herkese YENİDEN öderdi.
    expect({
      durum: r?.status,
      a: await goldMiktari(A),
      b: await goldMiktari(B),
    }).toEqual({ durum: 'SKIPPED_IN_PROGRESS', a: 0, b: 0 });
  }, 90000);

  it('🔴 ÇÖKEN KOŞUM DÖNEMİ SONSUZA DEK ÖLDÜRMEZ — bayat sahiplenme devralınır', async () => {
    // Çift ödemeyi kapatırken o dönemin ödülünü KALICI olarak öldürmek,
    // farklı ama eşit derecede sessiz bir kayıp olurdu.
    await sifirla();
    await prisma.leaderboardRewardDistribution.create({
      data: {
        leaderboardId: BOARD,
        periodType: PERIOD,
        periodStart,
        status: 'IN_PROGRESS',
        processedAt: new Date(Date.now() - 3 * 60 * 60 * 1000), // 3 saat önce
        meta: { processId: 'coken-kosum' },
      },
    });

    const r = await distributeLeaderboardRewards(BOARD, PERIOD, 1);
    expect({
      durum: r?.status,
      a: await goldMiktari(A),
    }).toEqual({ durum: 'COMPLETED', a: ODUL });
  }, 90000);

  it('🔴 TAMAMLANMIŞ dağıtım ikinci kez ÖDEMEZ (regresyon)', async () => {
    await sifirla();
    await prisma.leaderboardRewardDistribution.create({
      data: {
        leaderboardId: BOARD,
        periodType: PERIOD,
        periodStart,
        status: 'COMPLETED',
        meta: {},
      },
    });
    const r = await distributeLeaderboardRewards(BOARD, PERIOD, 1);
    expect({ durum: r?.status, a: await goldMiktari(A) }).toEqual({
      durum: 'SKIPPED_ALREADY_PROCESSED',
      a: 0,
    });
  }, 90000);
});

describe('YAPISAL: sahiplenme ÖDEMEDEN ÖNCE gelir', () => {
  it('🔴 `createMany`+`skipDuplicates` sahiplenmesi `grantReward` çağrısından ÖNCE', () => {
    // Davranış testi bir senaryo ölçer; bu iddia SIRAYI çiviler. Sahiplenme
    // yeniden sona kayarsa yarış geri döner — ve o hâl, testin yakalayamayacağı
    // kadar dar bir pencerede yaşayabilir.
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/leaderboard/reward/leaderboard.reward.service.ts'),
      'utf-8',
    );
    const govde = kaynak.slice(kaynak.indexOf('export const distributeLeaderboardRewards'));
    const sahiplenme = govde.indexOf('skipDuplicates: true');
    const odeme = govde.indexOf('await grantReward(');

    expect(sahiplenme).toBeGreaterThan(-1);
    expect(odeme).toBeGreaterThan(-1);
    expect(sahiplenme).toBeLessThan(odeme);
  });
});
