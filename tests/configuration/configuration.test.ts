import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { configurationSeed } from './seed/configuration.start';
import request from 'supertest';

let adminUser: {
  idToken: string;
  localId: string;
};
let user: {
  idToken: string;
  localId: string;
};
const createConfiguration = {
  key: 'caravan.rotation',
  data: {
    DAILY: { startHour: 7, durationDays: 1 },
    WEEKLY: { startHour: 7, durationDays: 7 },
  },
};

const createConfiguration2 = {
  key: 'configuration.update',
  data: {
    update: true,
  },
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await configurationSeed();

  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

describe('POST /configuration', () => {
  test('shouldnt create caravan.rotation configuration if data is invalid and return 400', async () => {
    const user = adminUser;

    const result = await request(app)
      .post('/configurations')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({
        key: 'caravan.rotation',
        data: {
          INVALID_DAILY: { startHour: 7, durationDays: 1 },
          INVALID_WEEKLY: { startHour: 7, durationDays: 7 },
        },
      });

    expect(result.status).toBe(400);
  });
  test('should create configuration and return 201', async () => {
    const user = adminUser;

    const result = await request(app)
      .post('/configurations')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createConfiguration);

    expect(result.status).toBe(201);
    expect(result.body.key).toBe(createConfiguration.key);
    expect(result.body.data).toStrictEqual(createConfiguration.data);
  });

  test('shouldnt create configuration if user is not authz and return 403', async () => {
    const result = await request(app)
      .post('/configurations')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createConfiguration);

    expect(result.status).toBe(403);
  });

  test('shouldnt create configuration and return 409 with same key', async () => {
    const user = adminUser;

    const result = await request(app)
      .post('/configurations')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createConfiguration);

    expect(result.status).toBe(409);
  });
});

describe('PUT /configurations', () => {
  it('should return 200 and update configuration with authorized', async () => {
    const user = adminUser;

    const resCreate = await request(app)
      .post('/configurations')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createConfiguration2);

    expect(resCreate.status).toBe(201);

    const resUpdate = await request(app)
      .put('/configurations/' + resCreate.body.id)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({
        data: {
          update: false,
        },
      });

    expect(resUpdate.status).toBe(200);
    expect(resUpdate.body.data.update).toBe(false);
  });

  it('should return 404 if configuration is not found', async () => {
    const user = adminUser;

    const res = await request(app)
      .put('/configurations/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({
        data: {
          update: false,
        },
      });

    expect(res.status).toBe(404);
  });

  it('should return 403 if user is unauthorized', async () => {
    const res = await request(app)
      .put('/configurations/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({
        data: {
          update: false,
        },
      });

    expect(res.status).toBe(403);
  });
});

describe('DELETE /configurations', () => {
  it('should delete configuration and return 204', async () => {
    const user = adminUser;

    const res = await request(app)
      .delete('/configurations/deneme-configuration-delete-001')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(204);

    const getRes = await request(app)
      .get('/configurations/deneme-configuration-delete-001')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(getRes.status).toBe(404);
  });

  it('shouldnt delete configuration and return 404 with invalid id', async () => {
    const user = adminUser;

    const res = await request(app)
      .delete('/configurations/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
  });

  it('shouldnt delete configuration and return 403 with unauthz', async () => {
    const res = await request(app)
      .delete('/configurations/deneme-configuration-delete-001')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(403);
  });
});

describe('GET /configurations', () => {
  it('should return 200 with id', async () => {
    const user = adminUser;

    const res = await request(app)
      .get('/configurations/deneme-configuration-get-001')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.key).toBe('deneme-get');
    expect(res.body.data.data).toStrictEqual({
      deneme_degeri: '1',
      deneme_degeri2: '2',
    });
  });

  it('should return 404 with not found id', async () => {
    const user = adminUser;

    const res = await request(app)
      .get('/configurations/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
  });

  it('should return 403 with unauthorized user', async () => {
    const res = await request(app)
      .get('/configurations/deneme-configuration-get-001')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(403);
  });

  it('should return 200 and configuration list', async () => {
    const user = adminUser;

    const res = await request(app)
      .get('/configurations')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it('should return 200 and configuration list with page and size query', async () => {
    const user = adminUser;

    const res = await request(app)
      .get('/configurations?page=1&size=5')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(5);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(5);
    expect(res.body.totalPages).toBeGreaterThanOrEqual(1);
    expect(typeof res.body.hasNextPage).toBe('boolean');
    expect(typeof res.body.hasPrevPage).toBe('boolean');
  });

  it('should return filtered and sorted configurations by query and sort with default page and size', async () => {
    const user = adminUser;

    const res = await request(app)
      .get('/configurations?query=key==caravan.rotation')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(1);

    expect(res.body.items[0].data.key).toBe('caravan.rotation');
  });

  it('should return configurations filtered by search param with default page and size', async () => {
    const user = adminUser;

    const res = await request(app)
      .get('/configurations?search=configuration')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);

    res.body.items.forEach((configuration: any) => {
      expect(configuration.data.key).toContain('configuration');
    });
  });
});
