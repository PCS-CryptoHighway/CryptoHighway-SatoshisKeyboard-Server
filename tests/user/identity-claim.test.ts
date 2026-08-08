import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import redisClient from '../../src/core/config/redis';
import { seedGames, seedCategories, seedItems, seedMasterItems } from '../../src/seed/start';

/**
 * MİSAFİR S4 — İSİM TÖRENİ SÖZLEŞMESİ (MISAFIR_GIRIS_TASARIM §2.3/§2.7).
 *
 * Kilitlenen invariantlar:
 *  1. Flag kapalı → GET { enabled:false } BAŞKA HİÇBİR ALAN YOK (sıfır
 *     bilgi sızıntısı); POST 403 NOT_AVAILABLE — karanlık doğum.
 *  2. İlk isim KAZANILMIŞ: tanıksız oyuncu eligible:false + POST 403
 *     NOT_ELIGIBLE. İki eşdeğer tanık: ALL_TIME LfaLeaderboard satırı
 *     (OMEGATSU) ya da MANUEL kapanmış pozisyon (POSITION) — likidasyon
 *     tanık DEĞİLDİR.
 *  3. İlk isim bedava: Gold düşmez, identityNamedAt yazılır, renameCount
 *     0 kalır (bedel basamağı yalnız bedelli değişimde artar).
 *  4. Bedelli değişim: Gold yoksa 400 INSUFFICIENT_GOLD; varsa merdiven
 *     bedeli düşer + IDENTITY_RENAME audit satırı AYNI transaction'da +
 *     renameCount artar.
 *  5. UGC kapıları: küfür (TR dahil) 400 USERNAME_NOT_ALLOWED; bot_
 *     öneki 400 USERNAME_RESERVED; alınmış isim 409 USERNAME_TAKEN.
 */

const NAMER_UID = 'identity_omega_000000000001';
const TAKER_UID = 'identity_manual_00000000001';
const NAMER_EMAIL = 'namer@cryptohighway.com';
const TAKER_EMAIL = 'taker@cryptohighway.com';

const getClaim = (uid: string, email: string) =>
  request(app)
    .get('/users/me/identity-claim')
    .set('Authorization', `Bearer ${createMockIdToken(uid, email)}`);

const postClaim = (uid: string, email: string, username: string) =>
  request(app)
    .post('/users/me/identity-claim')
    .set('Authorization', `Bearer ${createMockIdToken(uid, email)}`)
    .send({ username });

async function createPlainUser(id: string, email: string, username: string) {
  await prisma.user.create({
    data: {
      id,
      email,
      username,
      provider: 'password',
      identities: { email: [email] },
      platform: 'IOS',
      status: 'ACTIVE',
      isVerified: true,
      birthDate: new Date('2000-01-01'),
      // identityNamedAt BİLEREK null: tören-öncesi doğum (misafir sınıfı).
    },
  });
}

async function enableClaimFlag() {
  await prisma.featureFlag.upsert({
    where: { key: 'IDENTITY_CLAIM_ENABLED' },
    update: { enabled: true, rolloutPercent: 100 },
    create: {
      key: 'IDENTITY_CLAIM_ENABLED',
      description: 'test',
      enabled: true,
      rolloutPercent: 100,
    },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function grantGold(userId: string, quantity: number) {
  const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' }, select: { id: true } });
  await prisma.userItem.upsert({
    where: { user_item_unique_user_item: { userId, itemId: gold!.id, level: 0 } },
    update: { quantity },
    create: { userId, itemId: gold!.id, level: 0, quantity },
  });
}

async function goldOf(userId: string): Promise<number> {
  const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' }, select: { id: true } });
  const row = await prisma.userItem.findUnique({
    where: { user_item_unique_user_item: { userId, itemId: gold!.id, level: 0 } },
  });
  return row?.quantity ?? 0;
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  await createPlainUser(NAMER_UID, NAMER_EMAIL, 'preceremony_one');
  await createPlainUser(TAKER_UID, TAKER_EMAIL, 'preceremony_two');
}, 120000);

describe('identity-claim — karanlık doğum', () => {
  it('flag kapalıyken GET yalnız { enabled:false } döner — sıfır bilgi sızıntısı', async () => {
    const res = await getClaim(NAMER_UID, NAMER_EMAIL);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ enabled: false });
  });

  it('flag kapalıyken POST 403 NOT_AVAILABLE', async () => {
    const res = await postClaim(NAMER_UID, NAMER_EMAIL, 'valid_name_77');
    expect(res.status).toBe(403);
    expect(JSON.stringify(res.body)).toContain('NOT_AVAILABLE');
  });
});

