/**
 * Ö-5 — GET /admin/kpi (2026-08-15). Mutasyon kanıtı: secret kontrolü
 * silinirse 401 testi düşer; live alanları kaldırılırsa shape testi düşer.
 */
import app from '../../src/app';
import request from 'supertest';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';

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

  it('🔴 TUTARI BİLİNMEYEN satış "0 gelir" diye SUNULAMAZ', async () => {
    // PROD'DA YAŞANAN (2026-08-19): bu blok `{ completed: 9, revenueUsd: 0 }`
    // basıyordu. Dokuz satış, sıfır dolar — okuyan kişi bunu "kimse ödemiyor"
    // diye okur ve YANILIR: dokuzunun da tutarı BİLİNMİYORDU. SQL `SUM(NULL)`ı
    // sessizce yutuyordu; sayı yalan değil EKSİK söylüyordu.
    //
    // Mutasyon kanıtı: `revenueUnknownPurchases` alanı ya da `revenueNote`
    // silinirse bu test düşer.
    await resetDatabase();
    const user = await prisma.user.create({
      data: {
        id: 'u-kpi-unknown',
        username: 'ukpiunknown',
        email: 'u-kpi-unknown@cryptohighway.test',
        provider: 'password',
        platform: 'IOS',
        identities: {},
        status: 'ACTIVE',
      },
    });
    await prisma.purchase.create({
      data: {
        userId: user.id,
        provider: 'APPLE',
        transactionId: 'kpi-unknown-1',
        status: 'COMPLETED',
        type: 'TOPUP',
        priceUsd: null,
      },
    });

    process.env.ADMIN_API_SECRET = process.env.ADMIN_API_SECRET || 'test-secret';
    const res = await request(app)
      .get('/admin/kpi')
      .set('X-Admin-Secret', process.env.ADMIN_API_SECRET!);

    const p = res.body.live.purchases;
    expect(p.completed).toBe(1);
    expect(p.revenueUsd).toBe(0);
    // …ama o 0 ARTIK ÇIPLAK DEĞİL: kaç satırdan geldiği ve kaçının
    // bilinmediği yanında duruyor.
    expect(p.revenueFromPurchases).toBe(0);
    expect(p.revenueUnknownPurchases).toBe(1);
    expect(p.revenueNote).toContain('BİLİNMİYOR');
  });

  it('tutarı bilinen satışta uyarı notu ÇIKMAZ — yanlış alarm yok', async () => {
    await resetDatabase();
    const user = await prisma.user.create({
      data: {
        id: 'u-kpi-known',
        username: 'ukpiknown',
        email: 'u-kpi-known@cryptohighway.test',
        provider: 'password',
        platform: 'IOS',
        identities: {},
        status: 'ACTIVE',
      },
    });
    await prisma.purchase.create({
      data: {
        userId: user.id,
        provider: 'APPLE',
        transactionId: 'kpi-known-1',
        status: 'COMPLETED',
        type: 'TOPUP',
        priceUsd: 4.99,
        // ⚠ CANLILIK BİLEREK VERİLİYOR (2026-08-28). `isTest` boş kalırsa satır
        // "canlılığı bilinmeyen" olur, `revenueUsd` 0 döner ve bu test sessizce
        // konusunu değiştirir. Testin konusu FİYAT NOTU; canlılık ayrı süitin.
        isTest: false,
      },
    });

    process.env.ADMIN_API_SECRET = process.env.ADMIN_API_SECRET || 'test-secret';
    const res = await request(app)
      .get('/admin/kpi')
      .set('X-Admin-Secret', process.env.ADMIN_API_SECRET!);

    const p = res.body.live.purchases;
    expect(p.revenueUsd).toBe(4.99);
    expect(p.revenueFromPurchases).toBe(1);
    expect(p.revenueUnknownPurchases).toBe(0);
    expect(p.revenueNote).toBeUndefined();
  });
});
