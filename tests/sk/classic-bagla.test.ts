/**
 * KARAR 53 — CLASSIC ÖDÜL KAPILARI APPLE/GOOGLE BAĞLAMASINA BAKAR (2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * DERSLER KARAR 53 · `KARAR-NOTU-CLASSIC-BAGLAMA-2026-10-02.md` §3–§4.
 * KARAR 36 Classic'i kapsar: ekonomi tek (Classic P1X = SK sanal $, Gold
 * aynı Gold). Para basan altı Classic kapısı tek yükleme bakar
 * (`sk-ilerleme/hesap.ts` › `classicOdulUygun`):
 *
 *   C1 günlük meydan okuma · C2 seri bonusu (FIRLATMAZ: seri ilerler, ödeme
 *   kesilir) · C3 görev (CH) · C4 günlük dönüş · C5 sezon FREE şerit (claim +
 *   claimAll; PREMIUM ödenmiş değerdir, kalıcı hesap yeter) · C6 defter.
 *
 *   K0 bayrak eşitliği + saf yüklem
 *   K1–K6 her kapı üç hesapla: Apple (geçer) · e-posta (403) · misafir (403)
 *   K7 seri: e-posta serisi ilerler, P1X ödenmez; Apple'a ödenir
 *   K8 okuma yüzeyleri aynı yüklemden (emekten önce söylenir)
 *   K9 kabul (h): N e-posta hesabı → 0 P1X, 0 Gold; ilerleme akar; biri Apple
 *      bağlar → bekleyen görev + sezon BİR kez, paket + kit BİR kez
 *   K10 premium ayrımı: e-posta + premium → PREMIUM toplanır, FREE toplanmaz
 *   K11 bayrak kapalı → 1.3 kuralı ve metni birebir (kimse bağlanamaz)
 *
 * Mutasyon karnesi: `tools/nobet/classic_bagla_mutasyon.py`.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { CUZDAN_MODUL_BAYRAGI } from '../../src/features/sk-cuzdan/cuzdan.service';
import {
  CLASSIC_ESKI_METIN,
  CLASSIC_KURAL_BAYRAGI,
  HESAP_GEREKLI_METNI,
  classicOdulUygun,
} from '../../src/features/sk-ilerleme/hesap';
import { claimDailyReward, getUserChallengeStatus } from '../../src/features/daily-challenge/daily-challenge.service';
import { claimDaily, getDailyHome } from '../../src/features/daily-return/daily-return.service';
import { DAILY_RETURN_CALENDAR } from '../../src/features/daily-return/daily-return.config';
import { claimQuest, getQuestHome } from '../../src/features/quest/quest.service';
import { claimAll, claimReward, getSeasonHome } from '../../src/features/season/season.service';
import { basamakTopla, defteriOku } from '../../src/features/defter/defter.service';
import { DEFTER_BASAMAKLARI } from '../../src/features/defter/defter.katalogu';
import {
  computeDailyStreakP1xReward,
  getProgress,
  recordActivity,
} from '../../src/features/mission/mission.progress.service';
import { createMockAnonToken, createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: null as never },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: null as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const anon = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const apple = (uid: string, email: string) => `Bearer ${createMockIdToken(uid, email, true, 'apple.com')}`;
const eposta = (uid: string, email: string) => `Bearer ${createMockIdToken(uid, email, true)}`;

const posta = (uid: string) => `${uid}@k53.test`;

/** E-posta ile kalıcı hesap (POST /users) — KARAR 36: bağlı DEĞİL. */
async function epostaHesabi(uid: string) {
  const r = await request(app).post('/users').set('Authorization', eposta(uid, posta(uid)))
    .send({ username: 'k' + uid.replace(/[^a-z0-9]/gi, '').slice(-17), platform: 'IOS', birthDate: '1995-05-05' });
  expect([200, 201]).toContain(r.status);
}

/** Apple ile kalıcı hesap (POST /users) — bağlı doğar. */
async function appleHesabi(uid: string) {
  const r = await request(app).post('/users').set('Authorization', apple(uid, posta(uid)))
    .send({ username: 'k' + uid.replace(/[^a-z0-9]/gi, '').slice(-17), platform: 'IOS', birthDate: '1995-05-05' });
  expect([200, 201]).toContain(r.status);
}

async function misafirHesabi(uid: string) {
  const g = await request(app).post('/users/guest').set('Authorization', anon(uid)).send({ platform: 'IOS', birthDate: '2000-01-01' });
  expect(g.status).toBe(201);
}

