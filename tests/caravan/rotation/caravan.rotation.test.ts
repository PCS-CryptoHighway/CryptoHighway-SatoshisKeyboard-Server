import { create } from 'domain';
import app from '../../../src/app';
import { createRotation } from '../../../src/features/caravan/rotation/caravan.rotation.service';
import { signInTestUser } from '../../../src/utils/firebaseRestApi';
import { seed } from '../../seed/seed.start';
import { resetDatabase } from '../../utils/resetDatabase';
import { rotationSeed } from './seed/caravan.rotation.start';
import request from 'supertest';

let adminUser: {
  idToken: string;
  localId: string;
};
let user: {
  idToken: string;
  localId: string;
};

type CreateRotation = {
  type: 'DAILY' | 'WEEKLY';
  startsAt: string;
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await rotationSeed();

  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

describe('POST /rotations', () => {
  test('should create rotation and return 201', async () => {
    const user = adminUser;

    const createRotation: CreateRotation = {
      type: 'DAILY',
      startsAt: '2025-08-13T00:00:00.000Z',
    };

    const res = await request(app)
      .post('/caravan/rotations')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createRotation);

    expect(res.status).toBe(201);
    expect(res.body.type).toBe('DAILY');
    expect(res.body.startsAt).toBe('2025-08-13T07:00:00.000Z');
    expect(res.body.endsAt).toBe('2025-08-14T07:00:00.000Z');
  });
  test('should return 400 for invalid date format', async () => {
    const u = adminUser;
    const res = await request(app)
      .post('/caravan/rotations')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ type: 'DAILY', startsAt: '2025-09-01' });
    expect(res.status).toBe(400);
  });

  test('should return 403 if user unauthorized to create', async () => {
    const u = user;
    const res = await request(app)
      .post('/caravan/rotations')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ type: 'DAILY', startsAt: '2025-09-21T00:00:00.000Z' });
    expect(res.status).toBe(403);
  });

  test('should return 409 when creating overlapping DAILY rotation', async () => {
    const u = adminUser;
    const createRotation: CreateRotation = {
      type: 'DAILY',
      startsAt: '2025-08-13T00:00:00.000Z',
    };
    const res = await request(app)
      .post('/caravan/rotations')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send(createRotation);
    expect(res.status).toBe(409);
  });

  test('should return 409 when creating overlapping WEEKLY rotation', async () => {
    const u = adminUser;
    const createRotation: CreateRotation = {
      type: 'WEEKLY',
      startsAt: '2025-08-15T07:00:00.000Z',
    };
    const res = await request(app)
      .post('/caravan/rotations')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send(createRotation);
    expect(res.status).toBe(409);
  });
});

describe('PUT /rotations/:id', () => {
  test('should update rotation with authorized and return 200 (DAILY exact 1 day)', async () => {
    const u = adminUser;
    const createRotation: CreateRotation = {
      type: 'DAILY',
      startsAt: '2025-10-21T00:00:00.000Z',
    };
    const c = await request(app)
      .post('/caravan/rotations')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send(createRotation);
    expect(c.status).toBe(201);
    const id = c.body.id;
    const res = await request(app)
      .put(`/caravan/rotations/${id}`)
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({
        startsAt: '2025-09-04T07:00:00.000Z',
        endsAt: '2025-09-05T07:00:00.000Z',
      });
    expect(res.status).toBe(200);
    expect(res.body.startsAt).toBe('2025-09-04T07:00:00.000Z');
    expect(res.body.endsAt).toBe('2025-09-05T07:00:00.000Z');
  });

  test('should return 400 if startsAt >= endsAt', async () => {
    const u = adminUser;
    const res = await request(app)
      .put('/caravan/rotations/rotation-003')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({
        startsAt: '2025-08-23T07:00:00.000Z',
        endsAt: '2025-08-23T07:00:00.000Z',
      });
    expect(res.status).toBe(400);
  });

  test('should return 400 if DAILY not exactly 1 day', async () => {
    const u = adminUser;
    const res = await request(app)
      .put('/caravan/rotations/rotation-003')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({
        type: 'DAILY',
        startsAt: '2025-08-23T07:00:00.000Z',
        endsAt: '2025-08-25T07:00:00.000Z',
      });
    expect(res.status).toBe(400);
  });

  test('should return 400 if WEEKLY not exactly 7 days', async () => {
    const u = adminUser;
    const res = await request(app)
      .put('/caravan/rotations/rotation-004')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({
        type: 'WEEKLY',
        startsAt: '2025-08-22T07:00:00.000Z',
        endsAt: '2025-08-28T07:00:00.000Z',
      });
    expect(res.status).toBe(400);
  });

  test('should return 409 when updated window overlaps another rotation of same type', async () => {
    const u = adminUser;
    const res = await request(app)
      .put('/caravan/rotations/rotation-003')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({
        type: 'DAILY',
        startsAt: '2025-08-12T07:00:00.000Z',
        endsAt: '2025-08-13T07:00:00.000Z',
      });
    expect(res.status).toBe(409);
  });

  test('should return 404 if rotation not found', async () => {
    const u = adminUser;
    const res = await request(app)
      .put('/caravan/rotations/does-not-exist')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({
        startsAt: '2025-09-04T07:00:00.000Z',
        endsAt: '2025-09-05T07:00:00.000Z',
      });
    expect([404, 400]).toContain(res.status);
  });

  test('should return 403 for unauthorized user', async () => {
    const u = user;
    const res = await request(app)
      .put('/caravan/rotations/rotation-003')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({
        startsAt: '2025-08-23T07:00:00.000Z',
        endsAt: '2025-08-24T07:00:00.000Z',
      });
    expect(res.status).toBe(403);
  });
});

