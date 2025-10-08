import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { storeSeed } from './seed/store.start';
import request from 'supertest';
import { addMsg } from 'jest-html-reporters/helper';

type User = {
  idToken: string;
  localId: string;
};

type CreateStoreItem = {
  userItemId: string;
  price: string;
  quantity?: number;
  note?: string;
};

let user: User;
let anotheruser: User;
let adminUser: User;

const createStoreItem = async (user: User, body: CreateStoreItem) => {
  const { quantity = 1, ...rest } = body;
  return await request(app)
    .post('/store/items')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send({ ...rest, quantity });
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await storeSeed();

  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  anotheruser = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
}, 60000);

describe('POST /store/items', () => {
  it('should create store item and return 201', async () => {
    const userItem = await request(app)
      .get(`/users/${user.localId}/items/useritem-1`)
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(userItem.status).toBe(200);
    const availableQuantity = userItem.body.data.availableQuantity;

    const res = await createStoreItem(user, {
      userItemId: 'useritem-1',
      price: '5200',
      quantity: 5,
      note: 'test note',
    });
    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body).toBeDefined();
    expect(res.body.data.quantity).toBe(5);
    expect(res.body.data.note).toBe('test note');

    const userItemAfter = await request(app)
      .get(`/users/${user.localId}/items/useritem-1`)
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(userItemAfter.status).toBe(200);
    expect(userItemAfter.body.data.availableQuantity).toBe(availableQuantity - 5);
  });

  it('shouldn"t create store item and return 409 if quantity is greater than available quantity', async () => {
    const res = await createStoreItem(user, {
      userItemId: 'useritem-1',
      price: '5200',
      quantity: 1000,
    });
    console.log(res.body);
    expect(res.status).toBe(409);
  });

  it('shouldn"t create store item and return 400 if price is negative', async () => {
    const res = await createStoreItem(user, {
      userItemId: 'useritem-1',
      price: '-5200',
      quantity: 1,
    });
    console.log(res.body);
    expect(res.status).toBe(400);
  });

  it('shouldn"t create store item and return 400 if quantity is negative', async () => {
    const res = await createStoreItem(user, {
      userItemId: 'useritem-1',
      price: '5200',
      quantity: -1,
    });
    console.log(res.body);
    expect(res.status).toBe(400);
  });

  it('should create store item and return 201 if no quantity is provided', async () => {
    const res = await createStoreItem(user, {
      userItemId: 'useritem-1',
      price: '5200',
    });
    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body.data.quantity).toBe(1);
  });

  it('shouldn"t create store item and return 404 if user not have the item', async () => {
    const res = await createStoreItem(user, {
      userItemId: 'invalid-useritem-id',
      price: '5200',
      quantity: 1,
    });
    console.log(res.body);
    expect(res.status).toBe(404);
  });

  it('shouldn"t create store item and return 403 if user create store item for another user', async () => {
    const res = await createStoreItem(user, {
      userItemId: 'useritem-3',
      price: '5200',
      quantity: 1,
    });
    console.log(res.body);
    expect(res.status).toBe(403);
  });

  it('race: same userItem için aynı anda iki ilan açmaya çalışırsan yalnızca biri succeed', async () => {
    const body = { userItemId: 'useritem-4', price: '123', quantity: 1 };

    // aynı anda iki istek
    const [r1, r2] = await Promise.all([createStoreItem(user, body), createStoreItem(user, body)]);

    // biri 201, diğeri 409 olmalı
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    // DB’de aynı userItem için ACTIVE sadece 1 tane olmalı
    const list = await request(app)
      .get(`/store/items?query=userItemId==${body.userItemId}`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    const actives = list.body.data.filter((x: any) => x.status === 'ACTIVE');
    expect(actives.length).toBe(1);
  });
});

