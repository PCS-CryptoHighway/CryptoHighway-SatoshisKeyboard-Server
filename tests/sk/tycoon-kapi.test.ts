/**
 * KARAR 54 — PASİF HASAT BİR ÖDÜL KAPISIDIR (2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * DERSLER KARAR 54 · `KARAR-NOTU-TYCOON-KAPI-2026-10-02.md` §3–§4 (T1–T4).
 * Değer yalnız kayıt ve zamandan doğar (eylem, risk, konan varlık yok) ⇒
 * `POST /v3/tycoon/overload` toplaması Apple/Google bağlamasına bakar.
 * Birikim ve oran herkese görünür; oran, tavan, eşik ve formül DEĞİŞMEZ
 * (KARAR 43 · ÷6 nöbeti `tests/sefer/sefer-hatti.test.ts` S5 aynen).
 *
 *   T0 yeni misafir 1 sa sonra: 403 + tek metin, bakiye/pencere/defter aynı,
 *      önizleme ≈ $15.000 ve `canClaim:false`; 403 sonrası birikim korunur
 *   T1 aynı misafir Apple bağlar: tek toplama (≤ 12 sa tutarı), BİR kez
 *   T2 e-posta hesabı 403 · Apple'la doğan hesap toplar
 *   T3 bayrak kapalı: 1.3 sözleşmesi (kapısız) birebir — kimse bağlanamaz
 *
 * Mutasyon: `tools/nobet/classic_bagla_mutasyon.py` M14 (kapı sökülür) ·
 * M15 (kapı `isRewardEligible`a döner).
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { CUZDAN_MODUL_BAYRAGI } from '../../src/features/sk-cuzdan/cuzdan.service';
import { HESAP_GEREKLI_METNI } from '../../src/features/sk-ilerleme/hesap';
import { hesaplaBirikim } from '../../src/features/v3-tycoon/tycoon.service';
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
const apple = (uid: string) => `Bearer ${createMockIdToken(uid, `${uid}@k54.test`, true, 'apple.com')}`;
const eposta = (uid: string) => `Bearer ${createMockIdToken(uid, `${uid}@k54.test`, true)}`;
const ad = (uid: string) => 'k' + uid.replace(/[^a-z0-9]/gi, '').slice(-17);

const topla = (auth: string) => request(app).post('/v3/tycoon/overload').set('Authorization', auth).send({});
const onizle = (auth: string) => request(app).get('/v3/tycoon/overload/preview').set('Authorization', auth);

const SAAT_MS = 3_600_000;

async function misafir(uid: string) {
  const g = await request(app).post('/users/guest').set('Authorization', anon(uid)).send({ platform: 'IOS', birthDate: '2000-01-01' });
  expect(g.status).toBe(201);
}
async function kayit(uid: string, auth: string) {
  const r = await request(app).post('/users').set('Authorization', auth).send({ username: ad(uid), platform: 'IOS', birthDate: '1995-05-05' });
  expect([200, 201]).toContain(r.status);
}

/** Cüzdan doğumu = saatin başladığı an (`createMemoryCore`); "1 saat önce doğdu". */
async function saatOnce(uid: string, saat: number) {
  await prisma.memoryCore.update({ where: { userId: uid }, data: { createdAt: new Date(Date.now() - saat * SAAT_MS), lastTycoonClaimAt: null } });
}

async function para(uid: string) {
  const mc = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true, lastTycoonClaimAt: true } });
  const hasat = await prisma.economyMutation.count({ where: { userId: uid, kind: 'LFA_HARVEST' } });
  return { p1x: mc.p1xBalance.toString(), pencere: mc.lastTycoonClaimAt?.toISOString() ?? null, hasat };
}

