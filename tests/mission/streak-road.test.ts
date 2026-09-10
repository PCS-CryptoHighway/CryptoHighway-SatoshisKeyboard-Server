/**
 * THE ROAD + KIRILMA GERÇEĞİ — F04 §3.2 · §5.1-5.5 (2026-09-10)
 *
 * ═══ KUSUR NEYDİ ═══════════════════════════════════════════════════════
 * `streakBroken` tx içinde hesaplanıyor ama DIŞARI ÇIKMIYORDU; `getProgress`
 * de taşımıyordu — iOS kırılmayı `old != nil` çıkarımıyla TAHMİN ediyordu.
 * Merdiven seremonisi de istemcide (`@State` guard, "flame.fill", istemci
 * ladder dizisi) yaşıyordu: ilk fetch'te gelmiyor, tekrar-koruması cihazda.
 *
 * ═══ YASALAR ═══════════════════════════════════════════════════════════
 *  Y1 Sunucu kırılmayı SÖYLER — tembel yolda (eylemden önce) da eylemli yolda
 *     da; ve TEK ATIŞ: bir kez okununca susar, eylem aynı kırılmayı yeniden
 *     söylemez. Rekor (`longestStreak`) dokunulmaz.
 *  Y2 Mühür ÖMÜRDE BİR KEZ (@@unique + skipDuplicates): aynı basamak ikinci
 *     geçişte mühürlenmez; bekleyen seremoni sunucuda, ack DB'ye yazar.
 *  Y3 Misafir mühürlenmez (sessiz atlama — throw yok).
 *  Y4 Bayrak kapalıyken mühür yok (çifte karanlık).
 *  Y5 Anahtar max(longestStreak): kırılıp 2'ye dönen ama rekoru 40 olan oyuncu
 *     7 ve 30'u AYNI geçişte alır (retro kaskadı ücretsiz).
 *  Y6 Şema korkuluğu K-1: THE ROAD migration'ında currency kolonu YOK.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { recordActivity, getProgress, ackStreakCeremony } from '../../src/features/mission/mission.progress.service';
import { seedStreakMilestones } from '../../src/seed/streak-milestones.seed';

const DAY = 86_400_000;
const utcToday = (): Date => {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
};
const gunOnce = (n: number): Date => new Date(utcToday().getTime() - n * DAY);

let seq = 0;
function uid(tag: string): string {
  seq += 1;
  return `road${String(seq).padStart(3, '0')}${tag}`.slice(0, 40);
}

async function mkUser(tag: string, isGuest = false): Promise<string> {
  const id = uid(tag);
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: !isGuest,
      status: 'ACTIVE',
      isGuest,
    },
  });
  return id;
}

async function ilerleme(userId: string, currentStreak: number, longestStreak: number, lastActive: Date) {
  await prisma.userMissionProgress.upsert({
    where: { userId },
    create: { userId, currentStreak, longestStreak, lastActiveDate: lastActive },
    update: { currentStreak, longestStreak, lastActiveDate: lastActive },
  });
}

async function bayrak(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'STREAK_MILESTONES_ENABLED' },
    create: { key: 'STREAK_MILESTONES_ENABLED', enabled, rolloutPercent: 100 },
    update: { enabled, rolloutPercent: 100 },
  });
}

const olusturulan: string[] = [];

beforeAll(async () => {
  await seedStreakMilestones(prisma);
  await prisma.streakMilestoneDef.updateMany({ where: { day: { in: [7, 30] } }, data: { active: true } });
  await bayrak(true);
});

afterAll(async () => {
  await prisma.userStreakMilestone.deleteMany({ where: { userId: { in: olusturulan } } });
  await prisma.userMissionProgress.deleteMany({ where: { userId: { in: olusturulan } } });
  await prisma.user.deleteMany({ where: { id: { in: olusturulan } } });
  await prisma.streakMilestoneDef.updateMany({ data: { active: false } });
  await bayrak(false);
  await prisma.$disconnect();
});

describe('Y1 — SUNUCU KIRILMAYI SÖYLER, TEK ATIŞ', () => {
  it('tembel yol: dün kaçırıldı, eylem yok → söyler; ikinci okuma susar; eylem aynı kırılmayı yeniden söylemez', async () => {
    const u = await mkUser('lazy'); olusturulan.push(u);
    await ilerleme(u, 5, 5, gunOnce(3));
    const ilk = await getProgress(u);
    expect(ilk.streakBroken).toBe(true);
    expect(ilk.brokenFrom).toBe(5);
    expect(ilk.brokenAt?.getTime()).toBe(gunOnce(2).getTime());
    expect(ilk.longestStreak).toBe(5); // rekor dokunulmaz
    expect(ilk.sealedMilestoneCount).toBe(0); // mühür yok → kart "işaretlerin mühürlü kalır" DEMEZ
    const ikinci = await getProgress(u);
    expect(ikinci.streakBroken).toBe(false);
    expect(ikinci.brokenFrom).toBeNull();
    // Eylem gelir: sıfırlar ve SONUÇTA söyler — ama /progress ikinci kez söylemez (aynı kırılma).
    const r = await recordActivity(u, 'EXECUTE', 1);
    expect(r.streakBroken).toBe(true);
    expect(r.brokenFrom).toBe(5);
    expect(r.progress.currentStreak).toBe(1);
    expect(r.progress.longestStreak).toBe(5);
    const ucuncu = await getProgress(u);
    expect(ucuncu.streakBroken).toBe(false);
  });

  it('eylemli yol: uygulama açılmadan eylem geldi → sonuç söyler, sonra /progress bir kez söyler ve susar', async () => {
    const u = await mkUser('act'); olusturulan.push(u);
    await ilerleme(u, 9, 9, gunOnce(4));
    const r = await recordActivity(u, 'EXECUTE', 1);
    expect(r.streakBroken).toBe(true);
    expect(r.brokenFrom).toBe(9);
    const p1 = await getProgress(u);
    expect(p1.streakBroken).toBe(true);
    expect(p1.brokenFrom).toBe(9);
    expect(p1.brokenAt?.getTime()).toBe(gunOnce(3).getTime());
    const p2 = await getProgress(u);
    expect(p2.streakBroken).toBe(false);
  });

  it('KONTROL — kırılma yoksa yalan yok (dün oynadı → false)', async () => {
    const u = await mkUser('ok'); olusturulan.push(u);
    await ilerleme(u, 3, 3, gunOnce(1));
    const p = await getProgress(u);
    expect(p.streakBroken).toBe(false);
    expect(p.brokenAt).toBeNull();
  });
});

describe('Y2 — MÜHÜR ÖMÜRDE BİR KEZ · bekleyen seremoni · ack', () => {
  it('7. gün mühürlenir, tekrar mühürlenmez; pending sunucudan, ack DB\'ye', async () => {
    const u = await mkUser('seal'); olusturulan.push(u);
    await ilerleme(u, 6, 6, gunOnce(1));
    const r1 = await recordActivity(u, 'EXECUTE', 1);
    expect(r1.progress.currentStreak).toBe(7);
    expect(r1.newlySealed).toEqual([7]);
    const r2 = await recordActivity(u, 'EXECUTE', 1); // aynı gün ikinci eylem
    expect(r2.newlySealed).toEqual([]);
    const p = await getProgress(u);
    expect(p.pendingCeremony.map(c => c.day)).toEqual([7]);
    expect(p.pendingCeremony[0]).toMatchObject({ code: 'ROAD_WEEK', markAsset: 'StreakBadgeT6', titleEn: 'THE WEEK', titleTr: 'HAFTA', retro: false });
    expect(p.sealedMilestoneCount).toBe(1);
    expect(await ackStreakCeremony(u, [7])).toBe(1);
    expect((await getProgress(u)).pendingCeremony).toEqual([]);
    expect(await ackStreakCeremony(u, [7])).toBe(0);
    const satir = await prisma.userStreakMilestone.findMany({ where: { userId: u } });
    expect(satir).toHaveLength(1);
  });
});

describe('Y3/Y4 — misafir ve bayrak', () => {
  it('Y3 misafir mühürlenmez (sessiz)', async () => {
    const u = await mkUser('guest', true); olusturulan.push(u);
    await ilerleme(u, 6, 6, gunOnce(1));
    const r = await recordActivity(u, 'EXECUTE', 1);
    expect(r.progress.currentStreak).toBe(7);
    expect(r.newlySealed).toEqual([]);
    expect(await prisma.userStreakMilestone.count({ where: { userId: u } })).toBe(0);
  });

  it('Y4 bayrak kapalıyken mühür yok', async () => {
    await bayrak(false);
    try {
      const u = await mkUser('flag'); olusturulan.push(u);
      await ilerleme(u, 6, 6, gunOnce(1));
      const r = await recordActivity(u, 'EXECUTE', 1);
      expect(r.progress.currentStreak).toBe(7);
      expect(r.newlySealed).toEqual([]);
    } finally {
      await bayrak(true);
    }
  });
});

describe('Y5 — anahtar max(longestStreak): retro kaskadı ücretsiz', () => {
  it('kırılıp 2\'ye dönen ama rekoru 40 olan oyuncu 7 ve 30\'u aynı geçişte alır', async () => {
    const u = await mkUser('retro'); olusturulan.push(u);
    await ilerleme(u, 1, 40, gunOnce(1));
    const r = await recordActivity(u, 'EXECUTE', 1);
    expect(r.progress.currentStreak).toBe(2);
    expect(r.newlySealed).toEqual([7, 30]);
  });
});

describe('Y6 — şema korkuluğu K-1: para kolonu YOK', () => {
  it('THE ROAD migration\'ında delta/gold/p1x/items kolonu yok; INTEGER yalnız day ve lastBrokenFrom', () => {
    // Yorum kodu taklit eder: `-- …` satırları SÖKÜLÜR, yalnız SQL ölçülür.
    const sql = fs
      .readFileSync(path.resolve(__dirname, '../../prisma/migrations/20260910170000_streak_road/migration.sql'), 'utf8')
      .split('\n')
      .filter(l => !l.trim().startsWith('--'))
      .join('\n');
    expect(sql).not.toMatch(/delta|gold|p1x|itemsJson|DECIMAL|DOUBLE|REAL|BIGINT/i);
    const intKolonlar = [...sql.matchAll(/"(\w+)" INTEGER/g)].map(m => m[1]).sort();
    expect(intKolonlar).toEqual(['day', 'day', 'lastBrokenFrom']);
  });
});
