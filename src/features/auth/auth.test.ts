import redisClient from '../../core/config/redis';
import request from 'supertest';
import { getVerificationKey } from '../../utils/redisKey';
import app from '../../app';
import prisma from '../../core/config/db';

describe('Auth Flow Test', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }
    const createWithAuth = async (key: string, userData: object) => {
      const user = global.testUsers[key];
      const res = await request(app)
        .post('/users/me')
        .set('Authorization', `Bearer ${user.idToken}`)
        .send(userData);

      if (res.status !== 201) {
        throw new Error(`Failed to create user for ${key}: ${res.status} - ${res.body.message}`);
      }
    };
    const user = global.testUsers['emailVerifyUser'];
    const redisKey = getVerificationKey(user.email);

    await createWithAuth('emailVerifyUser', {
      platform: 'IOS',
      avatarUrl: 'https://example.com/get-user.png',
      username: 'verifyUser_' + Math.floor(Math.random() * 10000),
    });
    await redisClient.del(redisKey);
  });

  afterAll(async () => {
    await redisClient.close();
  });

  it('should send verification code via email and store in redis', async () => {
    const user = global.testUsers['emailVerifyUser'];
    const redisKey = getVerificationKey(user.email);
    const response = await request(app).post('/auth/verifications').send({ email: user.email });

    expect(response.status).toBe(200);
    expect(response.body.message).toBeDefined();

    const code = await redisClient.get(redisKey);

    expect(code).toBeDefined();
    expect(code).toHaveLength(6);
  });

  it('should confirm verification code and update user as verified', async () => {
    const user = global.testUsers['emailVerifyUser'];
    const redisKey = getVerificationKey(user.email);
    await request(app).post('/auth/verifications').send({ email: user.email });

    const code = await redisClient.get(redisKey);

    const response = await request(app)
      .post(`/auth/verifications/confirm`)
      .send({ email: user.email, code });

    expect(response.status).toBe(200);
    expect(response.body.message).toMatch(/successfull/);

    const verifiedUser = await prisma.user.findUnique({
      where: {
        email: user.email,
      },
    });

    expect(verifiedUser?.isVerified).toBe(true);

    const redisCode = await redisClient.get(redisKey);
    expect(redisCode).toBeNull();
  });
});
