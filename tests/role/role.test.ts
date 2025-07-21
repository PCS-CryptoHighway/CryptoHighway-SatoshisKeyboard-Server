import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { roleSeed } from './seed/role.start';
import request from 'supertest';

beforeAll(async () => {
  await roleSeed();
});

const createRole = {
  name: 'ROLE',
  status: 'ACTIVE',
};

const createRole2 = {
  name: 'ROLE2',
  status: 'ACTIVE',
};

const createInvalidRole = {
  action: 'ROLE',
};

const updatedRole = {
  name: 'UPDATED_ROLE',
  status: 'INACTIVE',
};

describe('POST /roles', () => {
  it('should create role with authorized and return 201', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .post('/roles')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createRole);

    expect(res.status).toBe(201);
    expect(res.body.name).toBe(createRole.name);
    expect(res.body.status).toBe(createRole.status);
  });
  it('shouldnt create role double name', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .post('/roles')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createRole);

    expect(res.status).toBe(400);
  });
  it('shouldnt create role if role is not valid and return 400', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .post('/roles')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createInvalidRole);

    expect(res.status).toBe(400);
  });
  it('should not create role and return 403 if user is unauthorized', async () => {
    const user = await signInTestUser('user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .post('/roles')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createInvalidRole);

    expect(res.status).toBe(403);
  });
});

describe('PUT /roles', () => {
  it('should return 200 and update role with authorized', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const resCreate = await request(app)
      .post('/roles')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createRole);

    expect(resCreate.status).toBe(201);

    const resUpdate = await request(app)
      .put('/roles/' + resCreate.body.id)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedRole);

    expect(resUpdate.status).toBe(200);
    expect(resUpdate.body.name).toBe('UPDATED_ROLE');
    expect(resUpdate.body.status).toBe('INACTIVE');
  });

  it('should return 404 if permission is not found', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .put('/roles/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedRole);

    expect(res.status).toBe(404);
  });

  it('should return 404 if permission is not found', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .put('/roles/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedRole);

    expect(res.status).toBe(404);
  });

  it('should return 403 if user is unauthorized', async () => {
    const user = await signInTestUser('user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .put('/roles/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedRole);

    expect(res.status).toBe(403);
  });
});

describe('GET /roles', () => {
  it('should return 200 with id', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/roles/11111111-1111-1111-1111-111111111111')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('USER');
    expect(res.body.status).toBe('ACTIVE');
  });

  it('should return 404 with not found id', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/roles/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
  });

  it('should return 403 with unauthorized user', async () => {
    const user = await signInTestUser('user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/roles/11111111-1111-1111-1111-111111111111')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(403);
  });

  it('should return 200 and role list', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app).get('/roles').set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
  });

  it('should return 200 and role list with page and size query', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/roles?page=1&size=5')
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

  it('should return 200 and role list with page and size query', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/roles?page=1&size=5')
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

  it('should return filtered and sorted roles by query and sort with default page and size', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/roles?query=action==CREATE&sort=(action) desc')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(1);

    expect(res.body.data[0].action).toBe('CREATE');
  });

  it('should return roles filtered by search param with default page and size', async () => {
    const user = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .get('/roles?search=READ')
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
