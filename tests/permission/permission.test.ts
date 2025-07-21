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

const createInvalidPermission = {
  action: 'PERMISSION',
};

describe('POST /permissions', () => {
  it('should create permission with super admin', async () => {
    const user = await signInTestUser('superadminuser@cryptohighway.com', 'Test1234!');

    const res = await request(app)
      .post('/permissions')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createPermission);

    console.log(res);

    expect(res.status).toBe(201);
    expect(res.body.resourceName).toBe(createPermission.resourceName);
    expect(res.body.action).toBe(createPermission.action);
  });
  it('should not create if not valid permission with super admin', async () => {
    const user = await signInTestUser('superadminuser@cryptohighway.com', 'Test1234!');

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
