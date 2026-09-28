/**
 * `/sk/streak` · `/sk/trial` · `/sk/path` · SK görevleri — entegrasyon (M2 · S2-d)
 *
 * Gerçek Postgres (kendi test DB'si), gerçek geçit (`EconomyMutation`),
 * gerçek CH seri sayacı (`recordActivity`). Saat gereken sınırlar servise
 * `now` enjekte edilerek ölçülür; HTTP yolu sunucunun kendi saatiyle.
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  S1 — Seri kapalı doğar: SK_STREAK_ENABLED kapalı 404, açık 200.
 *  S2 — Taze hesap: seri 0, bugün sayılmadı, günün gold'u 10, taşlar boş.
 *  S3 — Oynamadan claim 409 NOT_PLAYED_TODAY; misafir 409 ACCOUNT_REQUIRED.
 *  S4 — Oynadıktan sonra (CH `recordActivity` EXECUTE) claim 201 gold 10,
 *       geçitten (`sk-streak:<uid>:<gün>`, SK_STREAK_REWARD), ikinci 409
 *       ALREADY_CLAIMED; eşzamanlı iki claim → tek ödeme.
 *  S5 — UTC sınırı: 23:59:59.999'da gün D alınır; 00:00'da D'nin hakkı
 *       CLAIM_DAY_CLOSED, D+1 oynanmadan NOT_PLAYED_TODAY, oynanınca alınır.
 *  S6 — Taş 7'de kozmetik (SK_COSMETIC, varyant `caps-pilot-light`, seri no'lu)
 *       + rozet anı; ertesi gün ikinci taş yok; 30'da yalnız 30 iner.
 *  S7 — Kırık seri okunurken 0 (satır yazılmaz).
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { recordActivity } from '../../src/features/mission/mission.progress.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_CUZDAN_BAYRAGI, SK_ONBOARDING_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { SK_DENEME_BAYRAGI, SK_REHBER_BAYRAGI, SK_SERI_BAYRAGI } from '../../src/features/sk-ilerleme/ilerleme.route';
import { seriTalep } from '../../src/features/sk-ilerleme/seri.service';
import { createMockAnonToken, createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

const DAY = 86_400_000;

async function bayrak(key: string, enabled: boolean, payload?: unknown) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: (payload ?? null) as never },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: (payload ?? null) as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const anon = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const bugunAnahtari = () => new Date().toISOString().slice(0, 10);

async function misafirYarat(uid: string) {
  const g = await request(app).post('/users/guest').set('Authorization', anon(uid)).send({ platform: 'IOS', birthDate: '2000-01-01' });
  expect(g.status).toBe(201);
}

/** Misafir → Apple'a bağlı hesap (h.34 paketi + G4 kiti iner). */
async function bagliYarat(uid: string) {
  await misafirYarat(uid);
  const r = await request(app)
    .post('/sk/wallet/link')
    .set('Authorization', `Bearer ${createMockIdToken(uid, `${uid}@privaterelay.appleid.com`, true, 'apple.com')}`)
    .send({ provider: 'APPLE' });
  expect(r.status).toBe(201);
}

async function gold(uid: string): Promise<number> {
  const r = await prisma.userItem.aggregate({ where: { userId: uid, item: { itemCode: 'GOLD' } }, _sum: { quantity: true } });
  return r._sum.quantity ?? 0;
}

/** CH sayacını belli bir güne kur (servis yazmaz; test kurulumu). */
async function seriKur(uid: string, gunMs: number, seri: number, claimed: number | null = null) {
  await prisma.userMissionProgress.upsert({
    where: { userId: uid },
    create: { userId: uid, currentStreak: seri, lastActiveDate: new Date(gunMs), skGoldClaimedDay: claimed },
    update: { currentStreak: seri, lastActiveDate: new Date(gunMs), skGoldClaimedDay: claimed },
  });
}

