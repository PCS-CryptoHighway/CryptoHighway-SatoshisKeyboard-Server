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
    console.log('List Data -> ', res.body);
    const items = Array(res.body.data);
    expect(Array.isArray(items)).toBe(true);
    expect(res.body.limit).toBe(20);
    expect(res.body.cursor).toBeDefined();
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
  it('keyset (createdAt desc, id tie-breaker): should return 3 pages (2+2+2), no overlaps, strictly ordered', async () => {
    const res1 = await request(app)
      .get(`/store/items?search=cursor-test&limit=2&sort=createdAt:desc`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res1.status).toBe(200);
    const items = res1.body.data;
    expect(Array.isArray(items)).toBeDefined();

    const res2 = await request(app)
      .get(`/store/items?search=cursor-test&limit=2&cursor=${res1.body.cursor}&sort=createdAt:desc`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res2.status).toBe(200);
    const items2 = res2.body.data;
    expect(Array.isArray(items2)).toBeDefined();

    const res3 = await request(app)
      .get(`/store/items?search=cursor-test&limit=2&cursor=${res2.body.cursor}&sort=createdAt:desc`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res3.status).toBe(200);
    const items3 = res3.body.data;
    expect(Array.isArray(items3)).toBeDefined();

    const res4 = await request(app)
      .get(`/store/items?search=cursor-test&limit=2&cursor=${res3.body.cursor}&sort=createdAt:desc`)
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
      .get(`/store/items?search=cursor-test&limit=2&sort=price:asc,createdAt:desc`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res1.status).toBe(200);
    const items = res1.body.data;
    expect(Array.isArray(items)).toBeDefined();

    const res2 = await request(app)
      .get(
        `/store/items?search=cursor-test&limit=2&cursor=${res1.body.cursor}&sort=price:asc,createdAt:desc`,
      )
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res2.status).toBe(200);
    const items2 = res2.body.data;
    expect(Array.isArray(items2)).toBeDefined();

    const res3 = await request(app)
      .get(
        `/store/items?search=cursor-test&limit=2&cursor=${res2.body.cursor}&sort=price:asc,createdAt:desc`,
      )
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res3.status).toBe(200);
    const items3 = res3.body.data;
    expect(Array.isArray(items3)).toBeDefined();

    const res4 = await request(app)
      .get(
        `/store/items?search=cursor-test&limit=2&cursor=${res3.body.cursor}&sort=price:asc,createdAt:desc`,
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
    const common = `search=${encodeURIComponent('cursor-test')}&limit=2`;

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
    for (let i = 1; i < all.length; i++) {
      expect(all[i - 1].id < all[i].id).toBe(true);
      // desc için: expect(all[i - 1].id > all[i].id).toBe(true);
    }
  });
});

describe('StoreItem filters', () => {
  it('should return only game=game-1 store items', async () => {
    const res = await request(app)
      .get(`/store/items?query=${encodeURIComponent('Item.gameId==game-1')}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);

    for (const it of res.body.data) {
      expect(it.game).toBe('Game 1');
    }

    const wrong = res.body.data.find((x: any) => x.game !== 'Game 1');
    expect(wrong).toBeUndefined();
  });

  it('should return only category=item-category-1 store items', async () => {
    const res = await request(app)
      .get(`/store/items?query=${encodeURIComponent('Item.categoryId==item-category-1')}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThan(0);

    for (const it of res.body.data) {
      expect(it.category).toBe('item-catgory-1');
    }

    const wrong = res.body.data.find((x: any) => x.category !== 'item-catgory-1');
    expect(wrong).toBeUndefined();
  });
});
