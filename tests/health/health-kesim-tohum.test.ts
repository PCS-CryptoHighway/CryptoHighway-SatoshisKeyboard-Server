/**
 * /health › `skCutoff` — kesim tohumu üç hâl (2026-10-02, `kesim.tohum`).
 *
 * `mail`/`season` ile aynı sözleşme: HTTP 200 KALIR. Ölçülmüş eksik
 * (`seed_missing`) üst `status`u `degraded` yapar ve HANGİ eşyanın eksik
 * olduğunu + onu doğuran komutu ADIYLA basar. `unknown` (denetim bu süreçte
 * koşmadı — yalnız `server.ts` açılışı koşturur) `cron` gibi üst `status`u
 * DÜŞÜRMEZ ama gövdede görünür.
 */
import request from 'supertest';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/health/health.servise', () => ({
  checkDb: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkFirebaseAdmin: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkRedis: jest.fn().mockResolvedValue({ ok: true, status: true }),
  checkActiveMissionWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkLiquidationWatcher: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkSkArenaWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkMailTransport: jest.fn().mockResolvedValue({ ok: true, status: 'ok', ranAt: '2026-10-02T00:00:00.000Z' }),
  checkSeasonChain: jest.fn().mockResolvedValue({ ok: true, status: 'ok', ranAt: '2026-10-02T00:00:00.000Z' }),
  checkAppleReadiness: jest.fn().mockReturnValue({ ok: true, status: 'ok', env: 'production', ranAt: '2026-10-02T00:00:00.000Z' }),
}));

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { __setStorefrontAuditForTest } from '../../src/features/purchase/storefront-guard';
import { TOHUM_KOMUTU, __kesimTohumDurumunuSifirla, acilistaKesimTohumunuDenetle } from '../../src/features/sk-kesim/kesim.tohum';

let gameId = '';

beforeAll(async () => {
  await resetDatabase();
  const game = await prisma.game.create({ data: { name: 'ghkt', slug: 'ghkt', description: 'health kesim tohum', status: 'ACTIVE', icon: '', gameCode: 'GHKT' } });
  gameId = game.id;
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId, description: 'test', imageUrl: '', status: 'ACTIVE' } });
  // Vitrin "clean": üst `status`u yalnız bu süitin bloğu boyasın.
  __setStorefrontAuditForTest({
    violations: [],
    ranAt: new Date('2026-10-02T00:00:00Z'),
    blockedPackKeys: new Set<string>(),
    blockedProductIds: new Set<string>(),
    blockedCaravanItemIds: new Set<string>(),
    blockedTopupIds: new Set<string>(),
  });
}, 60_000);

afterAll(async () => {
  __setStorefrontAuditForTest(null);
  await prisma.$disconnect();
});

describe('/health › skCutoff', () => {
  it('denetim koşmadıysa `unknown` ADIYLA görünür, üst status DÜŞMEZ', async () => {
    __kesimTohumDurumunuSifirla();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.skCutoff.status).toBe('unknown');
    expect(typeof res.body.skCutoff.why).toBe('string');
    expect(res.body.status).toBe('ok');
  });

  it('H2O eksik → `seed_missing` + eksik + çözüm + ranAt, üst status degraded, HTTP 200', async () => {
    await acilistaKesimTohumunuDenetle(new Date('2026-10-02T20:00:00Z'));
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.skCutoff).toEqual({ status: 'seed_missing', eksik: ['H2O'], cozum: TOHUM_KOMUTU, ranAt: '2026-10-02T20:00:00.000Z' });
    expect(res.body.status).toBe('degraded');
  });

  it('tohum gelince `ok` + ranAt, üst status ok', async () => {
    await prisma.item.create({ data: { name: 'H2O', itemCode: 'H2O', gameId, description: 'test', imageUrl: '', status: 'ACTIVE' } });
    await acilistaKesimTohumunuDenetle(new Date('2026-10-02T21:00:00Z'));
    const res = await request(app).get('/health');
    expect(res.body.skCutoff).toEqual({ status: 'ok', ranAt: '2026-10-02T21:00:00.000Z' });
    expect(res.body.status).toBe('ok');
  });
});
