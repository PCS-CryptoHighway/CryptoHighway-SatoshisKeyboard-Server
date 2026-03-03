import request from 'supertest';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/health/health.servise', () => ({
  checkDb: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkFirebaseAdmin: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkRedis: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
}));

import app from '../../src/app';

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
