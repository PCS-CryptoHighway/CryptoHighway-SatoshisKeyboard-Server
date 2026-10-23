/**
 * Blok 419 · KARAR 127 — Sefer sıralama girdisi (Slot 2 + SIRALAMA çarpanı) · 2026-10-23
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `enIyiSiralama` 97ce8cd4'ten beri `null` sabitti: Slot 2 hiç açılmıyor, SIRALAMA hep ×1,00
 * (`OLCUM-418-SEFER-SLOT2-2026-10-23.md`). Yazıcı: oyuncunun KAPANMIŞ ve dağıtımı COMPLETED
 * olan GÜNLÜK dönemlerindeki en iyi `lfaSira`sı (bot hariç). Aynı değer yuvayı ve çarpanı
 * besler. Bayrak `SK_SEFER_SIRALAMA_ENABLED` KAPALI doğar; bu süit bayrağı yalnız kendi
 * oyuncusuna `allowUserIds` ile açar (paralel süitlerin oyuncuları etkilenmez).
 *
 *  R0 BAYRAK KAPALI = BUGÜN — sıra 1 olsa da slot 1, kırılım `siralama: null` ile birebir.
 *  R1 sıra 26 → slot 1 · ×1,10 (eşik 25)
 *  R2 sıra 11 → slot 2 · ×1,50
 *  R3 sıra 1  → slot 2 · ×3,00; seferGonder kırılımı 300 taşır
 *  R4 AÇIK dönem sayılmaz (dağıtımı COMPLETED olsa bile)
 *  R5 dağıtımı COMPLETED olmayan (FAILED · satırsız) kapanmış dönem sayılmaz
 *  R6 bot üstte → sayılmaz (sıra bot hariç)
 *  R7 SAPMA ÖLÇÜMÜ — misafir üstteyse `lfaSira` 2 der, ödül (bot ∪ misafir hariç) 1 öderdi
 *  R8 haftalık dönem sayılmaz (söz «günlük»)
 */
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { invalidateBotIdentityCache } from '../../src/features/bots/bot.identity';
import { getExcludedRewardUserIds } from '../../src/features/user/account-link.guard';
import { lfaSira } from '../../src/features/leaderboard/leaderboard.service';
import {
  SEFER_SIRALAMA_BAYRAGI,
  enIyiGunlukSira,
  seferDurumu,
  seferGonder,
} from '../../src/features/sefer/sefer.service';
import { seferGetirisi, slotSayisi } from '../../src/features/sefer/sefer.hesap';

const T = Date.now().toString(36);
const OYUNCU = `s419o${T}`.slice(0, 20);
/** Üstteki 25 sıradan oyuncu (sıra 26'yı kurmak için). */
const USTLER = Array.from({ length: 25 }, (_, i) => `s419u${i}${T}`.slice(0, 20));
const BOT = `s419b${T}`.slice(0, 20);
const MISAFIR = `s419m${T}`.slice(0, 20);
let ITEM = '';
let USER_ITEM = '';

/** 2001 dönemleri: paralel süitlerin `lfa` dağıtım satırlarıyla çakışmaz. */
const gun = (d: number) => new Date(Date.UTC(2001, 0, d));
const SIMDI = new Date(Date.UTC(2001, 0, 20, 12)); // açık günlük dönem = 2001-01-20

async function kullanici(id: string, ek: { isBot?: boolean; isGuest?: boolean } = {}) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
      ...ek,
    },
  });
}

async function skor(userId: string, periodStart: Date, bestScore: number, periodType: 'DAILY' | 'WEEKLY' = 'DAILY') {
  await prisma.lfaLeaderboard.create({
    data: { userId, periodType, periodStart, bestScore, bestScoredAt: periodStart },
  });
}

async function defter(periodStart: Date, status: string, periodType: 'DAILY' | 'WEEKLY' = 'DAILY') {
  await prisma.leaderboardRewardDistribution.upsert({
    where: { leaderboardId_periodType_periodStart: { leaderboardId: 'lfa', periodType, periodStart } },
    update: { status },
    create: { leaderboardId: 'lfa', periodType, periodStart, status },
  });
}

