import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { refinementTestSeed } from './seed/refinement.start';
import { resetDatabase } from '../utils/resetDatabase';

type TestUser = {
  idToken: string;
  localId: string;
};

const USER_1_ID = 'LYoOFYZey8YU7c7rIoGTCw5QpJU2';

let user1: TestUser;

const auth = (user: TestUser) => `Bearer ${user.idToken}`;

/** Helper: Get user's gold quantity */
async function getGoldQuantity(userId: string): Promise<number> {
  const goldItem = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  const userGold = await prisma.userItem.findUnique({
    where: { user_item_unique_user_item: { userId, itemId: goldItem!.id, level: 0 } }
  });
  return userGold?.quantity ?? 0;
}

/** Helper: Get USD balance of a specific pool */
async function getUsdBalance(userId: string, pool: 'MAIN' | 'ACTIVITY'): Promise<number> {
  const memoryCore = await prisma.memoryCore.findUnique({ where: { userId } });
  const pb = await prisma.memoryCorePoolBalance.findUnique({
    where: { memoryCoreId_pool: { memoryCoreId: memoryCore!.id, pool } }
  });
  return Number(pb?.usdBalance ?? 0);
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await refinementTestSeed();

  user1 = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

describe('GET /refinement/blueprints', () => {
  it('should return all item blueprints inside data wrapper', async () => {
    const res = await request(app)
      .get('/refinement/blueprints')
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    expect(res.body.data.ULTIMATE_MASTER).toBeDefined();
    expect(res.body.data.CPS_MASTER).toBeDefined();
    expect(res.body.data.MUGETSU_MASTER).toBeDefined();
  });
});

describe('GET /refinement/preview/:userItemId', () => {
  it('should return 400 if item has no blueprint', async () => {
    const item = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'NOT_REFINEABLE' } }
    });

    const res = await request(app)
      .get(`/refinement/preview/${item!.id}`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('not refineable');
  });

  it('should return valid preview for standard level (+0)', async () => {
    const item = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'ULTIMATE_MASTER' }, level: 0 }
    });

    const res = await request(app)
      .get(`/refinement/preview/${item!.id}`)
      .set('Authorization', auth(user1));

    expect(res.status).toBe(200);
    expect(res.body.data.currentLevel).toBe(0);
    expect(res.body.data.nextLevel).toBe(1);
    expect(res.body.data.baseChance).toBe(100);
    expect(res.body.data.usdCost).toBe(1000);
    expect(res.body.data.goldCost).toBe(1);
    expect(res.body.data.requiresMaterial).toBe(false);
  });
});

describe('POST /refinement/refine - Economy & Material Verification', () => {
  
  it('should decrease USD (Activity/Main) and Gold after successful standard refinement', async () => {
    const item = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'ULTIMATE_MASTER' }, level: 0 }
    });

    const initialGold = await getGoldQuantity(USER_1_ID);
    const initialUsd = await getUsdBalance(USER_1_ID, 'MAIN');

    const res = await request(app)
      .post('/refinement/refine')
      .set('Authorization', auth(user1))
      .send({ userItemId: item!.id });

    expect(res.status).toBe(200);
    expect(res.body.data.success).toBe(true);

    const finalGold = await getGoldQuantity(USER_1_ID);
    expect(finalGold).toBe(initialGold - res.body.data.costPaid.goldAmount);

    const finalUsd = await getUsdBalance(USER_1_ID, 'MAIN');
    expect(finalUsd).toBe(initialUsd - res.body.data.costPaid.usdAmount);

    const upgraded = await prisma.userItem.findUnique({
      where: { user_item_unique_user_item: { userId: USER_1_ID, itemId: item!.itemId, level: 1 } }
    });
    expect(upgraded).toBeTruthy();
  });

  it('should decrease Copy Scroll quantity after paragon refinement attempt', async () => {
    const item = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'ULTIMATE_MASTER' }, level: 10 }
    });
    const copyScroll = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'REFINEMENT_COPY_SCROLL' } }
    });

    const initialScrollQty = copyScroll!.quantity;

    const res = await request(app)
      .post('/refinement/refine')
      .set('Authorization', auth(user1))
      .send({
        userItemId: item!.id,
        useCopyItem: true,
        copyItemUserItemId: copyScroll!.id
      });

    expect(res.status).toBe(200);

    const updatedScroll = await prisma.userItem.findUnique({ where: { id: copyScroll!.id } });
    const finalScrollQty = updatedScroll?.quantity ?? 0;
    expect(finalScrollQty).toBe(initialScrollQty - 1);
  });

  it('should handle level drop and still consume materials/cost on paragon failure', async () => {
    const baseItem = await prisma.item.findUnique({ where: { itemCode: 'ULTIMATE_MASTER' } });
    
    // Use upsert to avoid unique constraint failure if level 11 already exists
    const itemAt11 = await prisma.userItem.upsert({
      where: {
        user_item_unique_user_item: {
          userId: USER_1_ID,
          itemId: baseItem!.id,
          level: 11,
        }
      },
      update: { quantity: 1 },
      create: { userId: USER_1_ID, itemId: baseItem!.id, level: 11, quantity: 1 }
    });

    const copyScroll = await prisma.userItem.findFirst({
      where: { userId: USER_1_ID, item: { itemCode: 'REFINEMENT_COPY_SCROLL' } }
    });

    const initialGold = await getGoldQuantity(USER_1_ID);
    const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0.99);

    const res = await request(app)
      .post('/refinement/refine')
      .set('Authorization', auth(user1))
      .send({
        userItemId: itemAt11.id,
        useCopyItem: true,
        copyItemUserItemId: copyScroll!.id
      });

    expect(res.status).toBe(200);
    expect(res.body.data.success).toBe(false);
    expect(res.body.data.newLevel).toBe(10);
    expect(res.body.data.message).toContain('Level Dropped');

    const finalGold = await getGoldQuantity(USER_1_ID);
    expect(finalGold).toBe(initialGold - res.body.data.costPaid.goldAmount);

    randomSpy.mockRestore();
  });
});