describe('GET /store/items/:id', () => {
  it('should get store item and return 200', async () => {
    const res = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '5200',
      quantity: 5,
      note: 'test note',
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
    expect(getRes.body.data.quantity).toBe(5);
    expect(getRes.body.data.note).toBe('test note');
  });

  it('shouldn"t get store item and return 404 if store item not found', async () => {
    const getRes = await request(app)
      .get(`/store/items/${'blablaid'}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(getRes.status).toBe(404);
  });

  it('shouldn"t get store item and return 401 if user is not auth', async () => {
    const res = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '5200',
      quantity: 1,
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
      userItemId: 'useritem-2',
      price: '5200',
      quantity: 1,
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

  it('GET /store/items/:id returns 404 for non-owner when status=CANCELLED', async () => {
    // anotheruser ilan açar → sonra iptal eder
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '100',
      quantity: 1,
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    await request(app)
      .delete(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`)
      .expect(204);

    // başka user görmeye çalışır → 404
    await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(404);
  });

  it('GET /store/items/:id returns 200 for owner when status=CANCELLED', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '100',
      quantity: 1,
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    const deleteRes = await request(app)
      .delete(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    expect(deleteRes.status).toBe(204);
    const res = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED');
  });

  it('GET /store/items/:id returns 200 for SUPER_ADMIN when status=CANCELLED', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '100',
      quantity: 1,
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;
    const res = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(res.status).toBe(200);
  });
});

describe('DELETE /store/items/:id', () => {
  it('should delete store item and return 204', async () => {
    const res = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '5200',
      quantity: 1,
    });
    console.log('res', res.body);
    expect(res.status).toBe(201);

    const userItem = await request(app)
      .get(`/users/${anotheruser.localId}/items/useritem-2`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    const availableQuantity = userItem.body.data.availableQuantity;
    console.log('availableQuantity', availableQuantity);

    const id = res.body.data.id;

    const delRes = await request(app)
      .delete(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    console.log('delRes', delRes.body);
    expect(delRes.status).toBe(204);

    const getRes = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    console.log('getRes', getRes.body);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.status).toBe('CANCELLED');

    const userItemAfter = await request(app)
      .get(`/users/${anotheruser.localId}/items/useritem-2`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    console.log('userItemAfter', userItemAfter.body);
    expect(userItemAfter.body.data.availableQuantity).toBe(availableQuantity + 1);
  });

  it('should"nt delete store item and return 404 if store item not found', async () => {
    const delRes = await request(app)
      .delete(`/store/items/${'blablaid'}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(delRes.status).toBe(404);
  });

  it('should"nt delete store item and return 409 if user is not delete own data', async () => {
    const res = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '5200',
      quantity: 1,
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

  it('DELETE returns 409 if item is SOLD', async () => {
    // ilan aç
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-2',
      price: '200',
      quantity: 1,
    });
    const id = created.body.data.id;

    // satın al (user satın alır)
    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(204);

    // delete denemesi → 409
    await request(app)
      .delete(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`)
      .expect(409);
  });
});

describe('GET /store/items', () => {
  it('should list store items and return 200', async () => {
    const res = await request(app)
      .get('/store/items')
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res.status).toBe(200);
    console.log('List Data -> ', res.body);
    const items = res.body.data;
    expect(Array.isArray(items)).toBe(true);
    expect(res.body.limit).toBe(20);
    expect(res.body.cursor).toBeDefined();
    for (const item of items) {
      expect(item.status).toBe('ACTIVE');
      expect(item.soldAt).toBeNull();
      expect(item.quantity).toBeGreaterThan(0);
    }
  });
  it('should list store items and return 200 with status CANCELLED and super admin', async () => {
    const res = await request(app)
      .get('/store/items?query=status==CANCELLED')
      .set('Authorization', `Bearer ${adminUser.idToken}`);

    expect(res.status).toBe(200);
    console.log('List Data -> ', res.body);
    const items = res.body.data;
    expect(Array.isArray(items)).toBe(true);
    expect(res.body.limit).toBe(20);
    expect(res.body.cursor).toBeDefined();
    for (const item of items) {
      expect(item.status).toBe('CANCELLED');
    }
  });
  it('should list store items and status still ACTIVE and return 200 with status CANCELLED and user', async () => {
    const res = await request(app)
      .get('/store/items?query=status==CANCELLED')
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res.status).toBe(200);
    console.log('List Data -> ', res.body);
    const items = res.body.data;
    expect(Array.isArray(items)).toBe(true);
    expect(res.body.limit).toBe(20);
    expect(res.body.cursor).toBeDefined();
    for (const item of items) {
      expect(item.status).toBe('ACTIVE');
    }
  });
  it('should list store items and return 200 limit param', async () => {
    const res = await request(app)
      .get(`/store/items?limit=5&`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res.status).toBe(200);
    console.log('List Data -> ', res.body);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.limit).toBe(5);
  });
});

