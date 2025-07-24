import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { itemSeed } from './seed/item.start';
import request from 'supertest';

let adminUser: {
  idToken: string;
  localId: string;
};
let user: {
  idToken: string;
  localId: string;
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await itemSeed();

  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

const createdItem = {
  gameId: 'game-1',
  categoryId: 'item-category-1',
  name: 'Created Item',
  price: 9.99,
  currency: 'USD',
  image_url: 'https://placehold.co/200x200?text=Item+1',
  item_code: 'ITM_012',
  description: 'This is created item.',
  status: 'ACTIVE',
};

const createdItem2 = {
  gameId: 'game-1',
  categoryId: 'item-category-1',
  name: 'Created2 Item',
  price: 9.99,
  currency: 'USD',
  image_url: 'https://placehold.co/200x200?text=Item+1',
  item_code: 'ITM_013',
  description: 'This is created2 item.',
  status: 'ACTIVE',
};

const createdItemInvalid = {
  status: 'Invalid',
};

const updatedItem = {
  name: 'Updated Item',
  description: 'Updated Item Description',
};

describe('POST /items', () => {
  it('should create item with authorized and return 201', async () => {
    const user = adminUser;

    const res = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdItem);

    expect(res.status).toBe(201);
    expect(res.body.name).toBe(createdItem.name);
  });

  it('shouldnt create item with dublicate ITEM_CODE and return 409', async () => {
    const user = adminUser;

    const res = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdItem);

    expect(res.status).toBe(409);
  });

  it('shouldnt create item if item is not valid', async () => {
    const user = adminUser;

    const res = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdItemInvalid);

    expect(res.status).toBe(400);
  });

  it('shouldnt create item and return 403 if user is unauthorized', async () => {
    const res = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdItem);

    expect(res.status).toBe(403);
  });
});

describe('PUT /items', () => {
  it('should update item and return 200', async () => {
    const user = adminUser;

    const resCreate = await request(app)
      .post('/items')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createdItem2);

    expect(resCreate.status).toBe(201);

    const resUpdate = await request(app)
      .put('/items/' + resCreate.body.id)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedItem);

    expect(resUpdate.status).toBe(200);
    expect(resUpdate.body.name).toBe(updatedItem.name);
    expect(resUpdate.body.image_url).toBe(createdItem2.image_url);
  });

  it('should return 404 if item is not found', async () => {
    const user = adminUser;

    const res = await request(app)
      .put('/items/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedItem);

    expect(res.status).toBe(404);
  });

  it('should return 400 if item is not valid', async () => {
    const user = adminUser;

    const res = await request(app)
      .put('/items/' + 'update-item')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ status: 'invalidData' });

    expect(res.status).toBe(400);
  });

  it('should return 403 if user is unauthorized', async () => {
    const res = await request(app)
      .put('/items/' + 'update-item')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedItem);

    expect(res.status).toBe(403);
  });
});

describe('DELETE /items', () => {
  it('should delete item and return 204', async () => {
    const user = adminUser;

    const res = await request(app)
      .delete('/items/delete-item')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(204);

    const getRes = await request(app)
      .get('/items/delete-item')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(getRes.status).toBe(404);
  });

  it('shouldnt delete item and return 404 with invalid id', async () => {
    const user = adminUser;

    const res = await request(app)
      .delete('/items/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
  });

  it('shouldnt delete item and return 403 with unauthz', async () => {
    const res = await request(app)
      .delete('/items/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(403);
  });
});

describe('GET /items', () => {
  it('should return 200 with id', async () => {
    const res = await request(app)
      .get('/items/get-item')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Get Item');
    expect(res.body.includes).toBeUndefined();
  });

  it('should return 200 with id includes = game, category', async () => {
    const res = await request(app)
      .get('/items/get-item?includes=game, category')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('Get Item');
    expect(res.body.includes).toBeDefined();
    expect(res.body.includes.game).toBeDefined();
    expect(res.body.includes.category).toBeDefined();
  });

  it('should return 404 with not found id', async () => {
    const res = await request(app)
      .get('/items/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
  });

  it('should return 200 and item list', async () => {
    const res = await request(app).get('/items').set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it('should return 200 and item list with page and size query', async () => {
    const res = await request(app)
      .get('/items?page=1&size=5')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(5);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(5);
    expect(res.body.totalPages).toBeGreaterThanOrEqual(1);
    expect(typeof res.body.hasNextPage).toBe('boolean');
    expect(typeof res.body.hasPrevPage).toBe('boolean');
  });

  it('should return filtered and sorted items by query and sort with default page and size', async () => {
    const res = await request(app)
      .get('/items?query=name==Item 1&sort=(name) desc')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(1);

    expect(res.body.items[0].data.name).toBe('Item 1');
  });

  it('should return items filtered by search param with default page and size', async () => {
    const res = await request(app)
      .get('/items?search=item')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);

    res.body.items.forEach((category: any) => {
      expect(category.data.name).toBeDefined();
    });
  });

  it('should return 200 and item list with includes = game, category', async () => {
    const res = await request(app)
      .get('/items?includes=game, category')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    res.body.items.forEach((item: any) => {
      expect(item).toHaveProperty('includes');
      expect(item.includes).toHaveProperty('game');
      expect(item.includes).toHaveProperty('category');
    });
  });
});