async function bayrak(acik: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: SEFER_SIRALAMA_BAYRAGI },
    update: { enabled: false, payload: acik ? { allowUserIds: [OYUNCU] } : {} },
    create: {
      key: SEFER_SIRALAMA_BAYRAGI,
      enabled: false,
      rolloutPercent: 0,
      description: 'test',
      payload: acik ? { allowUserIds: [OYUNCU] } : {},
    },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* önbellek yumuşak bağımlılık */ }
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await kullanici(OYUNCU);
  for (const u of USTLER) await kullanici(u);
  await kullanici(BOT, { isBot: true });
  await kullanici(MISAFIR, { isGuest: true });
  invalidateBotIdentityCache();
  await prisma.userMissionProgress.create({ data: { userId: OYUNCU, currentStreak: 1 } });

  const game = await prisma.game.create({
    data: { name: `g419${T}`, slug: `g419${T}`, description: 's419', status: 'ACTIVE', icon: '', gameCode: `G419${T}` },
  });
  const item = await prisma.item.create({
    data: { name: `i419${T}`, itemCode: `S419_${T}`, gameId: game.id, description: 's419', imageUrl: '', status: 'ACTIVE' },
  });
  ITEM = item.id;
  USER_ITEM = (await prisma.userItem.create({
    data: { userId: OYUNCU, itemId: ITEM, level: 0, acquisition: 'EARNED_DROP', quantity: 1 },
  })).id;
});

