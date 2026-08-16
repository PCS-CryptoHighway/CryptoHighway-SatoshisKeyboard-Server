import request from 'supertest';
import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { userSeed } from './seed/user.start';

type User = {
  idToken: string;
  localId: string;
};

let anotheruser: User;
let getuser: User;

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await userSeed();
  anotheruser = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
  getuser = await signInTestUser('getuser@cryptohighway.com', 'Test1234!');
}, 60000);

describe('GET /users/:id/store', () => {
  it('should return store items', async () => {
    const res = await request(app)
      .get(`/users/${getuser.localId}/store/items`)
      .set('Authorization', `Bearer ${getuser.idToken}`);
    const items = res.body.data;
    expect(res.status).toBe(200);
    expect(items).toBeDefined();
    expect(res.body.limit).toBe(20);
    expect(res.body.cursor).toBeDefined();
    console.log(items);
    for (const item of items) {
      expect(item.sellerId).toBe(getuser.localId);
      expect(item.quantity).toBeGreaterThan(0);
      expect(item.note).toBeDefined();
    }
  });

  it('should return store items with query', async () => {
    const res = await request(app)
      .get(`/users/${getuser.localId}/store/items?query=status==SOLD`)
      .set('Authorization', `Bearer ${getuser.idToken}`);
    const items = res.body.data;
    console.log(items);
    expect(res.status).toBe(200);
    expect(res.body.limit).toBe(20);
    expect(res.body.cursor).toBeDefined();
    expect(items).toBeDefined();
    expect(items.length).toBe(2);
    for (const item of items) {
      expect(item.status).toBe('SOLD');
      expect(item.soldAt).toBeDefined();
    }
  });

  it('should return store sales', async () => {
    const res = await request(app)
      .get(`/users/${getuser.localId}/store/sales`)
      .set('Authorization', `Bearer ${getuser.idToken}`);
    const sales = res.body.data;
    expect(res.status).toBe(200);
    expect(sales).toBeDefined();
    expect(sales.length).toBe(2);
  });

  it('should return store purchases', async () => {
    const res = await request(app)
      .get(`/users/${anotheruser.localId}/store/purchases`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    const purchases = res.body.data;
    expect(res.status).toBe(200);
    expect(purchases).toBeDefined();
    expect(purchases.length).toBe(2);
  });

  it('should return store bids', async () => {
    const res = await request(app)
      .get(`/users/${anotheruser.localId}/store/bids`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    const bids = res.body.data;
    console.log(bids);
    expect(res.status).toBe(200);
    expect(bids).toBeDefined();
    expect(bids.length).toBe(6);
    // `note` DEFTERDE YOK (2026-08-17): teklif artık MarketDeployment BUY emri
    // ve o tabloda not kolonu yok. Aynı gerçek create yolunda da yazılı
    // (`tests/store/store.item.test.ts`: "istek kabul edilir ama saklanmaz").
    // Bayat assertion gerçeğe hizalandı — gizlenmedi, DEĞİŞTİ.
    expect(bids[0].note).toBeUndefined();
    expect(res.body.limit).toBe(20);
    expect(res.body.cursor).toBeDefined();
  });

  it('should return store bids with query', async () => {
    const res = await request(app)
      .get(`/users/${anotheruser.localId}/store/bids?query=status==PLACED`)
      .set('Authorization', `Bearer ${anotheruser.idToken}`);
    const bids = res.body.data;
    console.log(bids);
    expect(res.status).toBe(200);
    expect(bids).toBeDefined();
    expect(bids.length).toBe(2);
    expect(res.body.limit).toBe(20);
    expect(res.body.cursor).toBeDefined();
  });

  it('should return store item bids', async () => {
    const res = await request(app)
      .get(`/users/${getuser.localId}/store/items/bids`)
      .set('Authorization', `Bearer ${getuser.idToken}`);
    const bids = res.body.data;
    console.log(bids);
    expect(res.status).toBe(200);
    expect(bids).toBeDefined();
  });

  it('should return store item bids with query', async () => {
    const res = await request(app)
      .get(`/users/${getuser.localId}/store/items/bids?query=status==PLACED`)
      .set('Authorization', `Bearer ${getuser.idToken}`);
    const bids = res.body.data;
    console.log(bids);
    expect(res.status).toBe(200);
    expect(bids).toBeDefined();
    for (const bid of bids) {
      expect(bid.status).toBe('PLACED');
    }
  });
});