const G = 'k54-misafir-00000000001';
const E = 'k54-eposta-000000000001';
const A = 'k54-apple-0000000000001';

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
  await misafir(G);
  await kayit(E, eposta(E));
  await kayit(A, apple(A));
}, 180_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('T0 · misafir 1 saat sonra: 403, hiçbir şey hareket etmez, birikim görünür', () => {
  it('önizleme ≈ $15.000, canClaim false, oran aynen', async () => {
    await saatOnce(G, 1);
    const p = await onizle(anon(G));
    expect(p.status).toBe(200);
    const tutar = Number(p.body.data.pendingAmount);
    expect(tutar).toBeGreaterThanOrEqual(1_500_000); // 1,5M P1X = $15.000
    expect(tutar).toBeLessThan(1_510_000);
    expect({ canClaim: p.body.data.canClaim, oran: p.body.data.ratePerHour, tavan: p.body.data.maxHours })
      .toEqual({ canClaim: false, oran: '1500000', tavan: 12 });
  });

  it('toplama 403 ACCOUNT_LINK_REQUIRED + tek metin; bakiye, pencere, defter aynı', async () => {
    const once = await para(G);
    const r = await topla(anon(G));
    expect([r.status, r.body.code, r.body.message]).toEqual([403, 'ACCOUNT_LINK_REQUIRED', HESAP_GEREKLI_METNI]);
    expect(await para(G)).toEqual(once);
  });

  it('403 sonrası birikim korunur: önizlemenin tabanı değişmedi', async () => {
    const mc = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: G } });
    const p = await onizle(anon(G));
    expect(p.body.data.baselineAt).toBe(mc.createdAt.toISOString());
    expect(Number(p.body.data.pendingAmount)).toBeGreaterThanOrEqual(1_500_000);
  });
});

describe('T1 · aynı misafir Apple bağlar: birikmiş tutar BİR kez toplanır', () => {
  it('bağlama → canClaim true → tek toplama; ikinci toplama 0', async () => {
    const l = await request(app).post('/users/me/link').set('Authorization', apple(G)).send({});
    expect(l.status).toBe(200);
    expect((await onizle(anon(G))).body.data.canClaim).toBe(true);

    const r1 = await topla(anon(G));
    expect(r1.status).toBe(200);
    expect(r1.body.data.claimed).toBe(true);
    const tutar = Number(r1.body.data.amount);
    expect(tutar).toBeGreaterThanOrEqual(1_500_000);
    expect(tutar).toBeLessThanOrEqual(hesaplaBirikim(new Date(0), new Date(12 * SAAT_MS)).amount);

    const r2 = await topla(anon(G));
    expect([r2.status, r2.body.data.claimed, r2.body.data.amount]).toEqual([200, false, '0']);
    expect((await para(G)).hasat).toBe(1);
  });
});

describe('T2 · e-posta 403 · Apple ile doğan toplar', () => {
  it('e-posta hesabı: 403, önizleme canClaim false', async () => {
    await saatOnce(E, 2);
    const r = await topla(eposta(E));
    expect([r.status, r.body.code]).toEqual([403, 'ACCOUNT_LINK_REQUIRED']);
    expect((await onizle(eposta(E))).body.data.canClaim).toBe(false);
    expect((await para(E)).hasat).toBe(0);
  });

  it('Apple hesabı: toplar', async () => {
    await saatOnce(A, 2);
    const r = await topla(apple(A));
    expect([r.status, r.body.data.claimed]).toEqual([200, true]);
  });
});

describe('T3 · bayrak kapalı → 1.3 sözleşmesi (kapısız) birebir', () => {
  const K = 'k54-kapali-00000000001';
  afterAll(async () => {
    await bayrak(CUZDAN_MODUL_BAYRAGI, true);
  });

  it('SK_WALLET_ENABLED kapalı: misafir toplar, canClaim true', async () => {
    await bayrak(CUZDAN_MODUL_BAYRAGI, false);
    await misafir(K);
    await saatOnce(K, 1);
    expect((await onizle(anon(K))).body.data.canClaim).toBe(true);
    const r = await topla(anon(K));
    expect([r.status, r.body.data.claimed]).toEqual([200, true]);
  });
});
