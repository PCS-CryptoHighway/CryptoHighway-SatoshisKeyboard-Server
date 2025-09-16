import redisClient from '../../src/core/config/redis';
import request from 'supertest';
import { getResetTokenKey, getVerificationKey } from '../../src/utils/redisKey';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { getCache } from '../../src/core/services/redis.service';
import { authSeed } from './seed/auth.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';

describe('Auth Flow Test', () => {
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

  it('should send verification code via email and store in redis', async () => {
    const email = 'emailverifyuser@cryptohighway.com';
    const redisKey = getVerificationKey(email);
    const response = await request(app).post('/auth/verifications').send({ email });

    expect(response.status).toBe(200);
    expect(response.body.message).toBeDefined();

    const code = await getCache<string>(redisKey);
    expect(code).toBeDefined();
    expect(code).toHaveLength(4);
  });

  it.only('should checkEmail and return exists with email', async () => {
    const existsEmail = 'yusufsonmez951@gmail.com';
    const notExistsEmail = 'deneme@gmail.com';

    const existsRes = await request(app).post('/auth/check-email').send({ email: existsEmail });
    expect(existsRes.status).toBe(200);
    expect(existsRes.body.exists).toBe(true);

    const notExistsRes = await request(app)
      .post('/auth/check-email')
      .send({ email: notExistsEmail });
    expect(notExistsRes.status).toBe(200);
    expect(notExistsRes.body.exists).toBe(false);
  });

  it('should confirm verification code and update user as verified', async () => {
    const email = 'emailverifyuser@cryptohighway.com';
    const redisKey = getVerificationKey(email);
    await request(app).post('/auth/verifications').send({ email });

    const code = await getCache<string>(redisKey);
    const response = await request(app)
      .post(`/auth/verifications/confirm`)
      .send({ email, code, type: 'signup' });

    expect(response.status).toBe(200);
    expect(response.body.message).toMatch(/successfull/);

    const verifiedUser = await prisma.user.findUnique({
      where: {
        email,
      },
    });

    expect(verifiedUser?.isVerified).toBe(true);

    const redisCode = await getCache<string>(redisKey);
    expect(redisCode).toBeNull();
  });

  it('should confirm verification code and reset user password', async () => {
    const email = 'emailverifyuser@cryptohighway.com';
    const redisKey = getVerificationKey(email);
    await request(app).post('/auth/verifications').send({ email });

    const code = await getCache<string>(redisKey);
    const response = await request(app)
      .post(`/auth/verifications/confirm`)
      .send({ email, code, type: 'reset-password' });

    expect(response.status).toBe(200);
    expect(response.body.resetToken).toBeDefined();

    const resetPasswordData = {
      email,
      password: 'Resetpassword1234!',
      resetToken: response.body.resetToken,
    };

    const resetPasswordRes = await request(app)
      .post(`/auth/reset-password`)
      .send(resetPasswordData);

    expect(resetPasswordRes.status).toBe(204);
    const user = await signInTestUser(resetPasswordData.email, resetPasswordData.password);
    expect(user).toBeDefined();
    expect(user.idToken).toBeDefined();
    expect(user.localId).toBeDefined();
    const redisCode = await getCache<string>(getResetTokenKey(email));
    expect(redisCode).toBeNull();
  }, 50000);
});
