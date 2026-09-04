/**
 * F25.11 — ASILI DAĞITIM SATIRI KENDİLİĞİNDEN KAPANIR (2026-09-04).
 *
 * ═══ ÖLÇÜM (prod, salt-okur, 25-2 ve 25-4 kanıtları) ═════════════════════
 * 2026-08-31 00:05Z koşusu minerift/fightarena/mergefall için DAILY 08-30 ve
 * WEEKLY 08-24 satırlarını `IN_PROGRESS` açtı, boş tahtada kapatmadan çıktı
 * (o gün 04:02'de düzeltilen kusur). Altı satır o günden beri asılı: para
 * kaybı yok (tahta boştu) ama defter yalan söylüyor.
 *
 * Devralma kuralı VARDI (`BAYAT_SAHIPLENME_MS` = 1 saat, `distributeLeaderboardRewards`)
 * ama cron her koşuda YALNIZ "dünü" hedeflediği için asılı satırın dönemine
 * bir daha uğramıyordu. Kural doğru, HEDEF eksikti.
 *
 * ⇒ Prod'a el yazımı yerine KOD: cron her koşuda asılı satırları da hedefler,
 * mevcut devralma onları kapatır (`SKIPPED_NO_DATA` / `COMPLETED`).
 *
 * ═══ NE ÇİVİLER ═══════════════════════════════════════════════════════════
 * ① `asiliDagitimlar()` yalnız 1 saatten ESKİ `IN_PROGRESS` satırları döndürür
 *    (taze sahiplenme canlı bir koşum olabilir — dokunulmaz).
 * ② Asılı satır, dönemi hedef verilerek yeniden koşulunca KAPANIR.
 * ③ `COMPLETED` / `SKIPPED_NO_DATA` satırlar hedeflenmez.
 * ④ Yapısal: scheduler `asiliDagitimlar` çağırır ve `periodStart`ı geçer
 *    (mutasyon: çağrı silinirse kırmızı).
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import {
  asiliDagitimlar,
  distributeLeaderboardRewards,
} from '../../src/features/leaderboard/reward/leaderboard.reward.service';
import { invalidateBotIdentityCache } from '../../src/features/bots/bot.identity';
import { resolvePeriodDates } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';

const BOARD = 'minerift';
const PERIOD = 'DAILY' as const;
const SAAT = 60 * 60 * 1000;

function donem(gunOnce: number): Date {
  const t = new Date();
  t.setDate(new Date().getDate() - gunOnce);
  return resolvePeriodDates(PERIOD, t).periodStart;
}

async function satir(gunOnce: number, status: string, yasMs: number) {
  return prisma.leaderboardRewardDistribution.create({
    data: {
      leaderboardId: BOARD,
      periodType: PERIOD,
      periodStart: donem(gunOnce),
      status,
      processedAt: new Date(Date.now() - yasMs),
      meta: { processId: `t-${status}-${gunOnce}` },
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  invalidateBotIdentityCache();
  await prisma.leaderboardRewardConfig.create({
    data: {
      leaderboardId: BOARD,
      periodType: PERIOD,
      isActive: true,
      tiers: { createMany: { data: [{ minRank: 1, maxRank: 1, rewards: { type: 'GOLD', amount: 10 } }] } },
    },
  });
}, 120000);

beforeEach(async () => {
  await prisma.leaderboardRewardDistribution.deleteMany({ where: { leaderboardId: BOARD } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('F25.11 · asılı dağıtımlar', () => {
  it('🔴 VAKUM: asılı satır gerçekten yaratıldı ve BULUNUYOR', async () => {
    const eski = await satir(5, 'IN_PROGRESS', 3 * SAAT);
    const bulunan = await asiliDagitimlar();
    expect(bulunan.map(b => b.id)).toContain(eski.id);
  }, 60000);

  it('🔴 TAZE sahiplenme (10 dk) HEDEFLENMEZ — canlı koşum olabilir', async () => {
    const taze = await satir(1, 'IN_PROGRESS', 10 * 60 * 1000);
    const bulunan = await asiliDagitimlar();
    expect(bulunan.map(b => b.id)).not.toContain(taze.id);
  }, 60000);

  it('🔒 COMPLETED / SKIPPED_NO_DATA satırlar hedeflenmez', async () => {
    const a = await satir(6, 'COMPLETED', 5 * SAAT);
    const b = await satir(7, 'SKIPPED_NO_DATA', 5 * SAAT);
    const bulunan = (await asiliDagitimlar()).map(x => x.id);
    expect(bulunan).not.toContain(a.id);
    expect(bulunan).not.toContain(b.id);
  }, 60000);

  it('🔴 ASILI SATIR, dönemi hedef verilince KAPANIR (boş tahta → SKIPPED_NO_DATA)', async () => {
    const eski = await satir(5, 'IN_PROGRESS', 3 * SAAT);
    const [hedef] = await asiliDagitimlar();
    expect(hedef.id).toBe(eski.id);

    const r = await distributeLeaderboardRewards(BOARD, PERIOD, 1, hedef.periodStart);
    const sonra = await prisma.leaderboardRewardDistribution.findUniqueOrThrow({ where: { id: eski.id } });
    expect({ durum: r?.status, satir: sonra.status }).toEqual({
      durum: 'SKIPPED_NO_DATA',
      satir: 'SKIPPED_NO_DATA',
    });
    // Ve artık asılı listede DEĞİL.
    expect((await asiliDagitimlar()).map(b => b.id)).not.toContain(eski.id);
  }, 90000);

  it('🔒 hedef verilmezse eski davranış: "dün" hedeflenir (regresyon)', async () => {
    const eski = await satir(5, 'IN_PROGRESS', 3 * SAAT);
    await distributeLeaderboardRewards(BOARD, PERIOD, 1);
    const sonra = await prisma.leaderboardRewardDistribution.findUniqueOrThrow({ where: { id: eski.id } });
    expect(sonra.status).toBe('IN_PROGRESS'); // 5 gün önceki satıra dokunulmadı
  }, 90000);
});

describe('F25.11 · YAPISAL: cron asılı satırları hedefler', () => {
  const SCHED = fs.readFileSync(path.resolve(__dirname, '..', '..', 'src/jobs/scheduler.ts'), 'utf-8');
  it('🔴 scheduler `asiliDagitimlar()` çağırır ve `periodStart`ı hedef olarak geçer', () => {
    const bas = SCHED.indexOf("olcumlu('leaderboard.rewards'");
    expect(bas).toBeGreaterThan(-1); // vakum
    const govde = SCHED.slice(bas, bas + 4000);
    expect(govde).toMatch(/await asiliDagitimlar\(\)/);
    expect(govde).toMatch(/distributeLeaderboardRewards\(\s*\w+\.leaderboardId,\s*\w+\.periodType,\s*1,\s*\w+\.periodStart\s*\)/);
    // LFA burada hedeflenmez (00:00 worker'ı dağıtır — çift ödül yasağı).
    expect(govde).toMatch(/leaderboardId === 'lfa'/);
  });
});