/** E-posta hesabı Apple'ı CH ucundan ekler (aynı uid, Firebase hesap birleştirme). */
async function appleBagla(uid: string) {
  const r = await request(app).post('/users/me/link').set('Authorization', apple(uid, posta(uid))).send({});
  expect(r.status).toBe(200);
}

type Sonuc = 'KAPI' | 'GECTI';
/** 403 ACCOUNT_LINK_REQUIRED → KAPI; çözülme ya da BAŞKA hata → GECTI (kapı sırası kanıtı). */
async function kapi(fn: () => Promise<unknown>): Promise<Sonuc> {
  try {
    await fn();
    return 'GECTI';
  } catch (e) {
    const h = e as { statusCode?: number; code?: string };
    if (h.statusCode === 403 && h.code === 'ACCOUNT_LINK_REQUIRED') return 'KAPI';
    return 'GECTI';
  }
}

async function hata(fn: () => Promise<unknown>): Promise<{ statusCode?: number; code?: string; message?: string }> {
  try {
    await fn();
  } catch (e) {
    const h = e as { statusCode?: number; code?: string; message?: string };
    return { statusCode: h.statusCode, code: h.code, message: h.message };
  }
  return {};
}

/** Bu hesaba Classic kapılarından basılan değer: P1X + Gold (pozitif delta, defter satırlarından). */
async function basilan(uid: string) {
  const satirlar = await prisma.economyMutation.findMany({
    where: {
      userId: uid,
      kind: { in: ['DAILY_CHALLENGE_REWARD', 'STREAK_DAILY_REWARD', 'QUEST_REWARD', 'DAILY_RETURN_REWARD', 'SEASON_REWARD', 'GENERIC_REWARD'] },
    },
    select: { kind: true },
  });
  return satirlar.length;
}

const GUN = 86_400_000;
const bugunUtc = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
};

/** Dün aktifti, seri N → bugünün ilk EXECUTE'u günün ilk zinciri olur. */
async function seriDun(uid: string, n: number) {
  const dun = new Date(bugunUtc().getTime() - GUN);
  await prisma.userMissionProgress.upsert({
    where: { userId: uid },
    update: { currentStreak: n, lastActiveDate: dun },
    create: { userId: uid, currentStreak: n, lastActiveDate: dun },
  });
}

let sezonId: string;
const QUEST_KOD = 'k53_daily_quest';

async function sezonXp(uid: string, xp: number, premium = false) {
  await prisma.userSeasonProgress.upsert({
    where: { userId_seasonId: { userId: uid, seasonId: sezonId } },
    update: { xp, premium },
    create: { userId: uid, seasonId: sezonId, xp, premium },
  });
}

/** Günün görevini tamamlanmış say (tick mantığı burada sınanmıyor; ilerleme gerçeği). */
async function gorevTamam(uid: string) {
  await getQuestHome(uid);
  const def = await prisma.questDefinition.findUniqueOrThrow({ where: { code: QUEST_KOD } });
  await prisma.userQuestAssignment.updateMany({
    where: { userId: uid, questId: def.id },
    data: { progress: def.target, completedAt: new Date() },
  });
}

