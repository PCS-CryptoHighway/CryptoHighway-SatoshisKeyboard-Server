import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { userSeed } from './seed/user.seed';
import { createTestUser, signInTestUser } from '../../src/utils/firebaseRestApi';

const createUser = {
  platform: 'IOS',
  avatarUrl: 'https://example.com/avatar.png',
  username: 'createuser_' + Math.floor(Math.random() * 10000),
};

const createInvalidUser = {
  platform: 'TOASTER',
  avatarUrl: 'deneme',
  username: '1',
};

const updatedAvatar = 'https://example.com/new-avatar.png';

beforeAll(async () => {
  await createTestUser('createuser@cryptohighway.com', 'Test1234!');
  await createTestUser('createuser2@cryptohighway.com', 'Test1234!');
  await createTestUser('getuser@cryptohighway.com', 'Test1234!');
  await createTestUser('getuser2@cryptohighway.com', 'Test1234!');
  await createTestUser('deleteuser@cryptohighway.com', 'Test1234!');
  await createTestUser('updateuser@cryptohighway.com', 'Test1234!');
  await userSeed();
});

describe('POST /users/me', () => {
  it('should create user with valid token', async () => {
    const user = await signInTestUser('createuser@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .post('/users/me')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createUser);

    expect(res.status).toBe(201);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe('createuser@cryptohighway.com');
    expect(res.body.user.id).toBe(user.localId);
    expect(res.body.user.platform).toBe(createUser.platform);
    expect(res.body.user.provider).toBeDefined();
    expect(res.body.user.identities).toBeDefined();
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
    const user = await signInTestUser('createuser@cryptohighway.com', 'Test1234!');
    const res = await request(app)
      .post('/users/me')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createInvalidUser);

    expect(res.status).toBe(400);

    expect(res.body.message).toMatch(/Invalid enum value/i);
    expect(res.body.message).toMatch(/must start with a letter/i);
    expect(res.body.message).toMatch(/Invalid url/i);
  });

  it('should fail on duplicate user', async () => {
    const user = await signInTestUser('createuser@cryptohighway.com', 'Test1234!');
    const res = await request(app)
      .post('/users/me')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createUser);

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });

  it('should fail on duplicate username', async () => {
    const user = await signInTestUser('createuser2@cryptohighway.com', 'Test1234!');
    const res = await request(app)
      .post('/users/me')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createUser);

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });
});

describe('GET /users/me', () => {
  it('should return auth users with valid token', async () => {
    const user = await signInTestUser('getuser@cryptohighway.com', 'Test1234!');
    const before = Date.now();
    const res = await request(app).get('/users/me').set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe('getuser@cryptohighway.com');
    expect(res.body.user.id).toBe(user.localId);
    const lastLoginAt = new Date(res.body.user.lastLoginAt).getTime();
    const after = Date.now();

    expect(lastLoginAt).toBeGreaterThanOrEqual(before);
    expect(lastLoginAt).toBeLessThanOrEqual(after + 2000); // network gecikmesi için +2sn esneklik
  });

  it('should return 401 if auth token is missing', async () => {
    const res = await request(app).get('/users/me');

    expect(res.status).toBe(401);
  });

  it('should return 404 if user not found', async () => {
    const user = await signInTestUser('getuser2@cryptohighway.com', 'Test1234!');
    const res = await request(app).get('/users/me').set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/not found/i);
  });
});

describe('PUT /users/me', () => {
  it('should update user avatar with valid token and valid data', async () => {
    const user = await signInTestUser('updateuser@cryptohighway.com', 'Test1234!');
    const res = await request(app)
      .put('/users/me')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ avatarUrl: updatedAvatar });

    expect(res.status).toBe(201);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.avatarUrl).toBe(updatedAvatar);
    expect(res.body.user.id).toBe(user.localId);
  });

  it('should return 400 if updated data is invalid', async () => {
    const user = await signInTestUser('updateuser@cryptohighway.com', 'Test1234!');
    const res = await request(app)
      .put('/users/me')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ avatarUrl: 'not-a-valid-url' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Invalid url/i);
  });

  it('should return 401 if auth token is missing', async () => {
    const res = await request(app).put('/users/me').send({ avatarUrl: updatedAvatar });

    expect(res.status).toBe(401);
  });

  it('should return 404 if user is not found in DB', async () => {
    const user = await signInTestUser('updateuser@cryptohighway.com', 'Test1234!');
    await prisma.user.deleteMany({
      where: { id: user.localId },
    });

    const res = await request(app)
      .put('/users/me')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ avatarUrl: updatedAvatar });

    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/User not found/i);
  });
});

describe('DELETE /users/me', () => {
  it('should delete user and confirm deletion with GET', async () => {
    const user = await signInTestUser('deleteuser@cryptohighway.com', 'Test1234!');
    const getBefore = await request(app)
      .get('/users/me')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(getBefore.status).toBe(200);
    expect(getBefore.body.user).toBeDefined();
    expect(getBefore.body.user.id).toBe(user.localId);

    const del = await request(app)
      .delete('/users/me')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(del.status).toBe(200);

    // 3. Tekrar GET yap → 404 beklenmeli
    const getAfter = await request(app)
      .get('/users/me')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(getAfter.status).toBe(404);
    expect(getAfter.body.message).toMatch(/User not found/i);
  });

  it('should return 404 if user not found', async () => {
    const user = await signInTestUser('deleteuser@cryptohighway.com', 'Test1234!');
    const res = await request(app)
      .delete('/users/me')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/User not found/i);
  });
});