afterAll(async () => {
  await bayrak(false);
  const herkes = [OYUNCU, BOT, MISAFIR, ...USTLER];
  await prisma.sefer.deleteMany({ where: { userId: OYUNCU } });
  await prisma.userItem.deleteMany({ where: { userId: OYUNCU } });
  await prisma.item.deleteMany({ where: { id: ITEM } });
  await prisma.lfaLeaderboard.deleteMany({ where: { userId: { in: herkes } } });
  await prisma.leaderboardRewardDistribution.deleteMany({
    where: { leaderboardId: 'lfa', periodStart: { gte: gun(1), lt: gun(32) } },
  });
  await prisma.userMissionProgress.deleteMany({ where: { userId: OYUNCU } });
  await prisma.user.deleteMany({ where: { id: { in: herkes } } });
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('Blok 419 · KARAR 127 — Sefer sıralama girdisi', () => {
  it('R1 sıra 26 → slot 1 · ×1,10', async () => {
    // 2001-01-02: 25 üst oyuncu, oyuncu 26.
    for (const [i, u] of USTLER.entries()) await skor(u, gun(2), 1000 - i);
    await skor(OYUNCU, gun(2), 10);
    await defter(gun(2), 'COMPLETED');
    await bayrak(true);

    expect(await enIyiGunlukSira(OYUNCU, SIMDI)).toBe(26);
    const d = await seferDurumu(OYUNCU, SIMDI);
    expect(d.slotTavani).toBe(1);
  });

  it('R4 açık dönem sayılmaz (dağıtımı COMPLETED olsa bile)', async () => {
    await skor(OYUNCU, gun(20), 999_999); // açık dönemde tek başına 1.
    await defter(gun(20), 'COMPLETED');
    expect(await enIyiGunlukSira(OYUNCU, SIMDI)).toBe(26);
  });

  it('R5 dağıtımı COMPLETED olmayan kapanmış dönem sayılmaz', async () => {
    await skor(OYUNCU, gun(3), 999_999); // FAILED
    await defter(gun(3), 'FAILED');
    await skor(OYUNCU, gun(4), 999_999); // defter satırı yok
    expect(await enIyiGunlukSira(OYUNCU, SIMDI)).toBe(26);
  });

  it('R8 haftalık dönem sayılmaz', async () => {
    await skor(OYUNCU, gun(1), 999_999, 'WEEKLY');
    await defter(gun(1), 'COMPLETED', 'WEEKLY');
    expect(await enIyiGunlukSira(OYUNCU, SIMDI)).toBe(26);
  });

  it('R6 bot üstte → sıra bot hariç', async () => {
    // 2001-01-05: 10 üst oyuncu + 1 bot oyuncunun üstünde → sıra 11.
    for (const [i, u] of USTLER.slice(0, 10).entries()) await skor(u, gun(5), 1000 - i);
    await skor(BOT, gun(5), 5000);
    await skor(OYUNCU, gun(5), 10);
    await defter(gun(5), 'COMPLETED');
    expect(await enIyiGunlukSira(OYUNCU, SIMDI)).toBe(11);
  });

  it('R2 sıra 11 → slot 2 · ×1,50', async () => {
    const d = await seferDurumu(OYUNCU, SIMDI);
    expect(d.slotTavani).toBe(2);
    expect(seferGetirisi({ saat: 4, itemLevel: 0, siralama: 11, seriGun: 1, kalibrasyonBasamagi: 0 }).siralamaYuz).toBe(150);
  });

  it('R7 SAPMA — misafir üstteyse lfaSira 2, ödül sırası 1', async () => {
    await skor(MISAFIR, gun(6), 5000);
    await skor(OYUNCU, gun(6), 10);
    await defter(gun(6), 'COMPLETED');

    const sira = await lfaSira(OYUNCU, 'DAILY', gun(6));
    // Worker'ın kuralı: bot ∪ misafir dışarıda, kalan sıralı (lfa-leaderboard-reward.worker.ts).
    const disari = (await getExcludedRewardUserIds())!;
    const satirlar = await prisma.lfaLeaderboard.findMany({
      where: { periodType: 'DAILY', periodStart: gun(6) },
      orderBy: [{ bestScore: 'desc' }],
      select: { userId: true },
    });
    const odulSirasi = satirlar.filter(s => !disari.has(s.userId)).findIndex(s => s.userId === OYUNCU) + 1;
    expect({ lfaSira: sira?.rank, odulSirasi }).toEqual({ lfaSira: 2, odulSirasi: 1 });
    // Motor tutucu: en iyi değer R6'nın 11'i değil, bu dönemin 2'si.
    expect(await enIyiGunlukSira(OYUNCU, SIMDI)).toBe(2);
  });

  it('R3 sıra 1 → slot 2 · gönderim kırılımı ×3,00', async () => {
    await skor(OYUNCU, gun(7), 999_999);
    await defter(gun(7), 'COMPLETED');
    expect(await enIyiGunlukSira(OYUNCU, SIMDI)).toBe(1);

    const g = await seferGonder(OYUNCU, USER_ITEM, 4);
    expect(g.kirilim.siralamaYuz).toBe(300);
    expect(g.kirilim).toEqual(seferGetirisi({ saat: 4, itemLevel: 0, siralama: 1, seriGun: 1, kalibrasyonBasamagi: 0 }));
    await prisma.sefer.deleteMany({ where: { userId: OYUNCU } });
  });

  it('R0 bayrak KAPALI = bugün: sıra 1 olsa da slot 1 ve kırılım siralama:null ile birebir', async () => {
    await bayrak(false);
    const d = await seferDurumu(OYUNCU, SIMDI);
    expect(d.slotTavani).toBe(slotSayisi({ seriGun: 1, enIyiSiralama: null, kalibrasyonBasamagi: 0 }));
    expect(d.slotTavani).toBe(1);

    const g = await seferGonder(OYUNCU, USER_ITEM, 4);
    const bugun = seferGetirisi({ saat: 4, itemLevel: 0, siralama: null, seriGun: 1, kalibrasyonBasamagi: 0 });
    expect(JSON.stringify(g.kirilim)).toBe(JSON.stringify(bugun));
    const kayit = await prisma.sefer.findUniqueOrThrow({ where: { id: g.seferId } });
    // jsonb anahtar sırasını kendi düzenler; kayıt değer olarak birebir.
    expect(kayit.kirilim).toStrictEqual({ ...bugun });
    await prisma.sefer.deleteMany({ where: { userId: OYUNCU } });
  });
});