describe('DELETE /rotations/:id', () => {
  test('should delete rotation and return 204', async () => {
    const u = adminUser;
    const res = await request(app)
      .delete('/caravan/rotations/rotation-delete-001')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(204);
    const g = await request(app)
      .get('/caravan/rotations/rotation-delete-001')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(g.status).toBe(404);
  });

  test('should return 404 with invalid id', async () => {
    const u = adminUser;
    const res = await request(app)
      .delete('/caravan/rotations/deneme')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect([404, 400]).toContain(res.status);
  });

  test('should return 403 for unauthorized user', async () => {
    const u = user;
    const res = await request(app)
      .delete('/caravan/rotations/rotation-004')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(403);
  });
});

describe('GET /rotations/:id', () => {
  test('should return 200 with existing id', async () => {
    const u = adminUser;
    const res = await request(app)
      .get('/caravan/rotations/rotation-001')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.type).toBe('DAILY');
    expect(typeof res.body.data.startsAt).toBe('string');
    expect(typeof res.body.data.endsAt).toBe('string');
    expect(res.body.includes).toBeUndefined();
  });

  test('should return 404 with not found id', async () => {
    const u = adminUser;
    const res = await request(app)
      .get('/caravan/rotations/does-not-exist')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(404);
  });

  test('should return 403 for unauthorized user', async () => {
    const u = user;
    const res = await request(app)
      .get('/caravan/rotations/rotation-001')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(403);
  });
});

describe('GET /rotations', () => {
  test('should return 200 and rotation list', async () => {
    const u = adminUser;
    const res = await request(app)
      .get('/caravan/rotations')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body).toHaveProperty('page');
    expect(res.body).toHaveProperty('size');
    expect(res.body).toHaveProperty('totalItems');
    expect(res.body).toHaveProperty('totalPages');
    expect(res.body).toHaveProperty('hasNextPage');
    expect(res.body).toHaveProperty('hasPrevPage');
  });

  test('should return 200 with page and size query', async () => {
    const u = adminUser;
    const res = await request(app)
      .get('/caravan/rotations?page=1&size=5')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(5);
  });

  test('should return filtered and sorted list', async () => {
    const u = adminUser;
    const res = await request(app)
      .get('/caravan/rotations?query=type==DAILY&sort=startsAt:desc')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(1);
    expect(res.body.items[0].data.type).toBe('DAILY');
  });

  test('should return 403 for unauthorized user', async () => {
    const u = user;
    const res = await request(app)
      .get('/caravan/rotations')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(403);
  });
});

describe('POST /rotations/:id/items', () => {
  test('should add items and return 200 or 201', async () => {
    const u = adminUser;
    const res = await request(app)
      .post('/caravan/rotations/rotation-004/items')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({
        items: [
          { itemId: 'item-1', storeProductId: 'store-product-006', stock: 5 },
          { itemId: 'item-2', storeProductId: 'store-product-007' },
        ],
      });
    expect([200, 201]).toContain(res.status);
  });

  test('should return 400 with invalid items payload', async () => {
    const u = adminUser;
    const res = await request(app)
      .post('/caravan/rotations/rotation-004/items')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({
        items: [{ itemId: 'item-1' }],
      });
    expect(res.status).toBe(400);
  });

  test('should return 409 for duplicate store-product-id user', async () => {
    const u = adminUser;
    const res = await request(app)
      .post('/caravan/rotations/rotation-004/items')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({
        items: [{ itemId: 'item-1', storeProductId: 'store-product-006', stock: 5 }],
      });
    expect(res.status).toBe(403);
  });

  test('should return 403 for duplicate store-product-id user', async () => {
    const u = user;
    const res = await request(app)
      .post('/caravan/rotations/rotation-004/items')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({
        items: [{ itemId: 'item-1', storeProductId: 'store-product-001' }],
      });
    expect(res.status).toBe(403);
  });
});

describe('DELETE /rotations/:id/items', () => {
  test('should delete items by ids and return 200 or 204', async () => {
    const u = adminUser;
    const res = await request(app)
      .delete('/caravan/rotations/rotation-004/items')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ itemIds: ['item-1', 'item-2'] });
    expect([200, 204]).toContain(res.status);
  });

  test('should delete all items when all=true', async () => {
    const u = adminUser;
    const res = await request(app)
      .delete('/caravan/rotations/rotation-004/items')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ all: true });
    expect([200, 204]).toContain(res.status);
  });

  test('should return 400 when body is invalid', async () => {
    const u = adminUser;
    const res = await request(app)
      .delete('/caravan/rotations/rotation-004/items')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ itemIds: [''] });
    expect(res.status).toBe(400);
  });

  test('should return 403 for unauthorized user', async () => {
    const u = user;
    const res = await request(app)
      .delete('/caravan/rotations/rotation-004/items')
      .set('Authorization', `Bearer ${u.idToken}`)
      .send({ all: true });
    expect(res.status).toBe(403);
  });
});

describe('GET /rotations/current', () => {
  test('should return 200 for USER', async () => {
    const u = user;
    const res = await request(app)
      .get('/caravan/rotations/current')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(200);
  });

  test('should return 200 for ADMIN', async () => {
    const u = adminUser;
    const res = await request(app)
      .get('/caravan/rotations/current')
      .set('Authorization', `Bearer ${u.idToken}`);
    expect(res.status).toBe(200);
  });
});