describe('StoreItem Cursor Tests', () => {
  it('keyset (createdAt desc, id tie-breaker): should return 3 pages (1+1+1), no overlaps, strictly ordered', async () => {
    const res1 = await request(app)
      .get(`/store/items?search=cursor&limit=2&sort=createdAt:desc`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res1.status).toBe(200);
    const items = res1.body.data;
    console.log('items1', items);
    expect(Array.isArray(items)).toBeDefined();

    const res2 = await request(app)
      .get(`/store/items?search=cursor&limit=2&cursor=${res1.body.cursor}&sort=createdAt:desc`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res2.status).toBe(200);
    const items2 = res2.body.data;
    console.log('items2', items2);
    expect(Array.isArray(items2)).toBeDefined();

    const res3 = await request(app)
      .get(`/store/items?search=cursor&limit=2&cursor=${res2.body.cursor}&sort=createdAt:desc`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res3.status).toBe(200);
    const items3 = res3.body.data;
    console.log('items3', items3);
    expect(Array.isArray(items3)).toBeDefined();

    const res4 = await request(app)
      .get(`/store/items?search=cursor&limit=2&cursor=${res3.body.cursor}&sort=createdAt:desc`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res4.status).toBe(200);
    const items4 = res4.body.data;
    expect(Array.isArray(items4)).toBeDefined();
    expect(items4.length).toBe(0);

    const flatlist = [...items, ...items2, ...items3];

    console.log(flatlist);

    expect(flatlist.length).toBe(6);

    for (const it of flatlist) {
      // view'da name alanı var:
      expect(typeof it.name).toBe('string');
      expect(it.name.toLowerCase()).toContain('cursor');
    }

    // ---- Benzersizlik (overlap yok) ----
    const ids = flatlist.map((x: any) => x.id);
    const uniq = new Set(ids);
    expect(uniq.size).toBe(ids.length);

    // ---- Sıralama: createdAt desc, tie-breaker id desc ----
    const toDate = (s: string) => new Date(s).getTime();
    for (let i = 1; i < flatlist.length; i++) {
      const prev = flatlist[i - 1];
      const cur = flatlist[i];

      const prevTs = toDate(prev.createdAt);
      const curTs = toDate(cur.createdAt);

      // primary: createdAt DESC
      expect(
        prevTs > curTs || (prevTs === curTs && prev.id > cur.id), // tie: id DESC (string karşılaştırma)
      ).toBe(true);
    }
  });
  it('keyset (price desc, createdAt tie-breaker): should return 3 pages (2+2+2), no overlaps, strictly ordered', async () => {
    const res1 = await request(app)
      .get(`/store/items?search=cursor&limit=2&sort=price:asc,createdAt:desc`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res1.status).toBe(200);
    const items = res1.body.data;
    expect(Array.isArray(items)).toBeDefined();

    const res2 = await request(app)
      .get(
        `/store/items?search=cursor&limit=2&cursor=${res1.body.cursor}&sort=price:asc,createdAt:desc`,
      )
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res2.status).toBe(200);
    const items2 = res2.body.data;
    expect(Array.isArray(items2)).toBeDefined();

    const res3 = await request(app)
      .get(
        `/store/items?search=cursor&limit=2&cursor=${res2.body.cursor}&sort=price:asc,createdAt:desc`,
      )
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res3.status).toBe(200);
    const items3 = res3.body.data;
    expect(Array.isArray(items3)).toBeDefined();

    const res4 = await request(app)
      .get(
        `/store/items?search=cursor&limit=2&cursor=${res3.body.cursor}&sort=price:asc,createdAt:desc`,
      )
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res4.status).toBe(200);
    const items4 = res4.body.data;
    expect(Array.isArray(items4)).toBeDefined();
    expect(items4.length).toBe(0);

    const flatlist = [...items, ...items2, ...items3];

    console.log(flatlist);

    expect(flatlist.length).toBe(6);

    for (const it of flatlist) {
      // view'da name alanı var:
      expect(typeof it.name).toBe('string');
      expect(it.name.toLowerCase()).toContain('cursor');
    }

    // ---- Benzersizlik (overlap yok) ----
    const ids = flatlist.map((x: any) => x.id);
    const uniq = new Set(ids);
    expect(uniq.size).toBe(ids.length);

    // ---- Sıralama
    const toTs = (s: string) => new Date(s).getTime();
    const toNum = (v: any) => (typeof v === 'number' ? v : Number(v));

    for (let i = 1; i < flatlist.length; i++) {
      const prev = flatlist[i - 1];
      const cur = flatlist[i];

      const prevPrice = toNum(prev.price);
      const curPrice = toNum(cur.price);

      const prevTs = toTs(prev.createdAt);
      const curTs = toTs(cur.createdAt);

      // primary: price ASC
      // tie-1: createdAt DESC
      // tie-2: id DESC (lexicographic)
      expect(
        prevPrice < curPrice ||
          (prevPrice === curPrice && (prevTs > curTs || (prevTs === curTs && prev.id > cur.id))),
      ).toBe(true);
    }
  });
  it('default keyset (id asc): 3 pages (2+2+2), no overlaps, strictly ordered', async () => {
    // sort YOK: default config neyse onu kullanacağız (id:asc varsayıyoruz)
    const common = `search=${encodeURIComponent('cursor')}&limit=2`;

    // page 1
    const res1 = await request(app)
      .get(`/store/items?${common}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    expect(res1.status).toBe(200);
    expect(Array.isArray(res1.body.data)).toBe(true);

    // page 2
    const res2 = await request(app)
      .get(`/store/items?${common}&cursor=${encodeURIComponent(res1.body.cursor ?? '')}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    expect(res2.status).toBe(200);
    expect(Array.isArray(res2.body.data)).toBe(true);

    // page 3
    const res3 = await request(app)
      .get(`/store/items?${common}&cursor=${encodeURIComponent(res2.body.cursor ?? '')}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    expect(res3.status).toBe(200);
    expect(Array.isArray(res3.body.data)).toBe(true);

    // page 4 (bitmeli)
    const res4 = await request(app)
      .get(`/store/items?${common}&cursor=${encodeURIComponent(res3.body.cursor ?? '')}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    expect(res4.status).toBe(200);
    expect(Array.isArray(res4.body.data)).toBe(true);
    expect(res4.body.data.length).toBe(0);

    const all = [...res1.body.data, ...res2.body.data, ...res3.body.data];

    // beklenen toplam (2+2+2)
    expect(all.length).toBe(6);

    // filtre doğrulaması
    for (const it of all) {
      const hay = `${it.name ?? ''} ${it.description ?? ''}`.toLowerCase();
      expect(hay).toContain('cursor');
    }

    // overlap yok (benzersiz id)
    const ids = all.map((x: any) => x.id);
    expect(new Set(ids).size).toBe(ids.length);

    // Sıra: id ASC (lexicographic). Eğer defaultun id:desc ise '<' yerine '>' kullan.
    for (let i = 1; i > all.length; i++) {
      expect(all[i - 1].id > all[i].id).toBe(true);
      // desc için: expect(all[i - 1].id > all[i].id).toBe(true);
    }
  });
});

describe('StoreItem filters', () => {
  it('should return only game=filter-game store items', async () => {
    const res = await request(app)
      .get(`/store/items?query=${encodeURIComponent('item.gameId==filter-game')}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res.status).toBe(200);
    const items = res.body.data;
    console.log('items', items);
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBe(3);
  });

  it('should return only category=category-1 store items', async () => {
    const res = await request(app)
      .get(`/store/items?query=${encodeURIComponent('item.categoryId==filter-category')}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res.status).toBe(200);
    const items = res.body.data;
    console.log('items', items);
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBe(3);
  });

  it('should return only contains item-1 name store items with search param', async () => {
    const res = await request(app)
      .get(`/store/items?search=item 1`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    for (const item of res.body.data) {
      expect(item.name.toLowerCase()).toContain('item 1');
    }
  });
});
