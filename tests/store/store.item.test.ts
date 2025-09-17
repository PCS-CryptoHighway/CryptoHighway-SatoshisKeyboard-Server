import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { storeItemSeed } from './seed/store.item.start';
import request from 'supertest';

let user: {
  idToken: string;
  localId: string;
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await storeItemSeed();

  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

describe('POST /store/items', () => {
  it('should create store item and return 201', async () => {
    const res = await request(app)
      .post('/store/items')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({
        itemId: 'item-1',
        price: '5200',
        currency: 'USD',
      });
    console.log(res.body);
    expect(res.status).toBe(201);
    expect(res.body).toBeDefined();
  });

  it('shouldn"t create store item and return 409 if item status=ON_SALE', async () => {
    const res = await request(app)
      .post('/store/items')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({
        itemId: 'item-1',
        price: '5200',
        currency: 'USD',
      });
    console.log(res.body);
    expect(res.status).toBe(409);
  });

  it('shouldn"t create store item and return 400 if price is negative', async () => {
    const res = await request(app)
      .post('/store/items')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({
        itemId: 'item-1',
        price: '-5200',
        currency: 'USD',
      });
    console.log(res.body);
    expect(res.status).toBe(400);
  });

  it('shouldn"t create store item and return 400 if currency is invalid', async () => {
    const res = await request(app)
      .post('/store/items')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({
        itemId: 'item-1',
        price: '5200',
        currency: 'DOLAR',
      });
    console.log(res.body);
    expect(res.status).toBe(400);
  });

  it('shouldn"t create store item and return 404 if user not have the item', async () => {
    const res = await request(app)
      .post('/store/items')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({
        itemId: 'item-2',
        price: '5200',
        currency: 'USD',
      });
    console.log(res.body);
    expect(res.status).toBe(404);
  });
});
