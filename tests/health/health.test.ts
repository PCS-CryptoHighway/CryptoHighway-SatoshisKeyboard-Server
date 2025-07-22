import request from 'supertest';
import app from '../../src/app';
import { resetDatabase } from '../utils/resetDatabase';

beforeAll(async () => {
  await resetDatabase();
}, 60000);

describe('/health endpoint', () => {
  it('should return status 200 and status: ok when everything is fine', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});
