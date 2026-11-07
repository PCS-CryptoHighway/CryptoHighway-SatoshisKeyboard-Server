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
 *  S8 — Claim 409 TR: `Accept-Language: tr` gövdeye TR cümle (iOS `ilerleme.hata.*`
 *       ile bir; ödül duvarı = i18n `terminal.hata.hesapBagla`); `code` ve EN aynen.
 *  S4 — Oynadıktan sonra (CH `recordActivity` EXECUTE) claim 201 gold 10,
 *       geçitten (`sk-streak:<uid>:<gün>`, SK_STREAK_REWARD), ikinci 409
 *       ALREADY_CLAIMED; eşzamanlı iki claim → tek ödeme.
 *  S5 — UTC sınırı: 23:59:59.999'da gün D alınır; 00:00'da D'nin hakkı
 *       CLAIM_DAY_CLOSED, D+1 oynanmadan NOT_PLAYED_TODAY, oynanınca alınır.
 *  S6 — Taş 7'de kozmetik (SK_COSMETIC, varyant `caps-pilot-light`, seri no'lu)
 *       + rozet anı; ertesi gün ikinci taş yok; 30'da yalnız 30 iner.
 *  S7 — Kırık seri okunurken 0 (satır yazılmaz).
 *  T1 — Trial kapalı doğar: bayrak kapalıyken uyanış bitse de başlamaz.
 *  T2 — Bağlı hesap uyanışı bitirince başlar: deneme Paragon +30 kuşanılı
 *       (kit Standard'ı düşer), bitiş +30 dk, `sk-trial:<uid>` bir kez; ikinci
 *       complete ikinci trial/kit vermez; seri o gün sayılır.
 *  T3 — "Not now" ile bitiren sonra bağlanınca başlar; bağlı ama uyanışı
 *       bitmemiş hesapta başlamaz.
 *  T4 — Açılımlar sunucu saatiyle: 10. dk Ancient +150, 20. dk Legendary
 *       +250 (eşzamanlı iki okuma tek satır); 30. dk üçü EMBER, satırlar
 *       kalır, kendi Standard'ı yeniden kuşanılır.
 *  T5 — Replay: canlı deneme varken 409 TRIAL_BUSY; bitince 5 dk kuşanılı;
 *       aynı gün ikinci (başka kademe) 409 REPLAY_USED; ertesi gün yine;
 *       eşzamanlı iki replay tek klavye. Misafir 409 ACCOUNT_REQUIRED,
 *       başlamamış 409 TRIAL_NOT_STARTED, bilinmeyen kademe 400.
 *  Q1 — SK görevleri kapalı doğar: SK_STREAK_ENABLED kapalıyken listede yok.
 *  Q2 — Görünürlük (D8): forge/paket görevi kendi bayrağıyla, Ranked görevi
 *       hiç (sayacı yok); TR isteğe TR metin; `cadence ONCE` + `route`.
 *  Q3 — İlerleme GERÇEK satırlardan (kapanmış ActiveMission, UTC günlük net
 *       PnL): close-10 claim → 60 gold, `sk-quest:<uid>:<code>`
 *       SK_QUEST_REWARD; ikinci claim ödemez; eşzamanlı iki claim tek ödeme.
 *  Q4 — Tek liste: CH günün seti + SK satırları; SK satırı günlük rotasyona girmez.
 *  Q5 — Ret: bitmemiş 400 · misafir 409 ACCOUNT_REQUIRED · görünmeyen 404.
 *  P1 — Rehber: modül bayrağı yoksa adım yok (prototipin MODULE_BUILT'ı her
 *       şeyi true sayar; bu sunucuda olmayan modül görünmez); tutorials 5.
 *  P2 — En çok 3 adım, tek "sıradaki"; gerçek satır bitirince sonraki açılır
 *       (GUIDE n/N); TR metin.
 *  P3 — Trial bölümü sunucu saatiyle: kalan süre, açılan/sıradaki kademe,
 *       eldeki deneme klavyesi, replay hakkı.
 *
 *  ═══ GÜN DEFTERİ · İLK HAFTA · TAM LİSTE (dal `sk-streak-gunler`, 2026-10-08;
 *      `PLAN-STREAK-GUNLER-2026-10-08.md` K1–K5) ═══
 *  G1 — `/sk/streak` `days` 28 öğe, eskiden yeniye, sonuncusu `claimDay`;
 *       `daysSince` ölçülen gün (göç anı); kapsam öncesi gün `null`,
 *       kapsamda oynanmamış gün `false` — türetilmiş kutu yok.
 *  G2 — Defter TEK yazardan: `recordActivity` (EXECUTE ve REACTION) günü
 *       bir satırla yazar; aynı gün ikinci çağrı ikinci satır yazmaz.
 *  G3 — Sayaç penceresi `kept:true` (kazanılmış günler defter öncesinde de
 *       görünür); kırık seri pencere vermez.
 *  G4 — Train geçmiş gün: sayaç günü sayarsa defter yazılır; no-op kalan
 *       geçmiş gün defter de almaz (defter = sayılan günler).
 *  G5 — `/sk/path` `all` = görünür TÜM adımlar TRIAL_PATH sırasıyla, `done`
 *       gerçek, `current` pencerenin ilki; `steps` (≤3) ve `progress` aynen.
 *  G6 — `/sk/path` `week` 4 satır; sayacı olmayan sistem (Ranked) `done:null`;
 *       kapanmış pozisyon gün 1'i bitirir; TR başlık.
 *  G7 — Gün 4 (Leaderboard reward) yalnız ödemeli `SkCutoff` satırıyla.
 */
import fs from 'fs';
import path from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { recordActivity } from '../../src/features/mission/mission.progress.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_CUZDAN_BAYRAGI, SK_ONBOARDING_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { SK_DENEME_BAYRAGI, SK_REHBER_BAYRAGI, SK_SERI_BAYRAGI } from '../../src/features/sk-ilerleme/ilerleme.route';
import { seriTalep } from '../../src/features/sk-ilerleme/seri.service';
import { denemeReplay, trialIsle } from '../../src/features/sk-ilerleme/deneme.service';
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
const D_ = 'sk_ilerleme_d_000000000000001';
const E = 'sk_ilerleme_e_000000000000001';
const F = 'sk_ilerleme_f_000000000000001';
const G = 'sk_ilerleme_g_000000000000001';
const H = 'sk_ilerleme_h_000000000000001';
const I = 'sk_ilerleme_i_000000000000001';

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
  await bagliYarat(D_);
  await misafirYarat(E);
  await bagliYarat(F);
  await bagliYarat(G);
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
      // Gün defteri (G1–G4): 28 kutu, biçimi orada ölçülür.
      days: r.body.days,
      daysSince: r.body.daysSince,
    });
    expect(r.body.days).toHaveLength(28);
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

  it('S8 · claim 409 TR: Accept-Language tr gövdeye TR cümle; kod ve EN aynen', async () => {
    const N_ = 'sk_ilerleme_n_000000000000001';
    await bagliYarat(N_);
    const talep = (uid: string, gun: string, tr: boolean) => {
      const q = request(app).post('/sk/streak/claim').set('Authorization', anon(uid));
      return (tr ? q.set('Accept-Language', 'tr-TR') : q).send({ claimDay: gun });
    };
    const iki = async (uid: string, gun: string) => {
      const tr = await talep(uid, gun, true);
      const en = await talep(uid, gun, false);
      return [tr.status, tr.body.code, tr.body.message, en.status, en.body.code, en.body.message];
    };
    const dun = new Date(Date.now() - DAY).toISOString().slice(0, 10);
    // iOS `SKIlerleme.strings` `ilerleme.hata.*` TR ile aynı cümle (aynı rol, tek metin).
    expect(await iki(N_, dun)).toEqual([409, 'CLAIM_DAY_CLOSED', 'O gün bitti. Yarının hakkı sıfırlanınca açılır.', 409, 'CLAIM_DAY_CLOSED', 'That day is over']);
    expect(await iki(N_, bugunAnahtari())).toEqual([409, 'NOT_PLAYED_TODAY', 'Önce bugün bir kez oyna.', 409, 'NOT_PLAYED_TODAY', 'Play once today first']);
    await recordActivity(N_, 'EXECUTE');
    expect((await talep(N_, bugunAnahtari(), true)).status).toBe(201);
    expect(await iki(N_, bugunAnahtari())).toEqual([409, 'ALREADY_CLAIMED', 'Bugün zaten alındı.', 409, 'ALREADY_CLAIMED', 'Already claimed today']);
    // Ödül duvarı (KARAR 36/53): tek metin Server i18n `terminal.hata.hesapBagla`.
    const katalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/sk/i18n/tr/terminal.json'), 'utf8'));
    expect(await iki(MISAFIR, bugunAnahtari())).toEqual([409, 'ACCOUNT_REQUIRED', katalog['hata.hesapBagla'], 409, 'ACCOUNT_REQUIRED', 'Connect your account with Apple or Google first']);
    expect(katalog['hata.hesapBagla']).toBe('Oynamaya devam edebilirsin. Toplamak için hesabını Apple ya da Google ile bağla.');
  });
});

