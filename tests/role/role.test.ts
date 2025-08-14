import app from '../../src/app';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { resetDatabase } from '../utils/resetDatabase';
import { roleSeed } from './seed/role.start';
import request from 'supertest';

// TODO: /roles/:id/permissions testleri eksik

let permissionUser: {
  idToken: string;
  localId: string;
};
let regularUser: {
  idToken: string;
  localId: string;
};

beforeAll(async () => {
  await resetDatabase();
  await roleSeed();

  permissionUser = await signInTestUser('update-permission-user@cryptohighway.com', 'Test1234!');

  regularUser = await signInTestUser('user@cryptohighway.com', 'Test1234!');
}, 60000);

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
};

describe('POST /roles', () => {
  it('should create role with authorized and return 201', async () => {
    const user = permissionUser;

    const res = await request(app)
      .post('/roles')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createRole);

    expect(res.status).toBe(201);
    expect(res.body.name).toBe(createRole.name);
    expect(res.body.status).toBe(createRole.status);
  });

  it('shouldnt create role dublicate name', async () => {
    const user = permissionUser;

    const res = await request(app)
      .post('/roles')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createRole);

    expect(res.status).toBe(409);
  });

  it('shouldnt create role if role is not valid and return 400', async () => {
    const user = permissionUser;

    const res = await request(app)
      .post('/roles')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createInvalidRole);

    expect(res.status).toBe(400);
  });

  it('should not create role and return 403 if user is unauthorized', async () => {
    const user = regularUser;

    const res = await request(app)
      .post('/roles')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createInvalidRole);

    expect(res.status).toBe(403);
  });
});

describe('PUT /roles', () => {
  it('should return 200 and update role with authorized', async () => {
    const user = permissionUser;

    const resCreate = await request(app)
      .post('/roles')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createRole2);

    expect(resCreate.status).toBe(201);

    const resUpdate = await request(app)
      .put('/roles/' + resCreate.body.id)
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedRole);

    expect(resUpdate.status).toBe(200);
    expect(resUpdate.body.name).toBe('UPDATED_ROLE');
    expect(resUpdate.body.status).toBe('ACTIVE');
  });

  it('should return 404 if role is not found', async () => {
    const user = permissionUser;

    const res = await request(app)
      .put('/roles/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedRole);

    expect(res.status).toBe(404);
  });

  it('should return 400 if role is not valid', async () => {
    const user = permissionUser;

    const res = await request(app)
      .put('/roles/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send({ status: 'invalidstatus' });

    expect(res.status).toBe(400);
  });

  it('should return 403 if user is unauthorized', async () => {
    const user = regularUser;

    const res = await request(app)
      .put('/roles/' + 'deneme')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(updatedRole);

    expect(res.status).toBe(403);
  });
});

describe('DELETE /roles', () => {
  it('should delete role and return 204', async () => {
    const user = permissionUser;

    const res = await request(app)
      .delete('/roles/66666666-6666-6666-6666-666666666666')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(204);

    const getRes = await request(app)
      .get('/roles/66666666-6666-6666-6666-666666666666')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(getRes.status).toBe(404);
  });

  it('shouldnt delete role and return 404 with invalid id', async () => {
    const user = permissionUser;

    const res = await request(app)
      .delete('/roles/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
  });

  it('shouldnt delete role and return 403 with unauthz', async () => {
    const user = regularUser;

    const res = await request(app)
      .delete('/roles/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(403);
  });
});

describe('GET /roles', () => {
  it('should return 200 with id', async () => {
    const user = permissionUser;

    const res = await request(app)
      .get('/roles/11111111-1111-1111-1111-111111111111')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('USER');
    expect(res.body.data.status).toBe('ACTIVE');
    expect(res.body.includes).toBeUndefined();
  });

  it('should return 200 with id includes = permissions and users', async () => {
    const user = permissionUser;

    const res = await request(app)
      .get('/roles/11111111-1111-1111-1111-111111111111?includes=permissions,users')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe('USER');
    expect(res.body.data.status).toBe('ACTIVE');
    expect(res.body.includes).toBeDefined();
    expect(res.body.includes.permissions).toBeDefined();
    expect(res.body.includes.users).toBeDefined();
  });

  it('should return 404 with not found id', async () => {
    const user = permissionUser;

    const res = await request(app)
      .get('/roles/deneme')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(404);
  });

  it('should return 403 with unauthorized user', async () => {
    const user = regularUser;

    const res = await request(app)
      .get('/roles/11111111-1111-1111-1111-111111111111')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(403);
  });

  it('should return 200 and role list', async () => {
    const user = permissionUser;

    const res = await request(app).get('/roles').set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
  });

  it('should return 200 and role list with page and size query', async () => {
    const user = permissionUser;

    const res = await request(app)
      .get('/roles?page=1&size=5')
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

  it('should return filtered and sorted roles by query and sort with default page and size', async () => {
    const user = permissionUser;

    const res = await request(app)
      .get('/roles?query=name==USER&sort=name:desc')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);
    expect(res.body.totalItems).toBeGreaterThanOrEqual(1);

    expect(res.body.items[0].data.name).toBe('USER');
  });

  it('should return roles filtered by search param with default page and size', async () => {
    const user = permissionUser;

    const res = await request(app)
      .get('/roles?search=ROLE')
      .set('Authorization', `Bearer ${user.idToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.items)).toBe(true);
    expect(res.body.page).toBe(1);
    expect(res.body.size).toBe(10);

    res.body.items.forEach((role: any) => {
      expect(role.data.name).toContain('ROLE');
      expect(['ACTIVE', 'INACTIVE']).toContain(role.data.status); // Örnek status kontrolü
    });
  });

  it('returns roles with permissions when includes=permissions and users', async () => {
    const user = permissionUser;

    const res = await request(app)
      .get('/roles?includes=permissions,users')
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
      expect(item.includes).toHaveProperty('permissions');
      expect(item.includes).toHaveProperty('users');
    });
  });
});