const A = 'k53-apple-0000000000001';
const E = 'k53-eposta-000000000001';
const M = 'k53-misafir-00000000001';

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
  await bayrak(CUZDAN_MODUL_BAYRAGI, true);
  await bayrak('DAILY_ENABLED', true);
  await bayrak('QUESTS_ENABLED', true);
  await bayrak('SEASON_ENABLED', true);

  for (const s of DAILY_RETURN_CALENDAR) {
    await prisma.dailyReturnSlot.upsert({
      where: { day: s.day },
      update: { gold: s.gold, itemsJson: s.items as never, milestone: s.milestone },
      create: { day: s.day, gold: s.gold, itemsJson: s.items as never, milestone: s.milestone },
    });
  }
  await prisma.questDefinition.updateMany({ data: { active: false } });
  await prisma.questDefinition.create({
    data: { code: QUEST_KOD, title: 'K53 quest', metric: 'LFA_DROP', target: 1, rewardGold: 40, cadence: 'DAILY', active: true },
  });
  await prisma.seasonDefinition.updateMany({ data: { active: false } });
  const sezon = await prisma.seasonDefinition.create({
    data: {
      code: 'K53_SEZON',
      title: 'K53 Season',
      status: 'ACTIVE',
      active: true,
      startsAt: new Date(Date.now() - 10 * GUN),
      endsAt: new Date(Date.now() + 20 * GUN),
      xpPerTier: 100,
      maxTier: 3,
      premiumPackKey: 'K53_SEZON__premium_pass',
    },
  });
  sezonId = sezon.id;
  for (let tier = 1; tier <= 3; tier++) {
    for (const track of ['FREE', 'PREMIUM'] as const) {
      await prisma.seasonRewardTier.create({
        data: { seasonId: sezonId, tier, track, deltaGold: track === 'FREE' ? 10 : 25, itemsJson: [], label: `${track} ${tier}` },
      });
    }
  }

  await appleHesabi(A);
  await epostaHesabi(E);
  await misafirHesabi(M);
}, 180_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('K0 · tek yüklem', () => {
  it('Classic kural bayrağı SK cüzdan kancasının bayrağıdır (kimse bayraksız bağlanamaz)', () => {
    expect(CLASSIC_KURAL_BAYRAGI).toBe(CUZDAN_MODUL_BAYRAGI);
  });

  it('saf yüklem: açıkken yalnız Apple/Google satırı; kapalıyken 1.3 kuralı', () => {
    const eposta13 = { isGuest: false, linkedAt: null, isVerified: true };
    const misafir13 = { isGuest: true, linkedAt: null, isVerified: false };
    const bagli = { connectedAt: new Date(), provider: 'APPLE' as const };
    expect(classicOdulUygun({ kuralAcik: true, hesap: eposta13, cuzdan: null })).toBe(false);
    expect(classicOdulUygun({ kuralAcik: true, hesap: eposta13, cuzdan: { connectedAt: null, provider: null } })).toBe(false);
    expect(classicOdulUygun({ kuralAcik: true, hesap: null, cuzdan: bagli })).toBe(true);
    expect(classicOdulUygun({ kuralAcik: false, hesap: eposta13, cuzdan: null })).toBe(true);
    expect(classicOdulUygun({ kuralAcik: false, hesap: misafir13, cuzdan: bagli })).toBe(false);
  });

  it('VAKUM: üç hesap kuruldu; yalnız Apple hesabı bağlı', async () => {
    const [a, e, m] = await Promise.all([A, E, M].map((id) => prisma.skWallet.findUnique({ where: { userId: id } })));
    expect(a?.connectedAt).not.toBeNull();
    expect(a?.provider).toBe('APPLE');
    expect(e?.connectedAt ?? null).toBeNull();
    expect(m?.connectedAt ?? null).toBeNull();
    expect(await prisma.user.count({ where: { id: { in: [A, E, M] } } })).toBe(3);
  });
});

describe('K1–K6 · altı kapı × üç hesap', () => {
  const kapilar: Array<[string, (uid: string) => Promise<unknown>]> = [
    ['C1 günlük meydan okuma', (uid) => claimDailyReward(uid)],
    ['C3 görev (CH)', (uid) => claimQuest(uid, QUEST_KOD)],
    ['C4 günlük dönüş', (uid) => claimDaily(uid)],
    ['C5 sezon FREE claim', (uid) => claimReward(uid, 1, 'FREE')],
    ['C5 sezon FREE claimAll', (uid) => claimAll(uid)],
    ['C6 defter basamağı', (uid) => basamakTopla(uid, DEFTER_BASAMAKLARI[0].kod)],
  ];

  beforeAll(async () => {
    for (const uid of [A, E, M]) {
      await sezonXp(uid, 300);
      await gorevTamam(uid);
    }
  });

  it.each(kapilar)('%s: Apple geçer · e-posta 403 · misafir 403', async (_ad, fn) => {
    expect({ apple: await kapi(() => fn(A)), eposta: await kapi(() => fn(E)), misafir: await kapi(() => fn(M)) })
      .toEqual({ apple: 'GECTI', eposta: 'KAPI', misafir: 'KAPI' });
  });

  it('kod 403 ACCOUNT_LINK_REQUIRED kalır, metin KARAR 36 tek metni', async () => {
    for (const [, fn] of kapilar) {
      expect(await hata(() => fn(E))).toEqual({ statusCode: 403, code: 'ACCOUNT_LINK_REQUIRED', message: HESAP_GEREKLI_METNI });
    }
  });

  it('e-posta hesabına bu kapılardan 0 ödül satırı basıldı; Apple hesabı topladı', async () => {
    expect(await basilan(E)).toBe(0);
    expect(await basilan(M)).toBe(0);
    expect(await basilan(A)).toBeGreaterThan(0);
  });
});