const MIN = 60_000;

async function uyanisiBitir(uid: string) {
  expect((await request(app).post('/sk/onboarding/beat').set('Authorization', anon(uid)).send({ beat: 'intro' })).status).toBeLessThan(300);
  const r = await request(app).post('/sk/onboarding/complete').set('Authorization', anon(uid));
  expect(r.status).toBeLessThan(300);
}

async function klavyeler(uid: string) {
  return prisma.skKeyboard.findMany({ where: { userId: uid, kind: 'KEYBOARD' }, orderBy: { serial: 'asc' } });
}

const ozet = (k: { tier: string; plus: number; equipped: boolean; status: string; trialEndsAt: Date | null }) =>
  [k.tier, k.plus, k.equipped, k.status, k.trialEndsAt ? 'trial' : 'own'];

describe('trial', () => {
  it('T1 · kapalı doğar: bayrak kapalıyken uyanış bitse de başlamaz', async () => {
    await bayrak(SK_DENEME_BAYRAGI, false);
    await uyanisiBitir(G);
    const w = await prisma.skWallet.findUnique({ where: { userId: G } });
    expect(w!.trialStartedAt).toBeNull();
    expect((await klavyeler(G)).map(ozet)).toEqual([['STANDARD', 0, true, 'ACTIVE', 'own']]);
    await bayrak(SK_DENEME_BAYRAGI, true);
  });

  it('T2 · bağlı hesap uyanışı bitirince: deneme Paragon +30 kuşanılı, bir kez, seri sayılır', async () => {
    const once = Date.now();
    await uyanisiBitir(D_);
    const w = await prisma.skWallet.findUnique({ where: { userId: D_ } });
    expect(w!.trialStartedAt).not.toBeNull();
    const start = w!.trialStartedAt!.getTime();
    expect(start).toBeGreaterThanOrEqual(once - 1_000);
    const k = await klavyeler(D_);
    expect(k.map(ozet)).toEqual([
      ['STANDARD', 0, false, 'ACTIVE', 'own'],
      ['PARAGON', 30, true, 'ACTIVE', 'trial'],
    ]);
    expect(k[1]!.trialEndsAt!.getTime()).toBe(start + 30 * MIN);
    const ui = await prisma.userItem.findUnique({ where: { id: k[1]!.userItemId } });
    expect(ui).toMatchObject({ sourceLabel: 'Trial keyboard', origin: 'EARNED' });
    expect(await prisma.economyMutation.count({ where: { userId: D_, kind: 'SK_TRIAL', idempotencyKey: `sk-trial:${D_}` } })).toBe(1);

    const r2 = await request(app).post('/sk/onboarding/complete').set('Authorization', anon(D_));
    expect(r2.status).toBe(200);
    expect(await prisma.skKeyboard.count({ where: { userId: D_ } })).toBe(3); // Standard + Master + Paragon
    expect(await prisma.economyMutation.count({ where: { userId: D_, kind: { in: ['SK_TRIAL', 'SK_STARTER_KIT'] } } })).toBe(2);

    // §2.4: trial başlangıcı seriyi sürdürür (ateşle-unut → kısa bekleme).
    let p = null;
    for (let i = 0; i < 20 && !(p?.lastActiveDate); i++) {
      p = await prisma.userMissionProgress.findUnique({ where: { userId: D_ } });
      if (!p?.lastActiveDate) await new Promise((r) => setTimeout(r, 50));
    }
    expect(p!.currentStreak).toBe(1);
  });

  it('T3 · "Not now" ile bitiren bağlanınca başlar; bağlı ama uyanışı bitmemiş başlamaz', async () => {
    await uyanisiBitir(E);
    expect((await prisma.skWallet.findUnique({ where: { userId: E } }))?.trialStartedAt ?? null).toBeNull();
    const r = await request(app)
      .post('/sk/wallet/link')
      .set('Authorization', `Bearer ${createMockIdToken(E, `${E}@privaterelay.appleid.com`, true, 'apple.com')}`)
      .send({ provider: 'APPLE' });
    expect(r.status).toBe(201);
    expect((await prisma.skWallet.findUnique({ where: { userId: E } }))!.trialStartedAt).not.toBeNull();
    expect((await klavyeler(E)).map(ozet)).toEqual([
      ['STANDARD', 0, false, 'ACTIVE', 'own'],
      ['PARAGON', 30, true, 'ACTIVE', 'trial'],
    ]);
    expect(await prisma.economyMutation.count({ where: { userId: E, kind: 'SK_STARTER_KIT' } })).toBe(1);

    // Bayrak AÇIKKEN bağlanan ama uyanışı bitirmemiş hesap: trial yok.
    await bagliYarat(H);
    expect((await prisma.skWallet.findUnique({ where: { userId: H } }))!.trialStartedAt).toBeNull();
    expect(await prisma.skKeyboard.count({ where: { userId: H, trialEndsAt: { not: null } } })).toBe(0);
    expect(await prisma.economyMutation.count({ where: { userId: H, kind: 'SK_TRIAL' } })).toBe(0);
  });

  it('T4 · açılımlar sunucu saatiyle; 30. dk EMBER, satırlar kalır, Standard geri kuşanılır', async () => {
    const start = (await prisma.skWallet.findUnique({ where: { userId: D_ } }))!.trialStartedAt!.getTime();
    await trialIsle(D_, new Date(start + 9 * MIN));
    expect((await klavyeler(D_)).length).toBe(2);

    await Promise.all([trialIsle(D_, new Date(start + 10 * MIN)), trialIsle(D_, new Date(start + 10 * MIN))]);
    expect((await klavyeler(D_)).map(ozet)).toEqual([
      ['STANDARD', 0, false, 'ACTIVE', 'own'],
      ['PARAGON', 30, true, 'ACTIVE', 'trial'],
      ['ANCIENT', 150, false, 'ACTIVE', 'trial'],
    ]);
    await trialIsle(D_, new Date(start + 20 * MIN));
    const k20 = await klavyeler(D_);
    expect(k20.map((k) => [k.tier, k.plus])).toEqual([['STANDARD', 0], ['PARAGON', 30], ['ANCIENT', 150], ['LEGENDARY', 250]]);
    expect(k20.slice(1).every((k) => k.trialEndsAt!.getTime() === start + 30 * MIN)).toBe(true);

    await trialIsle(D_, new Date(start + 30 * MIN));
    expect((await klavyeler(D_)).map(ozet)).toEqual([
      ['STANDARD', 0, true, 'ACTIVE', 'own'],
      ['PARAGON', 30, false, 'EMBER', 'trial'],
      ['ANCIENT', 150, false, 'EMBER', 'trial'],
      ['LEGENDARY', 250, false, 'EMBER', 'trial'],
    ]);
    expect(await prisma.userItem.count({ where: { userId: D_, item: { itemCode: 'SK_KEYBOARD' } } })).toBe(4);
  });

  it('T5 · replay: busy · 5 dk kuşanılı · günde bir · ertesi gün yine · eşzamanlı tek', async () => {
    // E'nin ilk 30 dakikası sürüyor → TRIAL_BUSY (HTTP, sunucu saati).
    const busy = await request(app).post('/sk/trial/replay').set('Authorization', anon(E)).send({ tier: 'ancient' });
    expect(busy.status).toBe(409);
    expect(JSON.stringify(busy.body)).toContain('TRIAL_BUSY');
    expect((await prisma.skWallet.findUnique({ where: { userId: E } }))!.trialReplayDay).toBeNull();

    const hata = async (uid: string, body: unknown) => {
      const r = await request(app).post('/sk/trial/replay').set('Authorization', anon(uid)).send(body as object);
      return [r.status, (JSON.stringify(r.body).match(/[A-Z]+_[A-Z_]+/) ?? [''])[0]];
    };
    expect(await hata(MISAFIR, { tier: 'ancient' })).toEqual([409, 'ACCOUNT_REQUIRED']);
    expect(await hata(F, { tier: 'ancient' })).toEqual([409, 'TRIAL_NOT_STARTED']);
    expect((await hata(D_, { tier: 'standard' }))[0]).toBe(400);

    // D'nin ilk 30 dakikası (T4'te) bitti: saat enjekte edilerek.
    const start = (await prisma.skWallet.findUnique({ where: { userId: D_ } }))!.trialStartedAt!.getTime();
    // X30 (gün sınırı): `start` gerçek saatten (T4) gelir; t1 ile t1 + 5 dk farklı UTC günlerine düşerse «günde bir» kuralı ikinci
    // replay'e izin verir ve test saate bağlı kırmızı olurdu (11-07 23:2x UTC ölçüldü). t1 ≥ start + 30 dk korunarak, gerekirse
    // ertesi UTC gününün başına kaydırılır → üç an (t1, t1 + 1 dk, t1 + 5 dk) her saatte aynı gün.
    const aday = start + 31 * MIN;
    const t1 = Math.floor(aday / DAY) === Math.floor((aday + 5 * MIN) / DAY) ? aday : (Math.floor(aday / DAY) + 1) * DAY + MIN;
    expect(Math.floor(t1 / DAY)).toBe(Math.floor((t1 + 5 * MIN) / DAY));
    const r = await denemeReplay(D_, 'ancient', new Date(t1));
    expect(r.keyboard).toMatchObject({ tier: 'ancient', plus: 150, equipped: true, status: 'ACTIVE', trialEndsAt: new Date(t1 + 5 * MIN).toISOString() });
    expect(r.replayDay).toBe(new Date(t1).toISOString().slice(0, 10));
    await expect(denemeReplay(D_, 'legendary', new Date(t1 + MIN))).rejects.toMatchObject({ code: 'TRIAL_BUSY' });
    await expect(denemeReplay(D_, 'legendary', new Date(t1 + 5 * MIN))).rejects.toMatchObject({ code: 'REPLAY_USED' });
    const sonra = await klavyeler(D_);
    expect(sonra.filter((k) => k.status === 'ACTIVE').map((k) => [k.tier, k.equipped])).toEqual([['STANDARD', true]]);

    const yarin = (Math.floor(t1 / DAY) + 1) * DAY + 3 * MIN;
    const ikili = await Promise.allSettled([denemeReplay(D_, 'legendary', new Date(yarin)), denemeReplay(D_, 'paragon', new Date(yarin))]);
    expect(ikili.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(ikili.filter((x) => x.status === 'rejected').map((x) => (x as PromiseRejectedResult).reason.code)).toEqual([expect.stringMatching(/REPLAY_USED|TRIAL_BUSY/)]);
    expect(await prisma.skKeyboard.count({ where: { userId: D_, status: 'ACTIVE', trialEndsAt: { gt: new Date(yarin) } } })).toBe(1);
    expect(await prisma.economyMutation.count({ where: { userId: D_, kind: 'SK_TRIAL' } })).toBe(3); // başlangıç + 2 replay
  });
});

async function kapanmisPozisyon(uid: string, closedAt: string, pnl: number) {
  await prisma.activeMission.create({
    data: {
      userId: uid, symbol: 'BTCUSDT', side: 'ATTACK', deploymentIndex: 1, energyP1x: 1_000, baseEnergy: 1_000,
      status: 'CLOSED', closedAt: new Date(closedAt), craftedP1x: pnl, closeReason: 'MANUAL',
    },
  });
}

const kodlar = (r: request.Response) => (r.body.data.quests ?? []).map((q: { code: string }) => q.code);
const skSatiri = (r: request.Response, code: string) => r.body.data.quests.find((q: { code: string }) => q.code === code);

describe('SK görevleri (/quests/home tek liste)', () => {
  it('Q1 · kapalı doğar: SK_STREAK_ENABLED kapalıyken SK satırı yok', async () => {
    await bayrak('QUESTS_ENABLED', false);
    await bayrak(SK_SERI_BAYRAGI, false);
    const r = await request(app).get('/quests/home').set('Authorization', anon(A));
    expect(r.body.data.available).toBe(false);
    expect(kodlar(r)).toEqual([]);
    expect(await prisma.questDefinition.count({ where: { code: { startsWith: 'sk.' }, cadence: 'ONCE' } })).toBe(6);
    await bayrak(SK_SERI_BAYRAGI, true);
  });

  it('Q2 · görünürlük bayrakla; Ranked görevi yok; TR metin; ONCE + route', async () => {
    await bayrak('SK_FORGE_ENABLED', false);
    await bayrak('SK_PACKS_ENABLED', false);
    const r = await request(app).get('/quests/home').set('Authorization', anon(A));
    expect(r.body.data.available).toBe(true);
    expect(kodlar(r)).toEqual(['sk.close-10', 'sk.three-green-days', 'sk.streak-3']);
    expect(skSatiri(r, 'sk.close-10')).toMatchObject({ cadence: 'ONCE', route: '/terminal', target: 10, rewardGold: 60, metric: 'SK_CLOSED_TRADES' });

    await bayrak('SK_FORGE_ENABLED', true);
    await bayrak('SK_PACKS_ENABLED', true);
    const tr = await request(app).get('/quests/home').set('Authorization', anon(A)).set('Accept-Language', 'tr-TR');
    expect(kodlar(tr)).toEqual(['sk.close-10', 'sk.three-green-days', 'sk.first-forge', 'sk.first-pack', 'sk.streak-3']);
    expect(skSatiri(tr, 'sk.first-forge')).toMatchObject({ title: "İlk Quantum Reforge'un", route: '/forge', progress: 0, completed: false });
    const en = await request(app).get('/quests/home').set('Authorization', anon(A));
    expect(skSatiri(en, 'sk.first-forge').title).toBe('Your first Quantum Reforge');
    const metinler = (en.body.data.quests as Array<{ title: string; line: string }>).map((q) => `${q.title} ${q.line}`).join(' | ');
    expect(metinler).not.toMatch(/(?<!Re)forge|KEYS|Craft/i);
    expect(kodlar(en)).not.toContain('sk.craft-taste');
  });

  it('Q3 · ilerleme gerçek satırlardan; close-10 claim 60 gold bir kez', async () => {
    // Üç ardışık UTC günü kârlı (biri aynı gün eksi ama toplam artı), önceki gün zararlı.
    await kapanmisPozisyon(A, '2026-05-01T10:00:00Z', -50);
    for (const [gun, pnl] of [['02', 20], ['02', -5], ['03', 7], ['03', 1], ['04', 3]] as const) {
      await kapanmisPozisyon(A, `2026-05-${gun}T12:00:00Z`, pnl);
    }
    const r0 = await request(app).get('/quests/home').set('Authorization', anon(A));
    expect(skSatiri(r0, 'sk.close-10')).toMatchObject({ progress: 6, completed: false });
    expect(skSatiri(r0, 'sk.three-green-days')).toMatchObject({ progress: 3, completed: true });
    const erken = await request(app).post('/quests/claim').set('Authorization', anon(A)).send({ code: 'sk.close-10' });
    expect(erken.status).toBe(400);

    for (let i = 0; i < 4; i++) await kapanmisPozisyon(A, '2026-05-06T09:00:00Z', -1);
    const once = await gold(A);
    const ikili = await Promise.all([0, 1].map(() => request(app).post('/quests/claim').set('Authorization', anon(A)).send({ code: 'sk.close-10' })));
    expect(ikili.map((x) => x.status)).toEqual([200, 200]);
    expect(ikili.map((x) => x.body.data.claimed).sort()).toEqual([false, true]);
    expect(await gold(A)).toBe(once + 60);
    const k = await prisma.economyMutation.findMany({ where: { userId: A, kind: 'SK_QUEST_REWARD' } });
    expect(k.map((m) => [m.idempotencyKey, m.deltaGold, m.source])).toEqual([[`sk-quest:${A}:sk.close-10`, 60, 'GAMEPLAY']]);
    const r1 = await request(app).get('/quests/home').set('Authorization', anon(A));
    expect(skSatiri(r1, 'sk.close-10')).toMatchObject({ progress: 10, completed: true, claimed: true });
    const tekrar = await request(app).post('/quests/claim').set('Authorization', anon(A)).send({ code: 'sk.close-10' });
    expect(tekrar.body.data).toMatchObject({ claimed: false, alreadyClaimed: true });
    expect(await gold(A)).toBe(once + 60);
  });

  it('Q4 · tek liste: CH günlük set + SK; SK satırı günlük rotasyona girmez', async () => {
    await prisma.questDefinition.create({
      data: { code: 'daily_test_1', title: 'T', line: 'l', metric: 'TRADE_COMPLETE', target: 1, rewardGold: 1, cadence: 'DAILY', active: true },
    });
    await bayrak('QUESTS_ENABLED', true);
    const r = await request(app).get('/quests/home').set('Authorization', anon(A));
    const q = r.body.data.quests as Array<{ code: string; cadence: string }>;
    expect(q.map((x) => [x.code, x.cadence])).toEqual([
      ['daily_test_1', 'DAILY'],
      ['sk.close-10', 'ONCE'], ['sk.three-green-days', 'ONCE'], ['sk.first-forge', 'ONCE'], ['sk.first-pack', 'ONCE'], ['sk.streak-3', 'ONCE'],
    ]);
    const bugun = await prisma.userQuestAssignment.findMany({ where: { userId: A, dayKeyUtc: { not: new Date(0) } }, include: { quest: true } });
    expect(bugun.map((a) => a.quest.code)).toEqual(['daily_test_1']);
    await bayrak('QUESTS_ENABLED', false);
  });

  it('Q5 · ret: bitmemiş 400 · misafir 409 · görünmeyen 404', async () => {
    const claim = (uid: string, code: string) => request(app).post('/quests/claim').set('Authorization', anon(uid)).send({ code });
    expect((await claim(A, 'sk.streak-3')).status).toBe(400);
    const m = await claim(MISAFIR, 'sk.streak-3');
    expect(m.status).toBe(409);
    expect(JSON.stringify(m.body)).toContain('ACCOUNT_REQUIRED');
    expect((await claim(A, 'sk.craft-taste')).status).toBe(404);
    await bayrak('SK_FORGE_ENABLED', false);
    expect((await claim(A, 'sk.first-forge')).status).toBe(404);
    await bayrak(SK_SERI_BAYRAGI, false);
    expect((await claim(A, 'sk.three-green-days')).status).toBe(404);
    await bayrak(SK_SERI_BAYRAGI, true);
    expect(await prisma.economyMutation.count({ where: { kind: 'SK_QUEST_REWARD' } })).toBe(1);
  });
});

describe('/sk/path (tek rehber)', () => {
  const yol = (uid: string, tr = false) => {
    const q = request(app).get('/sk/path').set('Authorization', anon(uid));
    return tr ? q.set('Accept-Language', 'tr') : q;
  };

  it('P1 · modül bayrağı yoksa adım yok; tutorials 5', async () => {
    await bayrak(SK_REHBER_BAYRAGI, true);
    for (const b of ['SK_ARCADE_ENABLED', 'SK_FORGE_ENABLED', 'SK_PACKS_ENABLED', 'SK_TERMINAL_ENABLED']) await bayrak(b, false);
    await bagliYarat(I);
    const r = await yol(I);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ steps: [], progress: { done: 0, total: 0 }, trial: null });
    expect(r.body.tutorials).toEqual([{ id: 'lfa' }, { id: 'streak' }, { id: 'forge' }, { id: 'tier' }, { id: 'subscription' }]);
  });

  it('P2 · en çok 3 adım, tek sıradaki; gerçek satır bitirince sonraki açılır; TR', async () => {
    for (const b of ['SK_ARCADE_ENABLED', 'SK_FORGE_ENABLED', 'SK_PACKS_ENABLED', 'SK_TERMINAL_ENABLED']) await bayrak(b, true);
    const r = await yol(I);
    expect(r.body.steps.map((x: { id: string; current: boolean }) => [x.id, x.current])).toEqual([['arcade', true], ['forge', false], ['pack', false]]);
    expect(r.body.progress).toEqual({ done: 0, total: 7 }); // arcade · forge · pack · terminal · ancient · legendary · end
    expect(r.body.steps[1]).toMatchObject({ title: 'Your first Quantum Reforge', route: '/forge', done: false, replay: null });

    const t0 = new Date(Date.now() - 5 * MIN);
    await prisma.skArcadeRound.create({ data: { id: 'sk-ilerleme-tur-1', market: 'BTC', roundMs: 60_000, openAt: t0, lockAt: t0, closeAt: t0, status: 'SETTLED', settledAt: t0 } });
    await prisma.skArcadeEntry.create({ data: { roundId: 'sk-ilerleme-tur-1', userId: I, side: 'up', stake: 10, entryGold: 1, settledAt: t0 } });
    const tr = await yol(I, true);
    expect(tr.body.steps.map((x: { id: string; current: boolean }) => [x.id, x.current])).toEqual([['forge', true], ['pack', false], ['terminal', false]]);
    expect(tr.body.progress).toEqual({ done: 1, total: 7 });
    expect(tr.body.steps.map((x: { title: string }) => x.title)).toEqual(["İlk Quantum Reforge'un", 'Bir paket aç', 'Deneme Paragon ile işlem yap']);
    expect(tr.body.steps[2].replay).toBe('paragon');
  });

  it('P3 · trial bölümü sunucu saatiyle', async () => {
    await bayrak(SK_DENEME_BAYRAGI, true);
    const r = await yol(E);
    const t = r.body.trial;
    expect(Date.parse(t.endsAt) - Date.parse(t.startedAt)).toBe(30 * MIN);
    expect(t.remainingMs).toBeGreaterThan(20 * MIN);
    expect(t.remainingMs).toBeLessThanOrEqual(30 * MIN);
    expect(t).toMatchObject({
      ended: false,
      unlocked: [{ tier: 'paragon', plus: 30, atMs: 0 }],
      next: { tier: 'ancient', plus: 150, atMs: 10 * MIN },
      replay: { allowedToday: false, tier: null, tiers: ['paragon', 'ancient', 'legendary'] },
    });
    expect(t.keyboards.map((k: { tier: string; plus: number; equipped: boolean }) => [k.tier, k.plus, k.equipped])).toEqual([['paragon', 30, true]]);
    expect((await yol(I)).body.trial).toBeNull(); // uyanışı bitmemiş: başlamadı
  });
});

