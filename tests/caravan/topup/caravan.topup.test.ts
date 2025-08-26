import app from '../../../src/app';
import request from 'supertest';
import { signInTestUser } from '../../../src/utils/firebaseRestApi';
import { seed } from '../../seed/seed.start';
import { resetDatabase } from '../../utils/resetDatabase';
import { topupSeed } from './seed/caravan.topup.start';

let adminUser: { idToken: string; localId: string };
let user: { idToken: string; localId: string };

type CreateTopUp = {
  storeProductId: string;
  toCurrency: string;
  toAmount: string;
};

type UpdateTopUp = Partial<CreateTopUp> & { storeProductId: string };

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await topupSeed();

  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

describe('POST /caravan/top-up', () => {
  test('should create topup and return 201', async () => {
    const u = adminUser;
    const payload: CreateTopUp = {
      storeProductId: 'store-product-001',
      toCurrency: 'USD',
      toAmount: '10.50',
    };
    const res = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send(payload);

    expect(res.status).toBe(201);
    expect(res.body.storeProductId).toBe(payload.storeProductId);
    expect(res.body.toCurrency).toBe('USD');
    expect(typeof res.body.toAmount).toBe('string');
  });

  test('should return 400 for invalid payload (amount must be positive number string)', async () => {
    const u = adminUser;
    const res = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ storeProductId: 'store-product-002', toCurrency: 'US', toAmount: 'abc' });
    expect(res.status).toBe(400);
  });

  test('should return 403 for unauthorized user', async () => {
    const u = user;
    const res = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ storeProductId: 'store-product-003', toCurrency: 'USD', toAmount: '5' });
    expect(res.status).toBe(403);
  });

  test('should return 409 when creating duplicate storeProductId', async () => {
    const u = adminUser;
    const payload: CreateTopUp = {
      storeProductId: 'store-product-004',
      toCurrency: 'USD',
      toAmount: '1',
    };

    const c1 = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send(payload);
    expect(c1.status).toBe(201);

    const c2 = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send(payload);
    expect(c2.status).toBe(409);
  });

  test('should return 400 for non-existing storeProductId (FK violation)', async () => {
    const u = adminUser;
    const res = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ storeProductId: 'non-existing-sp', toCurrency: 'USD', toAmount: '3' });
    expect(res.status).toBe(400);
  });
});

