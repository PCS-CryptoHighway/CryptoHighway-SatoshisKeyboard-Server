import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { storeItemSeed } from './seed/store.item.start';
import request from 'supertest';

type User = {
  idToken: string;
  localId: string;
};

type CreateStoreItem = {
  itemId: string;
  price: string;
  currency: string;
};

let user: User;
let anotheruser: User;

const createStoreItem = async (user: User, body: CreateStoreItem) => {
  return await request(app)
    .post('/store/items')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send(body);
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await storeItemSeed();

  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  anotheruser = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
}, 60000);

describe('POST /store/items', () => {
  it('should create store item and return 201', async () => {
    const res = await createStoreItem(user, {
      itemId: 'item-1',
      price: '5200',
      currency: 'USD',
    });
    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body).toBeDefined();
  });

  it('shouldn"t create store item and return 409 if item status=ON_SALE', async () => {
    const res = await createStoreItem(user, {
      itemId: 'item-1',
      price: '5200',
      currency: 'USD',
    });
    console.log(res.body);
    expect(res.status).toBe(409);
  });

  it('shouldn"t create store item and return 400 if price is negative', async () => {
    const res = await createStoreItem(user, {
      itemId: 'item-1',
      price: '-5200',
      currency: 'USD',
    });
    console.log(res.body);
    expect(res.status).toBe(400);
  });

  it('shouldn"t create store item and return 400 if currency is invalid', async () => {
    const res = await createStoreItem(user, {
      itemId: 'item-1',
      price: '5200',
      currency: 'DOLAR',
    });
    console.log(res.body);
    expect(res.status).toBe(400);
  });

  it('shouldn"t create store item and return 404 if user not have the item', async () => {
    const res = await createStoreItem(user, {
      itemId: 'item-3',
      price: '5200',
      currency: 'USD',
    });
    console.log(res.body);
    expect(res.status).toBe(404);
  });
});

describe('GET /store/items/:id', () => {
  it('should get store item and return 200', async () => {
    const res = await createStoreItem(anotheruser, {
      itemId: 'item-1',
      price: '5200',
      currency: 'USD',
    });

    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body).toBeDefined();

    const id = res.body.data.id;

    const getRes = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(getRes.status).toBe(200);
    expect(getRes.body.data).toBeDefined();
  });

  it('shouldn"t get store item and return 404 if store item not found', async () => {
    const getRes = await request(app)
      .get(`/store/items/${'blablaid'}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(getRes.status).toBe(404);
  });

  it('shouldn"t get store item and return 401 if user is not auth', async () => {
    const res = await createStoreItem(anotheruser, {
      itemId: 'item-2',
      price: '5200',
      currency: 'USD',
    });

    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body).toBeDefined();

    const id = res.body.data.id;

    const getRes = await request(app).get(`/store/items/${id}`);

    expect(getRes.status).toBe(401);
  });

  it('shouldn"t get store item and return 403 if user is not authz', async () => {
    const res = await createStoreItem(anotheruser, {
      itemId: 'item-3',
      price: '5200',
      currency: 'USD',
    });

    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body).toBeDefined();

    const id = res.body.data.id;

    const getRes = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', 'Bearer blabaltoken');

    expect(getRes.status).toBe(401);
  });

  it('shouldn"t get store item and return 403 if user is not get own data', async () => {
    const res = await createStoreItem(anotheruser, {
      itemId: 'item-4',
      price: '5200',
      currency: 'USD',
    });

    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body).toBeDefined();

    const id = res.body.data.id;

    const getRes = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(getRes.status).toBe(403);
  });
});

describe('DELETE /store/items/:id', () => {
  it('should delete store item and return 204', async () => {
    const res = await createStoreItem(anotheruser, {
      itemId: 'item-5',
      price: '5200',
      currency: 'USD',
    });
    expect(res.status).toBe(201);

    const id = res.body.data.id;

    const delRes = await request(app)
      .delete(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(delRes.status).toBe(204);

    const getRes = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(getRes.status).toBe(404);
  });

  it('should"nt delete store item and return 404 if store item not found', async () => {
    const delRes = await request(app)
      .delete(`/store/items/${'blablaid'}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(delRes.status).toBe(404);
  });

  it('should"nt delete store item and return 409 if user is not delete own data', async () => {
    const res = await createStoreItem(anotheruser, {
      itemId: 'item-6',
      price: '5200',
      currency: 'USD',
    });
    expect(res.status).toBe(201);

    const id = res.body.data.id;

    const delRes = await request(app)
      .delete(`/store/items/${id}`)
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(delRes.status).toBe(403);

    const getRes = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(getRes.status).toBe(200);
  });
});

describe('GET /store/items', () => {
  it('should list store items and return 200', async () => {
    const res = await request(app)
      .get('/store/items')
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res.status).toBe(200);
    console.log('List Data -> ', res.body.data);
    expect(Array.isArray(res.body.data)).toBe(true);
  });
});