// ── Gün defteri · ilk hafta · tam liste (sk-streak-gunler) ──────────────────
const J = 'sk_ilerleme_j_000000000000001';
const K = 'sk_ilerleme_k_000000000000001';
const L = 'sk_ilerleme_l_000000000000001';
const M_ = 'sk_ilerleme_m_000000000000001';
const utcGunNo = (ms: number) => Math.floor(ms / DAY);
const gunAnahtari = (ms: number) => new Date(utcGunNo(ms) * DAY).toISOString().slice(0, 10);
type Gun = { day: string; kept: boolean | null };

describe('gün defteri (/sk/streak days)', () => {
  const seri = (uid: string) => request(app).get('/sk/streak').set('Authorization', anon(uid));

  beforeAll(async () => {
    await bayrak(SK_SERI_BAYRAGI, true);
    await misafirYarat(J);
    await misafirYarat(K);
    await misafirYarat(L);
    await misafirYarat(M_);
  });

  it('G1 · 28 öğe eskiden yeniye, sonuncusu claimDay; daysSince ölçülen gün; kapsam öncesi null, kapsamda oynanmamış false', async () => {
    const r = await seri(J);
    expect(r.status).toBe(200);
    const days: Gun[] = r.body.days;
    expect(days).toHaveLength(28);
    expect(days.map((d) => d.day)).toEqual([...Array(28)].map((_, i) => gunAnahtari(Date.now() - (27 - i) * DAY)));
    expect(days[27]!.day).toBe(r.body.claimDay);
    // Defter göç anından beri var: kos.sh `migrate reset` bu koşuda uygulandı → kapsam bugün (ya da daha önce).
    expect(r.body.daysSince).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(r.body.daysSince <= r.body.claimDay).toBe(true);
    for (const d of days) {
      if (d.day < r.body.daysSince) expect(d.kept).toBeNull(); // ölçülemedi — türetilmiş kutu yok
      else expect(d.kept).toBe(false); // J hiç oynamadı
    }
    expect(days[27]!.kept).toBe(false);
  });

  it('G2 · recordActivity günü bir satırla yazar (EXECUTE ve REACTION); aynı gün ikinci satır yok', async () => {
    await recordActivity(J, 'EXECUTE');
    await recordActivity(J, 'EXECUTE');
    const bugun = utcGunNo(Date.now());
    const satirlar = await prisma.userStreakDay.findMany({ where: { userId: J } });
    expect(satirlar.map((s) => [s.day, s.source])).toEqual([[bugun, 'EXECUTE']]);
    const r = await seri(J);
    expect((r.body.days as Gun[])[27]).toEqual({ day: r.body.claimDay, kept: true });
    expect((r.body.days as Gun[]).slice(0, 27).every((d) => d.kept !== true)).toBe(true);

    await recordActivity(K, 'REACTION');
    expect((await prisma.userStreakDay.findMany({ where: { userId: K } })).map((s) => [s.day, s.source])).toEqual([[bugun, 'REACTION']]);
    expect(((await seri(K)).body.days as Gun[])[27]!.kept).toBe(true);
  });

  it('G3 · sayaç penceresi kept:true (defter öncesi de); pencere dışı kapsam öncesi null; kırık seri pencere vermez', async () => {
    // L: dün biten 3 günlük canlı seri, defter satırı yok (defter öncesi kazanım).
    await seriKur(L, Date.now() - DAY, 3);
    expect(await prisma.userStreakDay.count({ where: { userId: L } })).toBe(0);
    const r = await seri(L);
    const days: Gun[] = r.body.days;
    expect(r.body).toMatchObject({ currentStreak: 3, todayCounted: false });
    expect(days.slice(24, 27).map((d) => d.kept)).toEqual([true, true, true]); // -3 · -2 · -1
    expect(days[27]!.kept).toBe(false); // bugün kapsamda, oynanmadı
    expect(days[23]!.kept).toBe(r.body.daysSince <= days[23]!.day ? false : null); // -4: pencere dışı
    expect(days[0]!.kept).toBe(r.body.daysSince <= days[0]!.day ? false : null);

    // Kırık seri (3 gün önce bitti, 9 gün): okunan sayaç 0, pencere yok.
    await seriKur(L, Date.now() - 3 * DAY, 9);
    const k = await seri(L);
    expect(k.body.currentStreak).toBe(0);
    expect((k.body.days as Gun[]).every((d) => d.kept !== true)).toBe(true);
  });

  it('G4 · Train geçmiş gün: sayılan gün deftere girer; no-op kalan geçmiş gün girmez', async () => {
    const simdi = Date.now();
    await recordActivity(M_, 'EXECUTE', 0, new Date(simdi - 2 * DAY)); // sayılır (ilk kayıt)
    await recordActivity(M_, 'EXECUTE'); // bugün sayılır (seri kırılıp 1'e döner)
    await recordActivity(M_, 'EXECUTE', 0, new Date(simdi - DAY)); // no-op: bugün zaten sayıldı
    const gunler = (await prisma.userStreakDay.findMany({ where: { userId: M_ }, orderBy: { day: 'asc' } })).map((s) => s.day);
    expect(gunler).toEqual([utcGunNo(simdi - 2 * DAY), utcGunNo(simdi)]);
    const days: Gun[] = (await seri(M_)).body.days;
    expect(days[25]!.kept).toBe(true);
    expect(days[26]!.kept).not.toBe(true);
    expect(days[27]!.kept).toBe(true);
  });
});