describe('K7 · seri bonusu fırlatmaz: seri ilerler, ödeme kesilir', () => {
  it('e-posta: seri 4 → 5, P1X 0, defterde STREAK satırı yok', async () => {
    await seriDun(E, 4);
    const r = await recordActivity(E, 'EXECUTE');
    expect({ ilk: r.isFirstChainOfDay, seri: r.progress.currentStreak, odul: r.dailyP1xReward }).toEqual({ ilk: true, seri: 5, odul: '0' });
    expect(await prisma.economyMutation.count({ where: { userId: E, kind: 'STREAK_DAILY_REWARD' } })).toBe(0);
  });

  it('Apple: seri 4 → 5, gün × $10 ödenir', async () => {
    await seriDun(A, 4);
    const r = await recordActivity(A, 'EXECUTE');
    expect({ seri: r.progress.currentStreak, odul: r.dailyP1xReward }).toEqual({ seri: 5, odul: computeDailyStreakP1xReward(5) });
    expect(await prisma.economyMutation.count({ where: { userId: A, kind: 'STREAK_DAILY_REWARD' } })).toBe(1);
  });

  it('misafir: seri ilerler, ödenmez (eski misafir kalıbı aynen)', async () => {
    await seriDun(M, 2);
    const r = await recordActivity(M, 'EXECUTE');
    expect({ seri: r.progress.currentStreak, odul: r.dailyP1xReward }).toEqual({ seri: 3, odul: '0' });
  });
});

describe('K8 · okuma yüzeyleri aynı yüklemden (emekten önce söylenir)', () => {
  it('Apple true · e-posta false · misafir false — altı yüzeyde', async () => {
    const yuzey = async (uid: string) => {
      const [dc, dr, q, s, d, p] = await Promise.all([
        getUserChallengeStatus(uid),
        getDailyHome(uid),
        getQuestHome(uid),
        getSeasonHome(uid),
        defteriOku(uid),
        getProgress(uid),
      ]);
      return {
        meydan: dc.rewardEligible,
        donus: dr.today?.rewardEligible,
        gorev: q.rewardEligible,
        sezon: s.rewardEligible,
        defter: d.odulUygun,
        seri: p.dailyRewardEligible,
      };
    };
    const hep = (v: boolean) => ({ meydan: v, donus: v, gorev: v, sezon: v, defter: v, seri: v });
    expect(await yuzey(A)).toEqual(hep(true));
    expect(await yuzey(E)).toEqual(hep(false));
    expect(await yuzey(M)).toEqual(hep(false));
  });

  it('sezon düğümü: e-posta FREE düğümleri linkRequired; Apple düğümünde bağlama yolu yok', async () => {
    const e = await getSeasonHome(E);
    const freeE = e.tiers!.filter((t) => t.track === 'FREE' && t.claimable);
    expect(freeE.length).toBeGreaterThan(0);
    expect(freeE.every((t) => t.linkRequired)).toBe(true);
    expect(e.premiumRewardEligible).toBe(true);
    const a = await getSeasonHome(A);
    expect(a.tiers!.some((t) => t.linkRequired)).toBe(false);
  });
});