describe('identity-claim — ilk isim kazanılmıştır', () => {
  it('tanıksız oyuncu: GET eligible:false, POST 403 NOT_ELIGIBLE', async () => {
    await enableClaimFlag();
    const res = await getClaim(NAMER_UID, NAMER_EMAIL);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      enabled: true,
      eligible: false,
      reason: null,
      hasNamed: false,
      renameCount: 0,
      renameCost: { currency: 'GOLD', amount: 0 },
    });

    const post = await postClaim(NAMER_UID, NAMER_EMAIL, 'valid_name_77');
    expect(post.status).toBe(403);
    expect(JSON.stringify(post.body)).toContain('NOT_ELIGIBLE');
  });

  it('LİKİDASYON tanık DEĞİLDİR: kapanmış ama manuel olmayan pozisyon eligible yapmaz', async () => {
    await prisma.activeMission.create({
      data: {
        userId: NAMER_UID,
        symbol: 'BTCUSDT',
        side: 'ATTACK',
        status: 'CLOSED',
        closeReason: 'LIQUIDATION',
        deploymentIndex: 50000,
        energyP1x: 10,
        baseEnergy: 10,
      },
    });
    const res = await getClaim(NAMER_UID, NAMER_EMAIL);
    expect(res.body.data.eligible).toBe(false);
  });

  it('tanık (a) OMEGATSU: ALL_TIME satırı eligible yapar; ilk isim BEDAVA yazılır', async () => {
    await prisma.lfaLeaderboard.create({
      data: {
        userId: NAMER_UID,
        periodType: 'ALL_TIME',
        periodStart: new Date('2020-01-01T00:00:00Z'),
        bestScore: 1,
        playCount: 1,
      },
    });

    const res = await getClaim(NAMER_UID, NAMER_EMAIL);
    expect(res.body.data).toMatchObject({ eligible: true, reason: 'OMEGATSU', hasNamed: false });

    const goldBefore = await goldOf(NAMER_UID);
    const post = await postClaim(NAMER_UID, NAMER_EMAIL, 'ceremony_named_1');
    expect(post.status).toBe(200);
    expect(post.body.data).toMatchObject({ username: 'ceremony_named_1', charged: 0 });

    const user = await prisma.user.findUnique({ where: { id: NAMER_UID } });
    expect(user!.username).toBe('ceremony_named_1');
    expect(user!.identityNamedAt).not.toBeNull();
    expect(user!.renameCount).toBe(0); // bedel basamağı bedavada OYNAMAZ
    expect(await goldOf(NAMER_UID)).toBe(goldBefore); // Gold düşmedi
  });

  it('tanık (b) POSITION: manuel kapanmış pozisyon eligible yapar', async () => {
    await prisma.activeMission.create({
      data: {
        userId: TAKER_UID,
        symbol: 'BTCUSDT',
        side: 'REINFORCE',
        status: 'CLOSED',
        closeReason: 'MANUAL',
        deploymentIndex: 50000,
        energyP1x: 10,
        baseEnergy: 10,
      },
    });
    const res = await getClaim(TAKER_UID, TAKER_EMAIL);
    expect(res.body.data).toMatchObject({ eligible: true, reason: 'POSITION' });
  });
});

describe('identity-claim — bedelli değişim + UGC kapıları', () => {
  it('Gold yokken bedelli değişim 400 INSUFFICIENT_GOLD; hiçbir şey yazılmaz', async () => {
    const res = await postClaim(NAMER_UID, NAMER_EMAIL, 'ceremony_named_2');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('INSUFFICIENT_GOLD');
    const user = await prisma.user.findUnique({ where: { id: NAMER_UID } });
    expect(user!.username).toBe('ceremony_named_1');
    expect(user!.renameCount).toBe(0);
  });

  it('bedelli değişim: merdiven bedeli düşer + IDENTITY_RENAME audit + renameCount artar', async () => {
    await grantGold(NAMER_UID, 150);
    const res = await postClaim(NAMER_UID, NAMER_EMAIL, 'ceremony_named_2');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ username: 'ceremony_named_2', charged: 100, renameCount: 1 });

    expect(await goldOf(NAMER_UID)).toBe(50); // 150 - merdiven[0]=100
    const user = await prisma.user.findUnique({ where: { id: NAMER_UID } });
    expect(user!.renameCount).toBe(1);

    const audit = await prisma.economyMutation.findFirst({
      where: { userId: NAMER_UID, kind: 'IDENTITY_RENAME' },
    });
    expect(audit).not.toBeNull();
  });

  it('küfürlü isim 400 USERNAME_NOT_ALLOWED (TR listesi ayraç arkasında da yakalar)', async () => {
    const res = await postClaim(NAMER_UID, NAMER_EMAIL, 'xx_amk_xx');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('USERNAME_NOT_ALLOWED');
  });

  it('bot_ öneki rezervedir: 400 USERNAME_RESERVED', async () => {
    const res = await postClaim(NAMER_UID, NAMER_EMAIL, 'bot_reader');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('USERNAME_RESERVED');
  });

  it('kural ortaktır: harfle başlamayan isim 400 (usernameSchema — tören kendi kuralını uydurmaz)', async () => {
    const res = await postClaim(NAMER_UID, NAMER_EMAIL, '1player');
    expect(res.status).toBe(400);
  });

  it('alınmış isim 409 USERNAME_TAKEN (savunma DB kısıtıdır, ön-kontrol değil)', async () => {
    const res = await postClaim(TAKER_UID, TAKER_EMAIL, 'ceremony_named_2');
    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).toContain('USERNAME_TAKEN');
  });
});
