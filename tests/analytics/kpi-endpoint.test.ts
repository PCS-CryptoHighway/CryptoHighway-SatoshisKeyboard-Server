/**
 * Ö-5 — GET /admin/kpi (2026-08-15). Mutasyon kanıtı: secret kontrolü
 * silinirse 401 testi düşer; live alanları kaldırılırsa shape testi düşer.
 */
import app from '../../src/app';
import request from 'supertest';

describe('Ö-5 — KPI okuma ucu', () => {
  it('secret olmadan 401', async () => {
    const res = await request(app).get('/admin/kpi');
    expect(res.status).toBe(401);
  });

  it('yanlış secret 401', async () => {
    const res = await request(app).get('/admin/kpi').set('X-Admin-Secret', 'yanlis');
    expect(res.status).toBe(401);
  });

  it('doğru secret → live özet + days serisi', async () => {
    process.env.ADMIN_API_SECRET = process.env.ADMIN_API_SECRET || 'test-secret';
    const res = await request(app)
      .get('/admin/kpi?days=7')
      .set('X-Admin-Secret', process.env.ADMIN_API_SECRET!);
    expect(res.status).toBe(200);
    expect(res.body.live).toHaveProperty('dauToday');
    expect(res.body.live.users).toHaveProperty('total');
    expect(res.body.live.preRegistrations).toHaveProperty('pending');
    expect(res.body.live.purchases).toHaveProperty('revenueUsd');
    expect(Array.isArray(res.body.days)).toBe(true);
  });
});
