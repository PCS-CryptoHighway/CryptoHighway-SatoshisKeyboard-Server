import redisClient from '../../src/core/config/redis';
import request from 'supertest';
import { getVerificationKey } from '../../src/utils/redisKey';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';

describe('Auth Flow Test', () => {
  beforeAll(async () => {
    await resetDatabase();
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

    const code = await redisClient.get(redisKey);

    expect(code).toBeDefined();
    expect(code).toHaveLength(6);
  });

  it('should confirm verification code and update user as verified', async () => {
    const email = 'emailverifyuser@cryptohighway.com';
    const redisKey = getVerificationKey(email);
    await request(app).post('/auth/verifications').send({ email });

    const code = await redisClient.get(redisKey);

    const response = await request(app).post(`/auth/verifications/confirm`).send({ email, code });

    expect(response.status).toBe(200);
    expect(response.body.message).toMatch(/successfull/);

    const verifiedUser = await prisma.user.findUnique({
      where: {
        email,
      },
    });

    expect(verifiedUser?.isVerified).toBe(true);

    const redisCode = await redisClient.get(redisKey);
    expect(redisCode).toBeNull();
  });
});
