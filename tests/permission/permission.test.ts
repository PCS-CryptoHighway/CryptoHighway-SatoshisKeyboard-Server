import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { permissionSeed } from './seed/permission.start';
import request from 'supertest';

beforeAll(async () => {
  await permissionSeed();
});

const createPermission = {
  resourceName: 'resource',
  action: 'PERMISSION',
};

const createPermission2 = {
  resourceName: 'resource',
  action: 'PERMISSION2',
};

const createInvalidPermission = {
  action: 'PERMISSION',
};

const updatedPermission = {
  action: 'UPDATED_PERMISSION',
};

describe('POST /permissions', () => {
  it('should create permission with authorized and return 201', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .post('/permissions')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createPermission);

    expect(res.status).toBe(201);
    expect(res.body.resourceName).toBe(createPermission.resourceName);
    expect(res.body.action).toBe(createPermission.action);
  });
  it('shouldnt create permission if permission is not valid and return 400', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .post('/permissions')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createInvalidPermission);

    expect(res.status).toBe(400);
  });
  it('should not create permission and return 403 if user is unauthorized', async () => {
    const user = await signInTestUser('user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .post('/permissions')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createInvalidPermission);

    expect(res.status).toBe(403);
  });
});

describe('PUT /permissions', () => {
  it('should return 200 and update permission with authorized', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const resCreate = await request(app)
      .post('/permissions')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createPermission2);

    expect(resCreate.status).toBe(201);

    const resUpdate = await request(app)
      .put('/permissions/' + resCreate.body.id)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedPermission);

    expect(resUpdate.status).toBe(200);
    expect(resUpdate.body.action).toBe('UPDATED_PERMISSION');
  });

  it('should return 404 if permission is not found', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .put('/permissions/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedPermission);

    expect(res.status).toBe(404);
  });

  it('should return 404 if permission is not found', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .put('/permissions/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedPermission);

    expect(res.status).toBe(404);
  });

  it('should return 403 if user is unauthorized', async () => {
    const user = await signInTestUser('user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .put('/permissions/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedPermission);

    expect(res.status).toBe(403);
  });
});

describe('GET /permissions', () => {
  it('should return 200 with id', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/permissions/13e8e1f62-7c2a-4e63-9b37-131313131313')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.resourceName).toBe('permission');
    expect(res.body.action).toBe('CREATE');
  });

  it('should return 404 with not found id', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/permissions/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
  });

  it('should return 403 with unauthorized user', async () => {
    const user = await signInTestUser('user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/permissions/13e8e1f62-7c2a-4e63-9b37-131313131313')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(403);
  });

  it('should return 200 and permission list', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/permissions')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
  });

  it('should return 200 and permission list with page and size query', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/permissions?page=1&size=5')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(5);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(5);
    expect(res.body.totalPages).toBeGreaterThanOrEqual(1);
    expect(typeof res.body.hasNextPage).toBe('boolean');
    expect(typeof res.body.hasPrevPage).toBe('boolean');
  });

  it('should return 200 and permission list with page and size query', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/permissions?page=1&size=5')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(5);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(5);
    expect(res.body.totalPages).toBeGreaterThanOrEqual(1);
    expect(typeof res.body.hasNextPage).toBe('boolean');
    expect(typeof res.body.hasPrevPage).toBe('boolean');
  });

  it('should return filtered and sorted permissions by query and sort with default page and size', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/permissions?query=action==CREATE&sort=(action) desc')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(1);

    expect(res.body.data[0].action).toBe('CREATE');
  });

  it('should return permissions filtered by search param with default page and size', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/permissions?search=READ')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);

    expect(res.body.data.some((p: any) => p.action === 'READ')).toBe(true);

    res.body.data.forEach((item: any) => {
      expect(item.action.includes('READ') || item.resourceName.includes('READ')).toBe(true);
    });
  });
});