describe('/sk/path all + week', () => {
  const yol = (uid: string, tr = false) => {
    const q = request(app).get('/sk/path').set('Authorization', anon(uid));
    return tr ? q.set('Accept-Language', 'tr') : q;
  };
  type Adim = { id: string; done: boolean; current: boolean; title: string };
  type Hafta = { day: number; id: string; title: string; done: boolean | null };

  beforeAll(async () => {
    await bayrak(SK_REHBER_BAYRAGI, true);
    await bayrak(SK_SERI_BAYRAGI, true);
    for (const b of ['SK_ARCADE_ENABLED', 'SK_FORGE_ENABLED', 'SK_PACKS_ENABLED', 'SK_TERMINAL_ENABLED']) await bayrak(b, true);
  });

  it('G5 · all = görünür tüm adımlar sırayla, done gerçek, current pencerenin ilki; steps ≤3 ve progress aynen', async () => {
    const r = await yol(I); // P2: arcade bitti
    const all: Adim[] = r.body.all;
    expect(all.map((a) => a.id)).toEqual(['arcade', 'forge', 'pack', 'terminal', 'ancient', 'legendary', 'end']);
    expect(all).toHaveLength(r.body.progress.total);
    expect(all.filter((a) => a.done)).toHaveLength(r.body.progress.done);
    expect(all.map((a) => [a.done, a.current])).toEqual([[true, false], [false, true], [false, false], [false, false], [false, false], [false, false], [false, false]]);
    expect(r.body.steps.map((s: Adim) => s.id)).toEqual(['forge', 'pack', 'terminal']);
    expect(r.body.progress).toEqual({ done: 1, total: 7 });
    const tr = await yol(I, true);
    expect((tr.body.all as Adim[])[0]!.title).toBe('Arcade sonucu');
    expect((tr.body.all as Adim[])[1]).toMatchObject({ title: "İlk Quantum Reforge'un", current: true });
  });

  it('G6 · week 4 satır; Ranked sayacı yok → null; kapanmış pozisyon gün 1; TR başlık', async () => {
    const r = await yol(I);
    const week: Hafta[] = r.body.week;
    expect(week.map((w) => [w.day, w.id, w.title, w.done])).toEqual([
      [1, 'week-1', 'First position', false],
      [2, 'week-2', 'Quantum Reforge', false],
      [3, 'week-3', 'Ranked', null],
      [4, 'week-4', 'Leaderboard reward', false],
    ]);
    await prisma.activeMission.create({
      data: { userId: I, symbol: 'BTC', side: 'REINFORCE', deploymentIndex: '100000', energyP1x: '500000000', baseEnergy: '5000000', status: 'CLOSED', closedAt: new Date() },
    });
    const tr = await yol(I, true);
    expect((tr.body.week as Hafta[]).map((w) => [w.title, w.done])).toEqual([
      ['İlk pozisyon', true],
      ['Quantum Reforge', false],
      ['Ranked', null],
      ['Liderlik tablosu ödülü', false],
    ]);
    await prisma.activeMission.deleteMany({ where: { userId: I, status: 'CLOSED' } });
  });

  it('G7 · gün 4 yalnız ödemeli SkCutoff satırıyla', async () => {
    const W = Date.parse('2026-09-30T00:00:00Z');
    await prisma.skCutoff.create({
      data: { userId: I, windowStart: new Date(W), cutoffAt: new Date(W + DAY), lines: [], totalKey: 0n, h2oCenti: 0, goldPaid: 0, goldQty: '0', summary: 'No rank in a paid top 100 this time.', digest: `d-${I}-0` },
    });
    expect(((await yol(I)).body.week as Hafta[])[3]!.done).toBe(false);
    await prisma.skCutoff.create({
      data: { userId: I, windowStart: new Date(W + DAY), cutoffAt: new Date(W + 2 * DAY), lines: [], totalKey: 0n, h2oCenti: 0, goldPaid: 10, goldQty: '10', summary: '+10 gold', digest: `d-${I}-1`, paidAt: new Date() },
    });
    expect(((await yol(I)).body.week as Hafta[])[3]!.done).toBe(true);
    await prisma.skCutoff.deleteMany({ where: { userId: I } });
  });
});
