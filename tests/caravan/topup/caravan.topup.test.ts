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
  currency: string;
  amount: string;
};

type UpdateTopUp = Partial<Omit<CreateTopUp, 'storeProductId'>>;

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await topupSeed();

  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

const createTopUp = async (user: { idToken: string }, payload: CreateTopUp) => {
  const res = await request(app)
    .post('/caravan/topups')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send(payload);
  return res;
};

const updateTopUp = async (user: { idToken: string }, id: string, payload: UpdateTopUp) => {
  const res = await request(app)
    .put(`/caravan/topups/${id}`)
    .set('Authorization', `Bearer ${user.idToken}`)
    .send(payload);
  return res;
};

const deleteTopUp = async (user: { idToken: string }, id: string) => {
  const res = await request(app)
    .delete(`/caravan/topups/${id}`)
    .set('Authorization', `Bearer ${user.idToken}`);
  return res;
};

const getTopUp = async (user: { idToken: string }, id: string) => {
  const res = await request(app)
    .get(`/caravan/topups/${id}`)
    .set('Authorization', `Bearer ${user.idToken}`);
  return res;
};

describe('POST /caravan/topups', () => {
  test('should create topup and return 201', async () => {
    const u = adminUser;
    // TopUp.amount kolonu Decimal(20,0) — schema tam sayı zorunlu kılıyor
    // (audit fix: ondalık sessizce truncate ediliyordu).
    const payload: CreateTopUp = {
      storeProductId: 'store-product-001',
      currency: 'USD',
      amount: '10',
    };
    const res = await createTopUp(u, payload);

    expect(res.status).toBe(201);
    expect(res.body.storeProductId).toBe(payload.storeProductId);
    expect(res.body.currency).toBe('USD');
    expect(typeof res.body.amount).toBe('string');
  });

  test('ondalıklı amount 400 — sessiz truncate yok', async () => {
    const res = await createTopUp(adminUser, {
      storeProductId: 'store-product-006',
      currency: 'USD',
      amount: '10.50',
    });
    expect(res.status).toBe(400);
  });

  test('should return 400 for invalid payload (amount must be positive number string)', async () => {
    const u = adminUser;
    const res = await createTopUp(u, {
      storeProductId: 'store-product-002',
      currency: 'US',
      amount: 'abc',
    });
    expect(res.status).toBe(400);
  });

  test('should return 403 for unauthorized user', async () => {
    const u = user;
    const res = await createTopUp(u, {
      storeProductId: 'store-product-003',
      currency: 'USD',
      amount: '5',
    });
    expect(res.status).toBe(403);
  });

  test('should return 409 when creating duplicate storeProductId', async () => {
    const u = adminUser;
    const payload: CreateTopUp = {
      storeProductId: 'store-product-004',
      currency: 'USD',
      amount: '1',
    };

    const c1 = await createTopUp(u, payload);
    expect(c1.status).toBe(201);

    const c2 = await createTopUp(u, payload);
    expect(c2.status).toBe(409);
  });

  test('should return 400 for non-existing storeProductId (FK violation)', async () => {
    const u = adminUser;
    const res = await createTopUp(u, {
      storeProductId: 'non-existing-sp',
      currency: 'USD',
      amount: '3',
    });
    expect(res.status).toBe(400);
  });
});

describe('PUT /caravan/topups/:id', () => {
  test('should update topup and return 200', async () => {
    const u = adminUser;
    const createPayload: CreateTopUp = {
      storeProductId: 'store-product-005',
      currency: 'USD',
      amount: '2',
    };
    const c = await createTopUp(u, createPayload);
    expect(c.status).toBe(201);

    const id = c.body.id as string;
    const res = await updateTopUp(u, id, { amount: '3', currency: 'PCS' });

    expect(res.status).toBe(200);
    expect(res.body.currency).toBe('PCS');
    expect(typeof res.body.amount).toBe('string');

    // PUT de aynı tam-sayı kuralına tabi.
    const decimal = await updateTopUp(u, id, { amount: '3.75', currency: 'PCS' });
    expect(decimal.status).toBe(400);
  });

  test('should return 404 when topup not found', async () => {
    const u = adminUser;
    const res = await updateTopUp(u, '5d5a4f4d-1111-2222-3333-444455556666', {
      amount: '1',
      currency: 'USD',
    });
    expect([404, 400]).toContain(res.status);
  });

  test('should return 403 for unauthorized user', async () => {
    const a = adminUser;
    const c = await createTopUp(a, {
      storeProductId: 'store-product-009',
      currency: 'USD',
      amount: '1',
    });
    expect(c.status).toBe(201);
    const id = c.body.id as string;

    const u = user;
    const res = await updateTopUp(u, id, { currency: 'USD', amount: '2' });
    expect(res.status).toBe(403);
  });
});

describe('DELETE /caravan/topups/:id', () => {
  test('should delete topup and return 204', async () => {
    const u = adminUser;
    const c = await createTopUp(u, {
      storeProductId: 'store-product-010',
      currency: 'USD',
      amount: '1',
    });
    expect(c.status).toBe(201);

    const id = c.body.id as string;
    const res = await deleteTopUp(u, id);
    expect(res.status).toBe(204);

    const g = await getTopUp(u, id);
    expect(g.status).toBe(404);
  });

  test('should return 404/400 for invalid id', async () => {
    const u = adminUser;
    const res = await deleteTopUp(u, 'not-a-uuid');
    expect([404, 400]).toContain(res.status);
  });

  test('should return 403 for unauthorized user', async () => {
    const a = adminUser;
    const c = await createTopUp(a, {
      storeProductId: 'store-product-011',
      currency: 'USD',
      amount: '1',
    });
    expect(c.status).toBe(201);
    const id = c.body.id as string;

    const u = user;
    const res = await deleteTopUp(u, id);
    expect(res.status).toBe(403);
  });
});

describe('GET /caravan/topups/:id', () => {
  test('should return 200 for existing id', async () => {
    const u = adminUser;
    const c = await createTopUp(u, {
      storeProductId: 'store-product-012',
      currency: 'USD',
      amount: '1',
    });
    expect(c.status).toBe(201);
    const id = c.body.id as string;

    const res = await getTopUp(u, id);
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(id);
  });

  test('should return 404 with not found id', async () => {
    const u = adminUser;
    const res = await getTopUp(u, 'aaaaaaaa-bbbb-cccc-dddd-eeeeffff0000');
    expect([404, 400]).toContain(res.status);
  });
});

describe('GET /caravan/topups', () => {
  test('should return 200 and list with default query', async () => {
    const u = user;
    const res = await request(app)
      .get('/caravan/topups')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(200);
    console.log('TopUp List -> ', res.body);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.limit).toBe(20);
    expect(res.body.cursor).toBeDefined();
  });

  test('should return 200 and list with query', async () => {
    const u = user;
    const res = await request(app)
      .get('/caravan/topups?query=currency==USD')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(200);
    console.log('TopUp List -> ', res.body);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.limit).toBe(20);
    expect(res.body.cursor).toBeDefined();
    const items = res.body.data;

    for (const item of items) {
      expect(item.currency).toBe('USD');
    }
  });
});
