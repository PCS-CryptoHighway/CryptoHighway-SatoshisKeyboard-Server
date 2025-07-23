import app from '../../src/app';
import admin from '../../src/core/config/firebase';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { categorySeed } from './seed/category.start';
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
  await categorySeed();

  adminUser = await signInTestUser('adminuser@cryptohighway.com', 'Test1234!');
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

const createCategory = {
  name: 'Created Category',
};

const createCategory2 = {
  name: 'Created2 Category',
};

const createInvalidCategory = {
  status: 'Invalid Category',
};

const updatedCategory = {
  name: 'Updated Category',
};

describe('POST /categories', () => {
  it('should create category with authorized and return 201', async () => {
    const user = adminUser;

    const res = await request(app)
      .post('/categories')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createCategory);

    expect(res.status).toBe(201);
    expect(res.body.name).toBe(createCategory.name);
  });

  it('shouldnt create category with dublicate name and return 409', async () => {
    const user = adminUser;

    const res = await request(app)
      .post('/categories')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createCategory);

    expect(res.status).toBe(409);
  });

  it('shouldnt create category if category is not valid', async () => {
    const user = adminUser;

    const res = await request(app)
      .post('/categories')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createInvalidCategory);

    expect(res.status).toBe(400);
  });

  it('shouldnt create category and return 403 if user is unauthorized', async () => {
    const res = await request(app)
      .post('/categories')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createCategory);

    expect(res.status).toBe(403);
  });
});

describe('PUT /categories', () => {
  it('should update category and return 200', async () => {
    const user = adminUser;

    const resCreate = await request(app)
      .post('/categories')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createCategory2);

    expect(resCreate.status).toBe(201);

    const resUpdate = await request(app)
      .put('/categories/' + resCreate.body.id)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedCategory);

    expect(resUpdate.status).toBe(200);
    expect(resUpdate.body.name).toBe(updatedCategory.name);
  });

  it('should return 404 if category is not found', async () => {
    const user = adminUser;

    const res = await request(app)
      .put('/categories/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedCategory);

    expect(res.status).toBe(404);
  });

  it('should return 400 if category is not valid', async () => {
    const user = adminUser;

    const res = await request(app)
      .put('/categories/' + 'update-category')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ invalidData: 'invalidData' });

    expect(res.status).toBe(400);
  });

  it('should return 403 if user is unauthorized', async () => {
    const res = await request(app)
      .put('/categories/' + 'update-category')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedCategory);

    expect(res.status).toBe(403);
  });
});

describe('DELETE /categories', () => {
  it('should delete category and return 204', async () => {
    const user = adminUser;

    const res = await request(app)
      .delete('/categories/delete-category')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(204);

    const getRes = await request(app)
      .get('/categories/delete-category')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(getRes.status).toBe(404);
  });

  it('shouldnt delete category and return 404 with invalid id', async () => {
    const user = adminUser;

    const res = await request(app)
      .delete('/categories/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
  });

  it('shouldnt delete role and return 403 with unauthz', async () => {
    const res = await request(app)
      .delete('/categories/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(403);
  });
});

describe('GET /categories', () => {
  it('should return 200 with id', async () => {
    const res = await request(app)
      .get('/categories/item-category-1')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('item-category-1');
    expect(res.body.includes).toBeUndefined();
  });

  it('should return 200 with id includes = permissions and users', async () => {
    const res = await request(app)
      .get('/categories/item-category-1?includes=items')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('item-category-1');
    expect(res.body.includes).toBeDefined();
    expect(res.body.includes.items).toBeDefined();
  });

  it('should return 404 with not found id', async () => {
    const res = await request(app)
      .get('/categories/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
  });

  it('should return 200 and category list', async () => {
    const res = await request(app)
      .get('/categories')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it('should return 200 and category list with page and size query', async () => {
    const res = await request(app)
      .get('/categories?page=1&size=5')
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

  it('should return filtered and sorted categories by query and sort with default page and size', async () => {
    const res = await request(app)
      .get('/categories?query=name==item-category-1&sort=(name) desc')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(1);

    expect(res.body.items[0].data.name).toBe('item-category-1');
  });

  it('should return categories filtered by search param with default page and size', async () => {
    const res = await request(app)
      .get('/categories?search=item')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);

    res.body.items.forEach((category: any) => {
      expect(category.data.name).toBeDefined();
    });
  });

  it('returns categories with permissions when includes=permissions and users', async () => {
    const res = await request(app)
      .get('/categories?includes=items')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);

    expect(res.body).toHaveProperty('page');
    expect(res.body).toHaveProperty('size');
    expect(res.body).toHaveProperty('totalItems');
    expect(res.body).toHaveProperty('totalPages');
    expect(res.body).toHaveProperty('hasNextPage');
    expect(res.body).toHaveProperty('hasPrevPage');

    res.body.items.forEach((item: any) => {
      expect(item).toHaveProperty('includes');
      expect(item.includes).toHaveProperty('items');
    });
  });

  it('returns items with category id', async () => {
    const user = adminUser;
    const res = await request(app)
      .get('/categories/item-category-1/items')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(3);
  });
});
