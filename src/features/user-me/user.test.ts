import request from 'supertest';
import app from '../../app';
import prisma from '../../core/config/db';

const createUser = {
  platform: 'IOS',
  avatarUrl: 'https://example.com/avatar.png',
  username: 'testuser_' + Math.floor(Math.random() * 10000),
};

const createInvalidUser = {
  platform: 'TOASTER',
  avatarUrl: 'deneme',
  username: '1',
};

const updatedAvatar = 'https://example.com/new-avatar.png';

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /users/me', () => {
  it('should create user with valid token', async () => {
    const res = await request(app)
      .post('/users/me')
      .set('Authorization', `Bearer ${global.TEST_ID_TOKEN}`)
      .send(createUser);

    console.log(res.body);

    expect(res.status).toBe(201);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe(global.TEST_USER_EMAIL);
    expect(res.body.user.id).toBe(global.TEST_USER_UID);
    expect(res.body.user.platform).toBe(createUser.platform);
    expect(res.body.user.provider).toBeDefined();
    expect(res.body.user.avatarUrl).toBe(createUser.avatarUrl);
    expect(res.body.user.username).toBe(createUser.username);
    expect(res.body.user.lastLoginAt).toBeDefined();
  });

  it('should fail if token missing', async () => {
    const res = await request(app).post('/users/me').send(createUser);

    expect(res.status).toBe(401);
  });

  it('should fail if token is invalid', async () => {
    const res = await request(app)
      .post('/users/me')
      .set('Authorization', 'Bearer fake.invalid.token')
      .send(createUser);

    expect([400, 401]).toContain(res.status);
  });

  it('should fail if user is invalid', async () => {
    const res = await request(app)
      .post('/users/me')
      .set('Authorization', `Bearer ${global.TEST_ID_TOKEN}`)
      .send(createInvalidUser);

    expect(res.status).toBe(400);
    // Üç farklı validasyon mesajının da dönmesini bekliyoruz:
    expect(res.body.message).toMatch(/Invalid enum value/i); // platform
    expect(res.body.message).toMatch(/must start with a letter/i); // username
    expect(res.body.message).toMatch(/Invalid url/i); // avatarUrl
  });

  it('should fail on duplicate user', async () => {
    // Aynı kullanıcıyla bir daha oluşturmayı dene
    const res = await request(app)
      .post('/users/me')
      .set('Authorization', `Bearer ${global.TEST_ID_TOKEN}`)
      .send(createUser);

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });

  it('should fail on duplicate username', async () => {
    const res = await request(app)
      .post('/users/me')
      .set('Authorization', `Bearer ${global.TEST_ID_TOKEN_2}`)
      .send(createUser);

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });
});

describe('GET /users/me', () => {
  it('should return auth users with valid token', async () => {
    const before = Date.now();
    const res = await request(app)
      .get('/users/me')
      .set('Authorization', `Bearer ${global.TEST_ID_TOKEN}`);

    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe(global.TEST_USER_EMAIL);
    expect(res.body.user.id).toBe(global.TEST_USER_UID);
    const lastLoginAt = new Date(res.body.user.lastLoginAt).getTime();
    const after = Date.now();

    // 0-5 sn arası bir fark kabul edilebilir
    expect(lastLoginAt).toBeGreaterThanOrEqual(before);
    expect(lastLoginAt).toBeLessThanOrEqual(after + 2000); // network gecikmesi için +2sn esneklik
  });

  it('should return 401 if auth token is missing', async () => {
    const res = await request(app).get('/users/me');

    expect(res.status).toBe(401);
  });
});

describe('PUT /users/me', () => {
  it('shoulr update user avatar with valid token and valid data', async () => {
    const res = await request(app)
      .put('/users/me')
      .set('Authorization', `Bearer ${global.TEST_ID_TOKEN}`)
      .send({ avatarUrl: updatedAvatar });

    expect(res.status).toBe(201);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.avatarUrl).toBe(updatedAvatar);
    expect(res.body.user.id).toBe(global.TEST_USER_UID);
  });

  it('should return 400 if avatarUrl is invalid', async () => {
    const res = await request(app)
      .put('/users/me')
      .set('Authorization', `Bearer ${global.TEST_ID_TOKEN}`)
      .send({ avatarUrl: 'not-a-valid-url' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Invalid url/i);
  });

  it('should return 401 if auth token is missing', async () => {
    const res = await request(app).put('/users/me').send({ avatarUrl: updatedAvatar });

    expect(res.status).toBe(401);
  });

  it('should return 404 if user is not found in DB', async () => {
    // Kullanıcıyı sil
    await prisma.user.deleteMany({
      where: { id: global.TEST_USER_UID },
    });

    const res = await request(app)
      .put('/users/me')
      .set('Authorization', `Bearer ${global.TEST_ID_TOKEN}`)
      .send({ avatarUrl: updatedAvatar });

    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/User not found/i);
  });
});
