import redisClient from '../../src/core/config/redis';
import request from 'supertest';
import { getPreVerifiedKey, getResetTokenKey, getVerificationKey } from '../../src/utils/redisKey';
import app from '../../src/app';
import { resetDatabase } from '../utils/resetDatabase';
import { getCache } from '../../src/core/services/redis.service';
import { authSeed } from './seed/auth.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';

const TEST_EMAIL = 'emailverifyuser@cryptohighway.com';
const TEST_USERNAME = 'emailverifyuser';

describe('Auth Flow test', () => {
  beforeAll(async () => {
    await resetDatabase();
    await authSeed();
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }
  }, 60000);

  afterAll(async () => {
    await redisClient.close();
  });

  // ─── POST /auth/verifications ───────────────────────────────────────────────

  describe('POST /auth/verifications', () => {
    it('happy path: should send verification code and store in redis', async () => {
      const redisKey = getVerificationKey(TEST_EMAIL);
      const response = await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });

      expect(response.status).toBe(200);
      expect(response.body.message).toBeDefined();

      const code = await getCache<string>(redisKey);
      expect(code).toBeDefined();
      expect(code).toHaveLength(4);
    });

    it('negative path: should return 400 for invalid email format', async () => {
      const response = await request(app)
        .post('/auth/verifications')
        .send({ email: 'not-an-email' });
      expect(response.status).toBe(400);
    });

    it('negative path: should return 400 when email is missing', async () => {
      const response = await request(app).post('/auth/verifications').send({});
      expect(response.status).toBe(400);
    });
  });

  // ─── POST /auth/check-email ─────────────────────────────────────────────────

  describe('POST /auth/check-email', () => {
    it('happy path: should return exists=true for seeded email', async () => {
      const res = await request(app).post('/auth/check-email').send({ email: TEST_EMAIL });
      expect(res.status).toBe(200);
      expect(res.body.data.exists).toBe(true);
    });

    it('happy path: should return exists=false for unknown email', async () => {
      const res = await request(app)
        .post('/auth/check-email')
        .send({ email: 'nonexistent@example.com' });
      expect(res.status).toBe(200);
      expect(res.body.data.exists).toBe(false);
    });

    it('negative path: should return 400 for invalid email', async () => {
      const res = await request(app).post('/auth/check-email').send({ email: 'not-an-email' });
      expect(res.status).toBe(400);
    });
  });

  // ─── POST /auth/check-username ──────────────────────────────────────────────

  describe('POST /auth/check-username', () => {
    it('happy path: should return exists=true for seeded username', async () => {
      const res = await request(app)
        .post('/auth/check-username')
        .send({ username: TEST_USERNAME });
      expect(res.status).toBe(200);
      expect(res.body.data.exists).toBe(true);
    });

    it('happy path: should return exists=false for unknown username', async () => {
      const res = await request(app)
        .post('/auth/check-username')
        .send({ username: 'nonexistentuser999' });
      expect(res.status).toBe(200);
      expect(res.body.data.exists).toBe(false);
    });

    it('negative path: should return 400 for username too short', async () => {
      const res = await request(app).post('/auth/check-username').send({ username: 'ab' });
      expect(res.status).toBe(400);
    });
  });

  // ─── POST /auth/check-user-existence ────────────────────────────────────────

  describe('POST /auth/check-user-existence', () => {
    it('happy path: should return exists=true for seeded email', async () => {
      const res = await request(app)
        .post('/auth/check-user-existence')
        .send({ email: TEST_EMAIL });
      expect(res.status).toBe(200);
      expect(res.body.data.exists).toBe(true);
    });

    it('happy path: should return exists=false for unknown email', async () => {
      const res = await request(app)
        .post('/auth/check-user-existence')
        .send({ email: 'nobody@example.com' });
      expect(res.status).toBe(200);
      expect(res.body.data.exists).toBe(false);
    });

    it('negative path: should return 400 for invalid email', async () => {
      const res = await request(app)
        .post('/auth/check-user-existence')
        .send({ email: 'invalid' });
      expect(res.status).toBe(400);
    });
  });

  // ─── POST /auth/verifications/confirm - signup ──────────────────────────────

  describe('POST /auth/verifications/confirm (type: signup)', () => {
    it('happy path: should confirm signup verification code', async () => {
      const redisKey = getVerificationKey(TEST_EMAIL);
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });

      const code = await getCache<string>(redisKey);
      const response = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code, type: 'signup' });

      expect(response.status).toBe(200);
      expect(response.body.message).toMatch(/successfull/);

      const redisCode = await getCache<string>(redisKey);
      expect(redisCode).toBeNull();
    });

    it('negative path: should return 400 for wrong verification code', async () => {
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });
      const response = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code: '0000', type: 'signup' });
      expect(response.status).toBe(400);
    });

    it('negative path: should return 400 for missing type', async () => {
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });
      const code = await getCache<string>(getVerificationKey(TEST_EMAIL));
      const response = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code });
      expect(response.status).toBe(400);
    });
  });

  // ─── POST /auth/verifications/confirm - pre-verify ──────────────────────────

  describe('POST /auth/verifications/confirm (type: pre-verify)', () => {
    it('happy path: should pre-verify email and cache the result', async () => {
      const redisKey = getVerificationKey(TEST_EMAIL);
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });

      const code = await getCache<string>(redisKey);
      const response = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code, type: 'pre-verify' });

      expect(response.status).toBe(200);
      expect(response.body.message).toBeDefined();

      const verificationCode = await getCache<string>(redisKey);
      expect(verificationCode).toBeNull();

      const preVerified = await getCache<string>(getPreVerifiedKey(TEST_EMAIL));
      expect(preVerified).toBe('true');
    });
  });

  // ─── E-POSTA YAZIMI (2026-08-05 canlı kayıt kilidi) ─────────────────────────
  //
  // Kod GÖNDERİLİRKEN kullanıcının yazdığı hâl, ONAYLANIRKEN küçük harfli hâl
  // geliyordu. Anahtar e-postadan birebir kurulduğu için kod ASLA bulunamıyor
  // ve e-postasında tek bir büyük harf olan hiç kimse kayıt olamıyordu.
  // Aşağıdaki üç test tam da o yazım farkını taklit eder.
  describe('e-posta yazımı huniyi kırmamalı', () => {
    const MIXED_CASE = 'EmailVerifyUser@CryptoHighway.com';
    const LOWER = MIXED_CASE.toLowerCase();

    it('büyük harfle istenen kod, küçük harfle onaylanabilmeli', async () => {
      await request(app).post('/auth/verifications').send({ email: MIXED_CASE });

      // Kod, YAZIMDAN BAĞIMSIZ tek bir anahtar altında durmalı.
      const code = await getCache<string>(getVerificationKey(LOWER));
      expect(code).toHaveLength(4);

      const response = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: LOWER, code, type: 'pre-verify' });

      expect(response.status).toBe(200);
    });

    it('pre-verified işareti yazımdan bağımsız okunmalı', async () => {
      await request(app).post('/auth/verifications').send({ email: LOWER });
      const code = await getCache<string>(getVerificationKey(LOWER));

      // Karışık yazımla onayla…
      const response = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: MIXED_CASE, code, type: 'pre-verify' });
      expect(response.status).toBe(200);

      // …küçük harfli anahtardan okunabilmeli (POST /users Firebase jetonundaki
      // e-postayı kullanır ve Firebase her zaman küçük harf döner).
      const preVerified = await getCache<string>(getPreVerifiedKey(LOWER));
      expect(preVerified).toBe('true');
    });

    it('reset token anahtarı da yazımdan bağımsız olmalı', async () => {
      await request(app).post('/auth/verifications').send({ email: MIXED_CASE });
      const code = await getCache<string>(getVerificationKey(LOWER));

      const confirmRes = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: LOWER, code, type: 'reset-password' });

      expect(confirmRes.status).toBe(200);
      expect(confirmRes.body.resetToken).toBeDefined();

      const storedByMixedCase = await getCache<string>(getResetTokenKey(MIXED_CASE));
      expect(storedByMixedCase).toBeDefined();
      expect(storedByMixedCase).not.toBeNull();
    });
  });

  // ─── reset-password flow ─────────────────────────────────────────────────────

  describe('reset password flow', () => {
    it('happy path: should confirm code, get reset token, and reset password', async () => {
      const redisKey = getVerificationKey(TEST_EMAIL);
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });

      const code = await getCache<string>(redisKey);
      const confirmRes = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code, type: 'reset-password' });

      expect(confirmRes.status).toBe(200);
      expect(confirmRes.body.resetToken).toBeDefined();

      const resetPasswordData = {
        email: TEST_EMAIL,
        password: 'Resetpassword1234!',
        resetToken: confirmRes.body.resetToken,
      };

      const resetPasswordRes = await request(app)
        .post('/auth/reset-password')
        .send(resetPasswordData);
      expect(resetPasswordRes.status).toBe(204);

      const user = await signInTestUser(resetPasswordData.email, resetPasswordData.password);
      expect(user).toBeDefined();
      expect(user.idToken).toBeDefined();
      expect(user.localId).toBeDefined();

      const redisCode = await getCache<string>(getResetTokenKey(TEST_EMAIL));
      expect(redisCode).toBeNull();
    }, 50000);

    it('negative path: should return 400 for invalid reset token', async () => {
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });
      const code = await getCache<string>(getVerificationKey(TEST_EMAIL));
      await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code, type: 'reset-password' });

      const res = await request(app).post('/auth/reset-password').send({
        email: TEST_EMAIL,
        password: 'Resetpassword1234!',
        resetToken: 'invalid-token',
      });
      expect(res.status).toBe(400);
    });

    it('negative path: should return 404 when reset token not found', async () => {
      const res = await request(app).post('/auth/reset-password').send({
        email: 'nobody@example.com',
        password: 'Resetpassword1234!',
        resetToken: 'nonexistent-token',
      });
      expect(res.status).toBe(404);
    });

    it('negative path: should return 400 for invalid password format', async () => {
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });
      const code = await getCache<string>(getVerificationKey(TEST_EMAIL));
      const confirmRes = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code, type: 'reset-password' });

      const res = await request(app).post('/auth/reset-password').send({
        email: TEST_EMAIL,
        password: 'weak',
        resetToken: confirmRes.body.resetToken,
      });
      expect(res.status).toBe(400);
    });
  });
});
