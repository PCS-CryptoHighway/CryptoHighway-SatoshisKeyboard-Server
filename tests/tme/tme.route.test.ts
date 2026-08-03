/**
 * TRUE MIND (TME) FAZ 1a-ii — `GET /tme/home` mount testi.
 *
 * Belge §10 (Endpoint'ler) + §11 FAZ 1a-ii madde 1-2.
 *
 * Pinlenen değişmezler:
 *   - Route AUTH ARKASINDA (token yoksa 401).
 *   - `TME_ENABLED` kapalıyken `available:false` ve HİÇBİR SATIR yaratılmaz.
 *   - Flag açıkken bile hareket etmemiş oyuncuya satır yazılmaz — çapa YALNIZ
 *     ilk MOVEMENT'te donar ("THE PLAN BEGINS TODAY").
 *   - YAZMA UCU YOKTUR: `POST /tme/hold` 404'tür (kalıcı yasak).
 */

import request from 'supertest';
import app from '../helpers/app';
import { bearerToken, signInAs } from '../helpers/auth';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { tickTme } from '../../src/features/tme/tme.service';
import { resetDatabase } from '../utils/resetDatabase';

const USER_ID = 'tmeroute0001';
const EMAIL = 'tmeroute0001@cryptohighway.com';

async function setTmeFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'TME_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'TME_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

let token: string;

beforeAll(async () => {
  await resetDatabase();
  await prisma.user.create({
    data: {
      id: USER_ID,
      username: USER_ID,
      email: EMAIL,
      name: 'TME Route',
      identities: { email: [EMAIL] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  const session = await signInAs(EMAIL);
  token = session.idToken;
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

describe('GET /tme/home', () => {
  it('token olmadan 401 — route auth arkasında mount edilmiş', async () => {
    const res = await request(app).get('/tme/home');
    expect(res.status).toBe(401);
  });

  it('TME_ENABLED KAPALI → available:false ve SIFIR satır', async () => {
    await setTmeFlag(false);
    const res = await request(app).get('/tme/home').set('Authorization', bearerToken(token));

    expect(res.status).toBe(200);
    expect(res.body.data.available).toBe(false);
    expect(await prisma.tmeState.count()).toBe(0);
    expect(await prisma.tmeDay.count()).toBe(0);
  });

  it('flag AÇIK ama hiç hareket yok → available:true, yine SIFIR satır (çapa donmaz)', async () => {
    await setTmeFlag(true);
    const res = await request(app).get('/tme/home').set('Authorization', bearerToken(token));

    expect(res.status).toBe(200);
    expect(res.body.data.available).toBe(true);
    expect(res.body.data.state.streakDays).toBe(1); // taban 1 — 0 glifi yok
    expect(res.body.data.today.planVolume).toBeGreaterThan(0);
    expect(await prisma.tmeState.count()).toBe(0);
  });

  it('ilk MOVEMENT sonrası ev bugünün defterini döner', async () => {
    await tickTme(USER_ID, 'OMEGATSU_COMPLETE');
    const res = await request(app).get('/tme/home').set('Authorization', bearerToken(token));

    expect(res.status).toBe(200);
    expect(res.body.data.available).toBe(true);
    expect(res.body.data.today.movements).toBe(1);
    expect(res.body.data.league.index).toBeGreaterThanOrEqual(1);
    expect(await prisma.tmeState.count()).toBe(1);
  });

  it('YAZMA UCU YOK: POST /tme/hold 404', async () => {
    const res = await request(app)
      .post('/tme/hold')
      .set('Authorization', bearerToken(token))
      .send({});
    expect(res.status).toBe(404);
  });
});
