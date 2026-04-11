import { resetDatabase } from '../utils/resetDatabase';
import { storeSeed } from './seed/store.start';
import { seed } from '../seed/seed.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import app from '../../src/app';
import request from 'supertest';

let adminUser: {
  idToken: string;
  localId: string;
};
let user: {
  idToken: string;
  localId: string;
};
let anotherUser: {
  idToken: string;
  localId: string;
};

type CreateStoreItem = {
  userItemId: string;
  price: string;
  currency: string;
  quantity?: number;
  note?: string;
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await storeSeed();
  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  anotherUser = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
}, 60000);

const createStoreItem = async (
  user: { idToken: string; localId: string },
  body: CreateStoreItem,
) => {
  const { quantity = 1, ...rest } = body;
  return await request(app)
    .post('/store/items')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send({ ...rest, quantity });
};

describe('POST /store/items/:id/bid', () => {
  it('should create a bid', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
      currency: 'USD',
    });
    expect(response.status).toBe(201);
    const storeItem = response.body.data;

    const getMemoryCoreResponseBefore = await request(app)
      .get(`/users/${user.localId}/memoryCore`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(getMemoryCoreResponseBefore.status).toBe(200);
    const usdBalanceBefore = getMemoryCoreResponseBefore.body.data.usdBalance;

    const bidResponse = await request(app)
      .post(`/store/items/${storeItem.id}/bid`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(201);

    const getBidResponse = await request(app)
      .get(`/users/${user.localId}/store/bids`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(getBidResponse.status).toBe(200);
    expect(getBidResponse.body.data).toBeDefined();
    const data = getBidResponse.body.data;
    console.log(data);
    expect(data.length).toBe(1);
    expect(data[0].id).toBe(bidResponse.body.data.id);
    expect(data[0].bid).toBe('100');
    expect(data[0].currency).toBe('USD');
    expect(data[0].status).toBe('PLACED');

    const getMemoryCoreResponse = await request(app)
      .get(`/users/${user.localId}/memoryCore`)
      .set('Authorization', `Bearer ${user.idToken}`);
    expect(getMemoryCoreResponse.status).toBe(200);
    const usdBalanceAfter = getMemoryCoreResponse.body.data.usdBalance;
    expect(Number(usdBalanceAfter)).toBe(Number(usdBalanceBefore) - 100);
  });

  it('should not create a bid if the user has bid', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
      currency: 'USD',
    });
    expect(response.status).toBe(201);
    const bidResponse = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(201);
    const bidResponse2 = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse2.status).toBe(409);
  });

  it('should not create a bid if the user is the seller', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
      currency: 'USD',
    });
    expect(response.status).toBe(201);
    const bidResponse = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(409);
  });

  it('should not create a bid if the bid is higher than the price', async () => {
    const response = await createStoreItem(anotherUser, {
      userItemId: 'useritem-2',
      price: '5200',
      currency: 'USD',
    });
    expect(response.status).toBe(201);
    const bidResponse = await request(app)
      .post(`/store/items/${response.body.data.id}/bid`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`)
      .send({ bid: '6000' });
    expect(bidResponse.status).toBe(409);
  });

  it('should not create a bid if the item is not active', async () => {
    const bidResponse = await request(app)
      .post(`/store/items/sold-store-item-1/bid`)
      .set('Authorization', `Bearer ${anotherUser.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(404);
  });

  it('should cancel all open bids for an item and release reservations when the item is sold', async () => {
    // 0) Satın almadan önce cüzdan snapshot
    const beforeMemoryCoreResAdmin = await request(app)
      .get(`/users/${adminUser.localId}/memoryCore`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(beforeMemoryCoreResAdmin.status).toBe(200);

    const usdBalanceBefore = Number(beforeMemoryCoreResAdmin.body.data.usdBalance);
    const usdReservedBefore = Number(beforeMemoryCoreResAdmin.body.data.usdReserved);

    const bidResponse = await request(app)
      .post(`/store/items/purchase-1/bid`)
      .set('Authorization', `Bearer ${adminUser.idToken}`)
      .send({ bid: '100' });
    expect(bidResponse.status).toBe(201);

    const purchaseRes = await request(app)
      .post(`/store/items/purchase-1/purchase`)
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(purchaseRes.status).toBe(204);

    const afterMemoryCoreResAdmin = await request(app)
      .get(`/users/${adminUser.localId}/memoryCore`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(afterMemoryCoreResAdmin.status).toBe(200);

    const usdBalanceAfter = Number(afterMemoryCoreResAdmin.body.data.usdBalance);
    const usdReservedAfter = Number(afterMemoryCoreResAdmin.body.data.usdReserved);

    expect(usdReservedAfter).toBe(usdReservedBefore);

    expect(usdBalanceAfter).toBe(usdBalanceBefore);

    const bidsRes = await request(app)
      .get(`/users/${adminUser.localId}/store/bids?storeItemId=purchase-1`)
      .set('Authorization', `Bearer ${adminUser.idToken}`);
    expect(bidsRes.status).toBe(200);

    const bids: Array<{
      id: string;
      storeItemId: string;
      bidderId: string;
      bid: string;
      currency: 'USD' | 'PCS';
      status: string;
    }> = bidsRes.body.data.items ?? bidsRes.body.data ?? [];

    const myBid = bids.find(b => b.id === bidResponse.body.data.id);
    expect(myBid).toBeTruthy();
    expect(myBid!.storeItemId).toBe('purchase-1');
    expect(myBid!.status).toBe('SOLDOUT');
  });
});