const MISAFIR = 'sk_ilerleme_guest_00000000001';
const A = 'sk_ilerleme_a_000000000000001';
const B = 'sk_ilerleme_b_000000000000001';
const C = 'sk_ilerleme_c_000000000000001';

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  await bayrak('GUEST_ENABLED', true);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_CUZDAN_BAYRAGI, true);
  await bayrak(SK_ONBOARDING_BAYRAGI, true);
  await misafirYarat(MISAFIR);
  await bagliYarat(A);
  await bagliYarat(B);
  await bagliYarat(C);
}, 180_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('/sk/streak', () => {
  it('S1 · kapalı doğar: SK_STREAK_ENABLED kapalı 404, açık 200', async () => {
    await bayrak(SK_SERI_BAYRAGI, false);
    expect((await request(app).get('/sk/streak').set('Authorization', anon(A))).status).toBe(404);
    expect((await request(app).post('/sk/streak/claim').set('Authorization', anon(A)).send({ claimDay: bugunAnahtari() })).status).toBe(404);
    await bayrak(SK_SERI_BAYRAGI, true);
    expect((await request(app).get('/sk/streak').set('Authorization', anon(A))).status).toBe(200);
    // Öteki iki yüzey kendi bayrağının arkasında (kapalı doğar).
    await bayrak(SK_DENEME_BAYRAGI, false);
    await bayrak(SK_REHBER_BAYRAGI, false);
    expect((await request(app).get('/sk/path').set('Authorization', anon(A))).status).toBe(404);
    expect((await request(app).post('/sk/trial/replay').set('Authorization', anon(A)).send({ tier: 'paragon' })).status).toBe(404);
  });

  it('S2 · taze hesap: seri 0, günün gold’u 10, taşlar boş', async () => {
    const r = await request(app).get('/sk/streak').set('Authorization', anon(A));
    expect(r.body).toEqual({
      currentStreak: 0,
      todayCounted: false,
      goldToday: 10,
      claimedToday: false,
      claimDay: bugunAnahtari(),
      milestones: [
        { day: 7, cosmeticId: 'caps-pilot-light', badgeId: 'badge-streak-7', reachedAt: null },
        { day: 30, cosmeticId: 'anim-steady-flame', badgeId: 'badge-streak-30', reachedAt: null },
        { day: 100, cosmeticId: 'frame-eternal-flame', badgeId: 'badge-streak-100', reachedAt: null },
      ],
      next: { day: 7, cosmeticId: 'caps-pilot-light', badgeId: 'badge-streak-7', daysLeft: 7 },
      serverNow: r.body.serverNow,
    });
  });

  it('S3 · oynamadan 409 NOT_PLAYED_TODAY; misafir 409 ACCOUNT_REQUIRED', async () => {
    const r = await request(app).post('/sk/streak/claim').set('Authorization', anon(A)).send({ claimDay: bugunAnahtari() });
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.body)).toContain('NOT_PLAYED_TODAY');
    await recordActivity(MISAFIR, 'EXECUTE');
    const m = await request(app).post('/sk/streak/claim').set('Authorization', anon(MISAFIR)).send({ claimDay: bugunAnahtari() });
    expect(m.status).toBe(409);
    expect(JSON.stringify(m.body)).toContain('ACCOUNT_REQUIRED');
    expect(await prisma.economyMutation.count({ where: { userId: MISAFIR, kind: 'SK_STREAK_REWARD' } })).toBe(0);
  });

  it('S4 · oynayınca claim 201 gold 10, günde bir; eşzamanlı iki claim tek ödeme', async () => {
    await recordActivity(A, 'EXECUTE');
    const once = await gold(A);
    const r = await request(app).post('/sk/streak/claim').set('Authorization', anon(A)).send({ claimDay: bugunAnahtari() });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ gold: 10, claimDay: bugunAnahtari(), currentStreak: 1, milestones: [] });
    expect(r.body.balances.gold).toBe(once + 10);
    expect(await gold(A)).toBe(once + 10);
    const gun = Math.floor(Date.now() / DAY);
    const kayit = await prisma.economyMutation.findMany({ where: { userId: A, kind: 'SK_STREAK_REWARD' } });
    expect(kayit).toHaveLength(1);
    expect(kayit[0]).toMatchObject({ idempotencyKey: `sk-streak:${A}:${gun}`, deltaGold: 10, source: 'GAMEPLAY' });

    const iki = await request(app).post('/sk/streak/claim').set('Authorization', anon(A)).send({ claimDay: bugunAnahtari() });
    expect(iki.status).toBe(409);
    expect(JSON.stringify(iki.body)).toContain('ALREADY_CLAIMED');
    expect((await request(app).get('/sk/streak').set('Authorization', anon(A))).body).toMatchObject({ currentStreak: 1, todayCounted: true, claimedToday: true, goldToday: 10 });

    await recordActivity(B, 'EXECUTE');
    const oncB = await gold(B);
    const ikili = await Promise.all([0, 1].map(() => request(app).post('/sk/streak/claim').set('Authorization', anon(B)).send({ claimDay: bugunAnahtari() })));
    expect(ikili.map((x) => x.status).sort()).toEqual([201, 409]);
    expect(await gold(B)).toBe(oncB + 10);
    expect(await prisma.economyMutation.count({ where: { userId: B, kind: 'SK_STREAK_REWARD' } })).toBe(1);
  });

  it('S5 · UTC sınırı: 23:59:59.999 gün D; 00:00’da D kapanır, D+1 oynayınca açılır', async () => {
    const D = Date.parse('2026-06-10T00:00:00Z');
    const gunD = D / DAY;
    await seriKur(C, D, 5);
    const once = await gold(C);
    const r1 = await seriTalep(C, '2026-06-10', new Date(D + DAY - 1));
    expect(r1).toMatchObject({ gold: 18, currentStreak: 5 });
    expect(await prisma.economyMutation.findUnique({ where: { idempotencyKey: `sk-streak:${C}:${gunD}` } })).not.toBeNull();

    await expect(seriTalep(C, '2026-06-10', new Date(D + DAY))).rejects.toMatchObject({ code: 'CLAIM_DAY_CLOSED' });
    await expect(seriTalep(C, '2026-06-11', new Date(D + DAY))).rejects.toMatchObject({ code: 'NOT_PLAYED_TODAY' });

    await seriKur(C, D + DAY, 6, gunD);
    const r2 = await seriTalep(C, '2026-06-11', new Date(D + DAY));
    expect(r2).toMatchObject({ gold: 20, currentStreak: 6 });
    expect(await gold(C)).toBe(once + 18 + 20);
  });

  it('S6 · taş 7: kozmetik + rozet anı, bir kez; 30’da yalnız 30', async () => {
    const D = Date.parse('2026-06-20T00:00:00Z');
    await seriKur(C, D, 7, null);
    const r = await seriTalep(C, '2026-06-20', new Date(D + 1_000));
    expect(r.milestones.map((m) => m.day)).toEqual([7]);
    const kozmetik = await prisma.userItem.findMany({ where: { userId: C, item: { itemCode: 'SK_COSMETIC' } } });
    expect(kozmetik.map((k) => [k.cosmeticVariant, k.quantity, k.acquisition])).toEqual([['caps-pilot-light', 1, 'EARNED_EVENT']]);
    const p = await prisma.userMissionProgress.findUnique({ where: { userId: C } });
    expect(p!.skMilestone7At).not.toBeNull();
    expect(p!.skMilestone30At).toBeNull();

    await seriKur(C, D + DAY, 8, D / DAY);
    expect((await seriTalep(C, '2026-06-21', new Date(D + DAY))).milestones).toEqual([]);

    await seriKur(C, D + 2 * DAY, 30, D / DAY + 1);
    const r30 = await seriTalep(C, '2026-06-22', new Date(D + 2 * DAY));
    expect(r30.milestones.map((m) => [m.day, m.cosmeticId, m.badgeId])).toEqual([[30, 'anim-steady-flame', 'badge-streak-30']]);
    expect(r30.gold).toBe(60); // tavan
    const tum = await prisma.userItem.findMany({ where: { userId: C, item: { itemCode: 'SK_COSMETIC' } }, orderBy: { level: 'asc' } });
    expect(tum.map((k) => k.cosmeticVariant)).toEqual(['caps-pilot-light', 'anim-steady-flame']);
    expect(new Set(tum.map((k) => k.level)).size).toBe(2);
  });

  it('S7 · kırık seri okunurken 0, satır yazılmaz', async () => {
    await seriKur(C, Date.now() - 3 * DAY, 9, null);
    const r = await request(app).get('/sk/streak').set('Authorization', anon(C));
    expect(r.body).toMatchObject({ currentStreak: 0, todayCounted: false, goldToday: 10 });
    expect((await prisma.userMissionProgress.findUnique({ where: { userId: C } }))!.currentStreak).toBe(9);
  });
});
