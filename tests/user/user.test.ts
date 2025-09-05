import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { userSeed } from './seed/user.start';
import { createTestUser, signInTestUser } from '../../src/utils/firebaseRestApi';
import { resetDatabase } from '../utils/resetDatabase';

type TestUser = {
  idToken: string;
  localId: string;
};

const users: Record<string, TestUser> = {};

const createdUser = {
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
  await resetDatabase();
  await createTestUser('createuser@cryptohighway.com', 'Test1234!');
  await createTestUser('createuser2@cryptohighway.com', 'Test1234!');
  await createTestUser('getuser2@cryptohighway.com', 'Test1234!');
  await userSeed();

  const userEmails = [
    'createuser@cryptohighway.com',
    'createuser2@cryptohighway.com',
    'getuser@cryptohighway.com',
    'getuser2@cryptohighway.com',
    'updateuser@cryptohighway.com',
    'deleteuser@cryptohighway.com',
  ];

  await Promise.all(
    userEmails.map(async email => {
      try {
        const user = await signInTestUser(email, 'Test1234!');
        users[email] = user; // { idToken, localId }
      } catch (err) {
        // Bazı kullanıcı henüz yoksa sessizce geç
        // (ya da loglamak istersen logla)
      }
    }),
  );
}, 60000);

describe('POST /users', () => {
  it.only('should create user with valid token', async () => {
    const user = users['createuser@cryptohighway.com'];

    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdUser);

    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe('createuser@cryptohighway.com');
    expect(res.body.user.id).toBe(user.localId);
    expect(res.body.user.platform).toBe(createdUser.platform);
    expect(res.body.user.provider).toBeDefined();
    expect(res.body.user.identities).toBeDefined();
    expect(res.body.user.avatarUrl).toBe(createdUser.avatarUrl);
    expect(res.body.user.username).toBe(createdUser.username);
    expect(res.body.user.lastLoginAt).toBeDefined();
  });

  it('should fail if token missing', async () => {
    const res = await request(app).post('/users').send(createdUser);
    console.log(res.body);
    expect(res.status).toBe(401);
  });

  it('should fail if token is invalid', async () => {
    const res = await request(app)
      .post('/users')
      .set('Authorization', 'Bearer fake.invalid.token')
      .send(createdUser);
    console.log(res.body);
    expect([400, 401]).toContain(res.status);
  });

  it('should fail if user is invalid', async () => {
    const user = users['createuser@cryptohighway.com'];
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createInvalidUser);

    console.log(res.body);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Invalid enum value/i);
    expect(res.body.message).toMatch(/must start with a letter/i);
    expect(res.body.message).toMatch(/Invalid url/i);
  });

  it('should fail on duplicate user', async () => {
    const user = users['createuser@cryptohighway.com'];
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdUser);
    console.log(res.body);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });

  it('should fail on duplicate username', async () => {
    const user = users['createuser2@cryptohighway.com'];
    const res = await request(app)
      .post('/users')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdUser);
    console.log(res.body);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already exists/i);
  });
});

describe('GET /users/:id', () => {
  it('should return auth users with valid token', async () => {
    const user = users['getuser@cryptohighway.com'];
    const before = Date.now();
    const res = await request(app)
      .get(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log(res.body);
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
    const user = users['getuser@cryptohighway.com'];
    const res = await request(app).get(`/users/${user.localId}`);
    console.log(res.body);
    expect(res.status).toBe(401);
  });

  it('should return 404 if user not found', async () => {
    const user = users['getuser2@cryptohighway.com'];
    const res = await request(app)
      .get(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log(res.body);
    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/not found/i);
  });
});

describe('PUT /users', () => {
  it('should update user avatar with valid token and valid data', async () => {
    const user = users['updateuser@cryptohighway.com'];
    const res = await request(app)
      .put(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ avatarUrl: updatedAvatar });
    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.avatarUrl).toBe(updatedAvatar);
    expect(res.body.user.id).toBe(user.localId);
  });

  it('should return 400 if updated data is invalid', async () => {
    const user = users['updateuser@cryptohighway.com'];
    const res = await request(app)
      .put(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ avatarUrl: 'not-a-valid-url' });
    console.log(res.body);
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/Invalid url/i);
  });

  it('should return 401 if auth token is missing', async () => {
    const res = await request(app).put('/users').send({ avatarUrl: updatedAvatar });
    console.log(res.body);
    expect(res.status).toBe(401);
  });

  it('should return 404 if user is not found in DB', async () => {
    const user = users['updateuser@cryptohighway.com'];
    await prisma.user.deleteMany({
      where: { id: user.localId },
    });
    const res = await request(app)
      .put(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ avatarUrl: updatedAvatar });
    console.log(res.body);
    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/User not found/i);
  });
});

describe('DELETE /users', () => {
  it('should delete user and confirm deletion with GET', async () => {
    const user = users['deleteuser@cryptohighway.com'];
    const getBefore = await request(app)
      .get(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log('GetBeforeDelete -> ', getBefore.body);
    expect(getBefore.status).toBe(200);
    expect(getBefore.body.user).toBeDefined();
    expect(getBefore.body.user.id).toBe(user.localId);

    const del = await request(app).delete('/users').set('Authorization', `Bearer ${user.idToken}`);
    console.log('Delete -> ', del.body);
    expect(del.status).toBe(204);

    const getAfter = await request(app)
      .get('/users')
      .set('Authorization', `Bearer ${user.idToken}`);

    console.log('GetAfterDelete -> ', getAfter.body);
    expect(getAfter.status).toBe(404);
    expect(getAfter.body.message).toMatch(/User not found/i);
  });

  it('should return 404 if user not found', async () => {
    const user = users['deleteuser@cryptohighway.com'];
    const res = await request(app)
      .delete(`/users/${user.localId}`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log(res.body);
    expect(res.status).toBe(404);
    expect(res.body.message).toMatch(/User not found/i);
  });
});

describe('GET /users/:id/items', () => {
  it('shoult get user items and return 200', async () => {
    const user = users['getuser@cryptohighway.com'];

    const res = await request(app)
      .get(`/users/${user.localId}/items`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log(res.body);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });
});

describe('GET /users/:id/wallet', () => {
  it('shoult get user wallet and return 200', async () => {
    const user = users['getuser@cryptohighway.com'];

    const res = await request(app)
      .get(`/users/${user.localId}/wallet`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log(res.body);
    expect(res.status).toBe(200);
    expect(res.body).toBeDefined();
  });
});
