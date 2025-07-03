import request from 'supertest';
import app from '../../app';
import prisma from '../../core/config/db';

const platformValid = 'ANDROID';
const platformInvalid = 'TOASTER';

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /users', () => {
  it('should create user with valid token', async () => {
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${global.TEST_ID_TOKEN}`)
      .send({ platform: platformValid });

    expect(res.status).toBe(201);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe(global.TEST_USER_EMAIL);
    expect(res.body.user.id).toBe(global.TEST_USER_UID);
    expect(res.body.user.platform).toBe(platformValid);
    expect(res.body.user.provider).toBeDefined();
  });

  it('should fail if token missing', async () => {
    const res = await request(app).post('/users').send({ platform: platformValid });

    expect(res.status).toBe(401);
  });

  it('should fail if token is invalid', async () => {
    const res = await request(app)
      .post('/users')
      .set('Authorization', 'Bearer fake.invalid.token')
      .send({ platform: platformValid });

    expect([400, 401]).toContain(res.status);
  });

  it('should fail if platform is missing', async () => {
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${global.TEST_ID_TOKEN}`)
      .send({}); // platform yok

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/platform is required/i);
  });

  it('should fail if platform is invalid', async () => {
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${global.TEST_ID_TOKEN}`)
      .send({ platform: platformInvalid });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Invalid enum value/i);
  });

  it('should fail on duplicate user', async () => {
    // Aynı kullanıcıyla bir daha oluşturmayı dene
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${global.TEST_ID_TOKEN}`)
      .send({ platform: platformValid });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });
});
