import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import redisClient from '../../src/core/config/redis';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { createMockAnonToken, createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedGames, seedCategories, seedItems, seedMasterItems } from '../../src/seed/start';

/**
 * WEB MİSAFİRİ — DOĞUM TARİHİ BAĞLAMAYA GEÇER (M6 · S-web-1, 2026-09-28)
 * (WEB-MIMARI-NOTU §9 D8: ilk dakika maliyetsiz; 17+ kapısı bağlama adımında)
 *
 *  W1 — WEB KAPSAMI kapalı doğar: GUEST_ENABLED açık olsa bile SK şemsiyesi +
 *       SK_WEB_ENABLED kapalıyken WEB misafiri 403 GUEST_DISABLED.
 *  W2 — Kapsam açıkken WEB misafiri doğum tarihsiz doğar (birthDate null).
 *  W3 — IOS/ANDROID sözleşmesi DEĞİŞMEDİ: doğum tarihsiz → 400.
 *  W4 — WEB doğum tarihi VERİRSE aynı 17+ kapısından geçer (17 altı → 403).
 *  W5 — Doğum tarihsiz WEB misafiri tarihsiz bağlanamaz → 400
 *       BIRTH_DATE_REQUIRED; satır misafir kalır.
 *  W6 — Bağlamada 17 altı → 403 AGE_REQUIREMENT_NOT_MET; satır misafir kalır.
 *  W7 — Bağlamada yetişkin tarih → bağlanır, doğum tarihi satıra yazılır.
 *  W8 — Doğum tarihi olan (IOS) misafirin bağlanması gövdesiz, DEĞİŞMEDİ.
 */

const ADULT_BIRTH = '2000-01-01';
const CHILD_BIRTH = '2015-01-01';
const WEB_UID = 'guest_web_000000000000000001';
const IOS_UID = 'guest_ios_000000000000000001';

const guestPost = (uid: string, body: Record<string, unknown>) =>
  request(app)
    .post('/users/guest')
    .set('Authorization', `Bearer ${createMockAnonToken(uid)}`)
    .send(body);

const linkPost = (uid: string, email: string, body: Record<string, unknown> = {}) =>
  request(app)
    .post('/users/me/link')
    .set('Authorization', `Bearer ${createMockIdToken(uid, email, true)}`)
    .send(body);

async function flag(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, description: 'test', enabled, rolloutPercent: 100 },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  await flag('GUEST_ENABLED', true);
}, 120000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('WEB misafiri · yaratılış', () => {
  it('W1 · WEB kapsamı kapalı doğar: GUEST_ENABLED tek başına web\'i açmaz', async () => {
    const res = await guestPost(WEB_UID, { platform: 'WEB' });
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).toContain('GUEST_DISABLED');
    expect(await prisma.user.findUnique({ where: { id: WEB_UID } })).toBeNull();

    await flag('SK_BOOTSTRAP_ENABLED', true); // yalnız şemsiye yetmez
    expect((await guestPost(WEB_UID, { platform: 'WEB' })).status).toBe(403);
  });

  it('W3 · IOS/ANDROID sözleşmesi değişmedi: doğum tarihsiz 400', async () => {
    for (const platform of ['IOS', 'ANDROID']) {
      const res = await guestPost(`guest_${platform.toLowerCase()}_nobirth_000001`, { platform });
      expect({ platform, status: res.status }).toEqual({ platform, status: 400 });
    }
  });

  it('W2 · kapsam açıkken WEB misafiri doğum tarihsiz doğar', async () => {
    await flag('SK_WEB_ENABLED', true);
    const res = await guestPost(WEB_UID, { platform: 'WEB' });
    expect(res.status).toBe(201);
    const user = await prisma.user.findUnique({ where: { id: WEB_UID } });
    expect(user!.isGuest).toBe(true);
    expect(user!.platform).toBe('WEB');
    expect(user!.birthDate).toBeNull();
  }, 30000);

  it('W4 · WEB doğum tarihi verirse aynı 17+ kapısı (17 altı 403)', async () => {
    const res = await guestPost('guest_web_child_0000000000001', { platform: 'WEB', birthDate: CHILD_BIRTH });
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).toContain('AGE_REQUIREMENT_NOT_MET');
  });
});

describe('WEB misafiri · bağlama', () => {
  const EMAIL = 'webguest@cryptohighway.com';

  it('W5 · doğum tarihsiz bağlama → 400 BIRTH_DATE_REQUIRED, satır misafir kalır', async () => {
    const res = await linkPost(WEB_UID, EMAIL);
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('BIRTH_DATE_REQUIRED');
    const user = await prisma.user.findUnique({ where: { id: WEB_UID } });
    expect(user!.isGuest).toBe(true);
    expect(user!.email).toBeNull();
  });

  it('W6 · bağlamada 17 altı → 403 AGE_REQUIREMENT_NOT_MET, satır misafir kalır', async () => {
    const res = await linkPost(WEB_UID, EMAIL, { birthDate: CHILD_BIRTH });
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).toContain('AGE_REQUIREMENT_NOT_MET');
    const user = await prisma.user.findUnique({ where: { id: WEB_UID } });
    expect(user!.isGuest).toBe(true);
    expect(user!.birthDate).toBeNull();
  });

  it('W7 · yetişkin tarihle bağlanır, doğum tarihi satıra yazılır', async () => {
    const res = await linkPost(WEB_UID, EMAIL, { birthDate: ADULT_BIRTH });
    expect(res.status).toBe(200);
    expect(res.body.data.linked).toBe(true);
    const user = await prisma.user.findUnique({ where: { id: WEB_UID } });
    expect(user!.isGuest).toBe(false);
    expect(user!.email).toBe(EMAIL);
    expect(user!.birthDate?.toISOString().slice(0, 10)).toBe(ADULT_BIRTH);
  }, 30000);

  it('W8 · doğum tarihli (IOS) misafirin bağlanması gövdesiz, değişmedi', async () => {
    expect((await guestPost(IOS_UID, { platform: 'IOS', birthDate: ADULT_BIRTH })).status).toBe(201);
    const res = await linkPost(IOS_UID, 'iosguest@cryptohighway.com');
    expect(res.status).toBe(200);
    expect(res.body.data.linked).toBe(true);
    const user = await prisma.user.findUnique({ where: { id: IOS_UID } });
    expect(user!.birthDate?.toISOString().slice(0, 10)).toBe(ADULT_BIRTH);
  }, 30000);
});
