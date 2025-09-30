import request from 'supertest';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import app from '../../src/app';
import { storeSeed } from './seed/store.start';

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
  await storeSeed();

  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  anotheruser = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
}, 60000);

describe('Store Sale', () => {
  it('should create a store sale', async () => {
    const response = await createStoreItem(anotheruser, {
      userItemId: 'sale-test-1',
      price: '1500',
      currency: 'USD',
    });
    console.log(response.body);
    expect(response.status).toBe(201);
    expect(response.body).toBeDefined();
    const storeItem = response.body.data;
    const purchaseResponse = await request(app)
      .post(`/store/items/${storeItem.id}/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`);
    console.log(purchaseResponse.body);
    expect(purchaseResponse.status).toBe(204);

    const saleResponse = await request(app)
      .get(`/store/sales`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    console.log(saleResponse.body);
    expect(saleResponse.status).toBe(200);
    expect(saleResponse.body.data).toBeDefined();
    expect(saleResponse.body.data.length).toBe(1);
  });
});
