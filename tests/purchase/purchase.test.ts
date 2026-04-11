import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { purchaseSeed } from './seed/purchase.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import app from '../../src/app';
import request from 'supertest';

let user: {
  idToken: string;
  localId: string;
};

type PurchaseBody = {
  type: 'ITEM' | 'TOPUP';
  caravanItemId?: string;
  topupId?: string;
  receipt: string;
  provider: 'APPLE' | 'GOOGLE';
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await purchaseSeed();
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

const purchase = async (user: { idToken: string }, body: PurchaseBody) => {
  return await request(app)
    .post('/purchases')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send(body);
};

const getUserItems = async (
  user: {
    idToken: string;
    localId: string;
  },
  itemId: string,
) => {
  const response = await request(app)
    .get(`/users/${user.localId}/items?query=itemId==${itemId}`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log('User Items', { user: user.localId, items: response.body.data });
  return response.body.data[0] ?? null;
};

const getUserMemoryCore = async (user: { idToken: string; localId: string }) => {
  const response = await request(app)
    .get(`/users/${user.localId}/memoryCore`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log('User MemoryCore', { user: user.localId, memoryCore: response.body.data });
  return response.body.data;
};

describe('POST /purchases', () => {
  it('POST /purchases happy path for item', async () => {
    const item = await getUserItems(user, 'item-001');
    expect(item).toBeNull();
    const res = await purchase(user, {
      type: 'ITEM',
      caravanItemId: 'caravan-item-001',
      receipt: 'valid',
      provider: 'APPLE',
    });
    expect(res.status).toBe(200);
    const afterItem = await getUserItems(user, 'item-001');
    expect(afterItem).toBeDefined();
    expect(afterItem.quantity).toBe(1);
  });

  it('POST /purchases happy path for topup', async () => {
    const memoryCore = await getUserMemoryCore(user);
    const usdBalance = Number(memoryCore.usdBalance);
    const res = await purchase(user, {
      type: 'TOPUP',
      topupId: 'topup-001',
      receipt: 'valid',
      provider: 'APPLE',
    });
    expect(res.status).toBe(200);
    const afterMemoryCore = await getUserMemoryCore(user);
    const afterUsdBalance = Number(afterMemoryCore.usdBalance);
    expect(afterUsdBalance).toBe(usdBalance + 100);
  });

  it('POST /purchases failed path for invalid receipt', async () => {
    const item = await getUserItems(user, 'item-001');
    expect(item).toBeDefined();
    expect(item.quantity).toBe(1);
    const res = await purchase(user, {
      type: 'ITEM',
      caravanItemId: 'caravan-item-001',
      receipt: 'invalid',
      provider: 'APPLE',
    });
    expect(res.status).toBe(400);
    const afterItem = await getUserItems(user, 'item-001');
    expect(afterItem).toBeDefined();
    expect(afterItem.quantity).toBe(1);
  });

  it('POST /purchases failed path for invalid topup', async () => {
    const memoryCore = await getUserMemoryCore(user);
    const usdBalance = Number(memoryCore.usdBalance);
    const res = await purchase(user, {
      type: 'TOPUP',
      topupId: 'topup-001',
      receipt: 'invalid',
      provider: 'APPLE',
    });
    expect(res.status).toBe(400);
    const afterMemoryCore = await getUserMemoryCore(user);
    const afterUsdBalance = Number(afterMemoryCore.usdBalance);
    expect(afterUsdBalance).toBe(usdBalance);
  });

  it('POST /purchases failed path for invalid caravan item', async () => {
    const res = await purchase(user, {
      type: 'ITEM',
      caravanItemId: 'invalid-caravan-item-id',
      receipt: 'valid',
      provider: 'APPLE',
    });
    expect(res.status).toBe(404);
    const afterItem = await getUserItems(user, 'item-001');
    expect(afterItem.quantity).toBe(1);
  });

  it('POST /purchases failed path for invalid topup', async () => {
    const memoryCore = await getUserMemoryCore(user);
    const usdBalance = Number(memoryCore.usdBalance);
    const res = await purchase(user, {
      type: 'TOPUP',
      topupId: 'invalid-topup-id',
      receipt: 'valid',
      provider: 'APPLE',
    });
    expect(res.status).toBe(404);
    const afterMemoryCore = await getUserMemoryCore(user);
    const afterUsdBalance = Number(afterMemoryCore.usdBalance);
    expect(afterUsdBalance).toBe(usdBalance);
  });

  it('POST /purchases failed path for invalid body', async () => {
    const memoryCore = await getUserMemoryCore(user);
    const usdBalance = Number(memoryCore.usdBalance);
    const res = await purchase(user, {
      type: 'INVALID' as 'ITEM' | 'TOPUP',
      topupId: 'invalid-topup-id',
      receipt: 'valid',
      provider: 'INVALID' as 'APPLE' | 'GOOGLE',
    });
    expect(res.status).toBe(400);
    const afterMemoryCore = await getUserMemoryCore(user);
    const afterUsdBalance = Number(afterMemoryCore.usdBalance);
    expect(afterUsdBalance).toBe(usdBalance);
  });
});