describe('PUT /caravan/top-up/:id', () => {
  test('should update topup and return 200', async () => {
    const u = adminUser;
    const createPayload: CreateTopUp = {
      storeProductId: 'store-product-005',
      toCurrency: 'USD',
      toAmount: '2',
    };
    const c = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send(createPayload);
    expect(c.status).toBe(201);

    const id = c.body.id as string;
    const res = await request(app)
      .put(`/caravan/top-up/${id}`)
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({
        storeProductId: 'store-product-005',
        toAmount: '3.75',
        toCurrency: 'PCS',
      } satisfies UpdateTopUp);

    expect(res.status).toBe(200);
    expect(res.body.toCurrency).toBe('PCS');
    expect(typeof res.body.toAmount).toBe('string');
  });

  test('should return 400 for invalid body', async () => {
    const u = adminUser;
    const res = await request(app)
      .put('/caravan/top-up/not-a-uuid')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ storeProductId: 'store-product-006', toAmount: '-1' });
    expect(res.status).toBe(400);
  });

  test('should return 404 when topup not found', async () => {
    const u = adminUser;
    const res = await request(app)
      .put('/caravan/top-up/5d5a4f4d-1111-2222-3333-444455556666')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ storeProductId: 'store-product-006', toAmount: '1' });
    expect([404, 400]).toContain(res.status);
  });

  test('should return 409 when updating storeProductId to an existing one', async () => {
    const u = adminUser;
    const p1: CreateTopUp = {
      storeProductId: 'store-product-007',
      toCurrency: 'USD',
      toAmount: '1',
    };
    const p2: CreateTopUp = {
      storeProductId: 'store-product-008',
      toCurrency: 'USD',
      toAmount: '1',
    };

    const c1 = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send(p1);
    const c2 = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send(p2);
    expect(c1.status).toBe(201);
    expect(c2.status).toBe(201);

    const id1 = c1.body.id as string;
    const res = await request(app)
      .put(`/caravan/top-up/${id1}`)
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ storeProductId: 'store-product-008' } satisfies UpdateTopUp);

    expect(res.status).toBe(409);
  });

  test('should return 403 for unauthorized user', async () => {
    const a = adminUser;
    const c = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${a.idToken}`)
      .send({ storeProductId: 'store-product-009', toCurrency: 'USD', toAmount: '1' });
    expect(c.status).toBe(201);
    const id = c.body.id as string;

    const u = user;
    const res = await request(app)
      .put(`/caravan/top-up/${id}`)
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ storeProductId: 'store-product-009', toAmount: '2' });
    expect(res.status).toBe(403);
  });
});

describe('DELETE /caravan/top-up/:id', () => {
  test('should delete topup and return 204', async () => {
    const u = adminUser;
    const c = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ storeProductId: 'store-product-010', toCurrency: 'USD', toAmount: '1' });
    expect(c.status).toBe(201);

    const id = c.body.id as string;
    const res = await request(app)
      .delete(`/caravan/top-up/${id}`)
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(204);

    const g = await request(app)
      .get(`/caravan/top-up/${id}`)
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(g.status).toBe(404);
  });

  test('should return 404/400 for invalid id', async () => {
    const u = adminUser;
    const res = await request(app)
      .delete('/caravan/top-up/not-a-uuid')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect([404, 400]).toContain(res.status);
  });

  test('should return 403 for unauthorized user', async () => {
    const a = adminUser;
    const c = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${a.idToken}`)
      .send({ storeProductId: 'store-product-011', toCurrency: 'USD', toAmount: '1' });
    expect(c.status).toBe(201);
    const id = c.body.id as string;

    const u = user;
    const res = await request(app)
      .delete(`/caravan/top-up/${id}`)
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(403);
  });
});

describe('GET /caravan/top-up/:id', () => {
  test('should return 200 for existing id', async () => {
    const u = adminUser;
    const c = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ storeProductId: 'store-product-012', toCurrency: 'USD', toAmount: '1' });
    expect(c.status).toBe(201);
    const id = c.body.id as string;

    const res = await request(app)
      .get(`/caravan/top-up/${id}`)
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(id);
  });

  test('should return 404 with not found id', async () => {
    const u = adminUser;
    const res = await request(app)
      .get('/caravan/top-up/aaaaaaaa-bbbb-cccc-dddd-eeeeffff0000')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect([404, 400]).toContain(res.status);
  });

  test('should return 403 for unauthorized user', async () => {
    const a = adminUser;
    const c = await request(app)
      .post('/caravan/top-up')
      .set('Authorization', `Bearer ${a.idToken}`)
      .send({ storeProductId: 'store-product-013', toCurrency: 'USD', toAmount: '1' });
    expect(c.status).toBe(201);
    const id = c.body.id as string;

    const u = user;
    const res = await request(app)
      .get(`/caravan/top-up/${id}`)
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(403);
  });
});

describe('GET /caravan/top-up', () => {
  test('should return 200 and list', async () => {
    const u = adminUser;
    const res = await request(app)
      .get('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('should return 200 with page and size query', async () => {
    const u = adminUser;
    const res = await request(app)
      .get('/caravan/top-up?page=1&size=5')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(typeof res.body.totalItems).toBe('number');
    expect(typeof res.body.totalPages).toBe('number');
  });

  test('should return filtered and sorted list', async () => {
    const u = adminUser;
    const res = await request(app)
      .get('/caravan/top-up?query=toCurrency==USD&sort=toCurrency:asc')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('should return 403 for unauthorized user', async () => {
    const u = user;
    const res = await request(app)
      .get('/caravan/top-up')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(403);
  });
});
