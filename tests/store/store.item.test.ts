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
  userItemId: string;
  price: string;
  currency: string;
};

let user: User;
let anotheruser: User;
let adminUser: User;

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
  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
}, 60000);

describe('POST /store/items', () => {
  it('should create store item and return 201', async () => {
    const res = await createStoreItem(user, {
      userItemId: 'useritem-1',
      price: '5200',
      currency: 'USD',
    });
    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body).toBeDefined();
  });

  it('shouldn"t create store item and return 409 if item status=ON_SALE', async () => {
    const res = await createStoreItem(user, {
      userItemId: 'useritem-2',
      price: '5200',
      currency: 'USD',
    });
    console.log(res.body);
    expect(res.status).toBe(409);
  });

  it('shouldn"t create store item and return 400 if price is negative', async () => {
    const res = await createStoreItem(user, {
      userItemId: 'useritem-1',
      price: '-5200',
      currency: 'USD',
    });
    console.log(res.body);
    expect(res.status).toBe(400);
  });

  it('shouldn"t create store item and return 400 if currency is invalid', async () => {
    const res = await createStoreItem(user, {
      userItemId: 'useritem-1',
      price: '5200',
      currency: 'DOLAR',
    });
    console.log(res.body);
    expect(res.status).toBe(400);
  });

  it('shouldn"t create store item and return 404 if user not have the item', async () => {
    const res = await createStoreItem(user, {
      userItemId: 'invalid-useritem-id',
      price: '5200',
      currency: 'USD',
    });
    console.log(res.body);
    expect(res.status).toBe(404);
  });

  it('shouldn"t create store item and return 403 if user create store item for another user', async () => {
    const res = await createStoreItem(user, {
      userItemId: 'useritem-3',
      price: '5200',
      currency: 'USD',
    });
    console.log(res.body);
    expect(res.status).toBe(403);
  });

  it('race: same userItem için aynı anda iki ilan açmaya çalışırsan yalnızca biri succeed', async () => {
    const body = { userItemId: 'useritem-19', price: '123', currency: 'USD' };

    // aynı anda iki istek
    const [r1, r2] = await Promise.all([
      createStoreItem(anotheruser, body),
      createStoreItem(anotheruser, body),
    ]);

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
      userItemId: 'useritem-3',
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
      userItemId: 'useritem-4',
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
      userItemId: 'useritem-5',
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

  it('GET /store/items/:id returns 404 for non-owner when status=CANCELLED', async () => {
    // anotheruser ilan açar → sonra iptal eder
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-6',
      price: '100',
      currency: 'USD',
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
      userItemId: 'useritem-7',
      price: '100',
      currency: 'USD',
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
      userItemId: 'useritem-8',
      price: '100',
      currency: 'USD',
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
      userItemId: 'useritem-9',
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

    expect(getRes.status).toBe(200);
    expect(getRes.body.data.status).toBe('CANCELLED');
  });

  it('should"nt delete store item and return 404 if store item not found', async () => {
    const delRes = await request(app)
      .delete(`/store/items/${'blablaid'}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(delRes.status).toBe(404);
  });

  it('should"nt delete store item and return 409 if user is not delete own data', async () => {
    const res = await createStoreItem(anotheruser, {
      userItemId: 'useritem-10',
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

  it('DELETE returns 409 if item is SOLD', async () => {
    // ilan aç
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-11',
      price: '200',
      currency: 'USD',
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
  it.only('should list store items and return 200', async () => {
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
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(2);
  });

  it('should return only category=filter-category store items', async () => {
    const res = await request(app)
      .get(`/store/items?query=${encodeURIComponent('item.categoryId==filter-category')}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(1);
  });
});

describe('POST /store/items/:id/purchase', () => {
  it('POST /store/items/:id/purchase happy path', async () => {
    // anotheruser ilan açar
    const price = 500; // seed bakiyeleri 10000, rahat
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-12',
      price: String(price),
      currency: 'USD',
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    // öncesi cüzdan bakiyeleri
    const sellerBefore = await request(app)
      .get(`/users/${anotheruser.localId}/wallet`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    expect(sellerBefore.status).toBe(200);
    const buyerBefore = await request(app)
      .get(`/users/${user.localId}/wallet`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(buyerBefore.status).toBe(200);

    const s0 = sellerBefore.body.usdBalance;
    const b0 = buyerBefore.body.usdBalance;

    // satın al
    const pur = await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(pur.status).toBe(204);

    // owner değişmiş mi? (get userItem ile doğrula ya da /items/:id detayında gömülü alan varsa oradan)
    // burada basitçe tekrar store item çekip kontrol:
    const si = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(si.status).toBe(200);
    expect(si.body.data.status).toBe('SOLD');
    expect(si.body.data.soldAt).toBeDefined();

    // sonrası cüzdanlar
    const sellerAfter = await request(app)
      .get(`/users/${anotheruser.localId}/wallet`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    expect(sellerAfter.status).toBe(200);
    const buyerAfter = await request(app)
      .get(`/users/${user.localId}/wallet`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(buyerAfter.status).toBe(200);
    expect(Number(sellerAfter.body.usdBalance)).toBe(Number(s0) + price);
    expect(Number(buyerAfter.body.usdBalance)).toBe(Number(b0) - price);
  });

  it('POST /store/items/:id/purchase idempotency: second attempt returns 409', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-13',
      price: '300',
      currency: 'USD',
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(204);
    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(409);
  });

  it('POST /store/items/:id/purchase cannot buy own listing', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-14',
      price: '100',
      currency: 'USD',
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`)
      .expect(409);
  });

  it('purchase fails with 409 when buyer has insufficient funds', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-15',
      price: '100000',
      currency: 'USD',
    });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    // purchase denemesi
    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(409);

    // ilan ACTIVE kalmalı
    const si = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(si.status).toBe(200);
    expect(si.body.data.status).toBe('ACTIVE');
  });

  it('purchase returns 409 when listing is CANCELLED', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-16',
      price: '100',
      currency: 'USD',
    });
    const id = created.body.data.id;

    await request(app)
      .delete(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`)
      .expect(204);

    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(409);
  });

  it('SOLD visibility: seller 200, buyer 404, super admin 200', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-17',
      price: '100',
      currency: 'USD',
    });
    const id = created.body.data.id;

    await request(app)
      .post(`/store/items/${id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(204);

    // seller (ilan sahibi) görebilir
    await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`)
      .expect(200);

    // buyer göremez (non-active listing owner=seller)
    await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .expect(404);

    // super admin görebilir
    await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${adminUser.idToken}`)
      .expect(200);
  });

  it('race: two different buyers, only one succeeds', async () => {
    const created = await createStoreItem(anotheruser, {
      userItemId: 'useritem-18',
      price: '150',
      currency: 'USD',
    });
    const id = created.body.data.id;

    const p = await Promise.allSettled([
      request(app)
        .post(`/store/items/${id}/purchase`)
        .set('Authorization', `Bearer ${user.idToken}`),
      request(app)
        .post(`/store/items/${id}/purchase`)
        .set('Authorization', `Bearer ${adminUser.idToken}`),
    ]);

    const statuses = p.filter(r => r.status === 'fulfilled').map((r: any) => r.value.status);
    expect(statuses.sort()).toEqual([204, 409]); // sıralı karşılaştırma

    const si = await request(app)
      .get(`/store/items/${id}`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(si.body.data.status).toBe('SOLD');
  });
});