describe('K9 · kabul (h): N e-posta hesabı → 0 P1X, 0 Gold; Apple bağlayınca bekleyen BİR kez', () => {
  const N = ['k53-ciftlik-000000000001', 'k53-ciftlik-000000000002', 'k53-ciftlik-000000000003'];

  it('üç e-posta hesabı Classic oynar: ilerleme akar, hiçbir kapıdan değer basılmaz', async () => {
    for (const uid of N) {
      await epostaHesabi(uid);
      await seriDun(uid, 9);
      const r = await recordActivity(uid, 'EXECUTE');
      expect([r.progress.currentStreak, r.dailyP1xReward]).toEqual([10, '0']);
      await sezonXp(uid, 300);
      await gorevTamam(uid);
      for (const fn of [
        () => claimDailyReward(uid),
        () => claimQuest(uid, QUEST_KOD),
        () => claimDaily(uid),
        () => claimReward(uid, 1, 'FREE'),
        () => claimAll(uid),
        () => basamakTopla(uid, DEFTER_BASAMAKLARI[0].kod),
      ]) expect(await kapi(fn)).toBe('KAPI');
    }
    const satir = await prisma.economyMutation.count({ where: { userId: { in: N } } });
    expect(satir).toBe(0);
    // İlerleme silinmedi: görev tamam, sezon kademesi 3.
    const tamam = await prisma.userQuestAssignment.count({ where: { userId: { in: N }, completedAt: { not: null }, claimedAt: null } });
    expect(tamam).toBe(3);
  });

  it('biri Apple bağlar: paket + kit BİR kez, bekleyen görev + sezon FREE BİR kez toplanır', async () => {
    const uid = N[0];
    await appleBagla(uid);
    await appleBagla(uid); // idempotent tekrar ikinci paket vermez
    expect(await prisma.economyMutation.count({ where: { userId: uid, kind: 'SK_STARTER_PACK' } })).toBe(1);
    expect(await prisma.economyMutation.count({ where: { userId: uid, kind: 'SK_STARTER_KIT' } })).toBe(1);

    const g1 = await claimQuest(uid, QUEST_KOD);
    const g2 = await claimQuest(uid, QUEST_KOD);
    expect([g1.claimed, g2.claimed, g2.alreadyClaimed]).toEqual([true, false, true]);

    const s1 = await claimAll(uid);
    const s2 = await claimAll(uid);
    expect(s1.granted.map((g) => `${g.tier}:${g.track}`)).toEqual(['1:FREE', '2:FREE', '3:FREE']);
    expect(s2.granted).toEqual([]);

    // Öteki iki çiftlik hesabı hâlâ kapalı.
    for (const o of N.slice(1)) expect(await kapi(() => claimAll(o))).toBe('KAPI');
  });
});

describe('K10 · sezon PREMIUM ödenmiş değerdir: kalıcı hesap yeter', () => {
  const P = 'k53-premium-00000000001';

  it('e-posta + premium: PREMIUM toplanır, FREE toplanamaz; claimAll yalnız PREMIUM verir', async () => {
    await epostaHesabi(P);
    await sezonXp(P, 300, true);
    const p1 = await claimReward(P, 1, 'PREMIUM');
    expect(p1.claimed).toBe(true);
    expect(await kapi(() => claimReward(P, 1, 'FREE'))).toBe('KAPI');
    const hepsi = await claimAll(P);
    expect(hepsi.granted.map((g) => `${g.tier}:${g.track}`)).toEqual(['2:PREMIUM', '3:PREMIUM']);
    expect(await prisma.userSeasonRewardClaim.count({ where: { userId: P, track: 'FREE' } })).toBe(0);
    const home = await getSeasonHome(P);
    expect({ free: home.rewardEligible, premium: home.premiumRewardEligible }).toEqual({ free: false, premium: true });
  });

  it('misafir PREMIUM da toplayamaz (kalıcı hesap şartı aynen)', async () => {
    await sezonXp(M, 300, true);
    expect(await kapi(() => claimReward(M, 1, 'PREMIUM'))).toBe('KAPI');
  });
});

describe('K11 · bayrak kapalı → 1.3 kuralı ve metni birebir', () => {
  const K = 'k53-kapali-00000000001';

  afterAll(async () => {
    await bayrak(CUZDAN_MODUL_BAYRAGI, true);
  });

  it('SK_WALLET_ENABLED kapalı: e-posta hesabı toplar, misafir 1.3 metniyle 403', async () => {
    await bayrak(CUZDAN_MODUL_BAYRAGI, false);
    await epostaHesabi(K);
    await sezonXp(K, 300);
    expect(await kapi(() => claimDaily(K))).toBe('GECTI');
    expect((await claimReward(K, 1, 'FREE')).claimed).toBe(true);
    expect((await getSeasonHome(K)).rewardEligible).toBe(true);
    expect(await hata(() => claimDaily(M))).toEqual({ statusCode: 403, code: 'ACCOUNT_LINK_REQUIRED', message: CLASSIC_ESKI_METIN });
  });

  it('şemsiye kapalıyken de aynı (kancayla aynı kapı)', async () => {
    await bayrak(CUZDAN_MODUL_BAYRAGI, true);
    await bayrak(SK_KAPI_BAYRAGI, false);
    try {
      expect((await getSeasonHome(E)).rewardEligible).toBe(true);
    } finally {
      await bayrak(SK_KAPI_BAYRAGI, true);
    }
  });
});
