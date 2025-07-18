import request from 'supertest';
import app from '../../app';
import prisma from '../../core/config/db';

const createPermission = {
  resourceName: 'resource',
  action: 'PERMISSION',
};

const createInvalidPermission = {
  action: 'PERMISSION',
};

describe('POST /permissions', () => {
  it('should create permission with super admin', async () => {
    const user = global.testUsers['adminUser'];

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
    const user = global.testUsers['adminUser'];

    const res = await request(app)
      .post('/permissions')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createInvalidPermission);

    expect(res.status).toBe(400);
  });
  it('should not create permission and return 403 if user is unauthorized', async () => {
    const user = global.testUsers['user'];

    const res = await request(app)
      .post('/permissions')
      .set('Authorization', `Bearer ${user.idToken}`)
      .send(createInvalidPermission);

    expect(res.status).toBe(403);
  });
});
