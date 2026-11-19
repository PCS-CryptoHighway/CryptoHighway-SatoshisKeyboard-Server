/**
 * X418 · `/health` ASILI BAĞIMLILIKTA SÜRESİNDE DÖNER (2026-11-18/19 olayı)
 *
 * Olay: ~34 saat `/health` yanıt vermedi (istemci 20–45 sn'de vazgeçti); uç
 * sekiz denetimi süresiz `Promise.all` ile bekliyordu. Burada firebase probu
 * HİÇ dönmeyen bir söz verir; uç `HEALTH_CHECK_TIMEOUT_MS` içinde döner,
 * `degraded` der ve denetimi ADIYLA (`timeouts`) basar. DB/Redis/ağ yok:
 * `health.servise` mock'tur (fabrika controller'ın her ithalini taşır —
 * `health-mock-kapsami.test.ts` nöbeti).
 */
import request from 'supertest';

jest.mock('../../src/features/health/health.servise', () => ({
  checkDb: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkFirebaseAdmin: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkRedis: jest.fn().mockResolvedValue({ ok: true, status: true }),
  checkActiveMissionWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkLiquidationWatcher: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkSkArenaWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkMailTransport: jest.fn().mockResolvedValue({ ok: true, status: 'ok', ranAt: '2026-10-08T00:00:00.000Z' }),
  checkSeasonChain: jest.fn().mockResolvedValue({ ok: true, status: 'ok', ranAt: '2026-10-08T00:00:00.000Z' }),
  checkAppleReadiness: jest.fn().mockReturnValue({ ok: true, status: 'ok', env: 'production', ranAt: '2026-10-08T00:00:00.000Z' }),
}));

import app from '../../src/app';
import * as servis from '../../src/features/health/health.servise';
import { sinirliDenetim } from '../../src/features/health/sinirli-kontrol';
import { __setStorefrontAuditForTest } from '../../src/features/purchase/storefront-guard';

const asili = () => new Promise<never>(() => undefined);
const SURE = 300;

beforeEach(() => {
  process.env.HEALTH_CHECK_TIMEOUT_MS = String(SURE);
  __setStorefrontAuditForTest({
    violations: [],
    ranAt: new Date('2026-10-08T13:00:00Z'), // #385: sabit geçmiş an (sk-saat-test S6 BLOK_GUNU 2026-10-09 öncesi; değer okunmaz)
    blockedPackKeys: new Set(),
    blockedProductIds: new Set(),
    blockedCaravanItemIds: new Set(),
    blockedTopupIds: new Set(),
  });
});

afterEach(() => {
  delete process.env.HEALTH_CHECK_TIMEOUT_MS;
  __setStorefrontAuditForTest(null);
});

describe('/health · asılı bağımlılık', () => {
  it('Z1 firebase probu hiç dönmez → uç süresinde döner, degraded, denetim adıyla', async () => {
    (servis.checkFirebaseAdmin as jest.Mock).mockReturnValueOnce(asili());
    const t0 = Date.now();
    const res = await request(app).get('/health');
    const gecen = Date.now() - t0;
    expect(gecen).toBeLessThan(SURE + 2_000);
    expect(res.body.status).toBe('degraded'); // "bakamadım" ≠ "bozuk" (error)
    expect(res.body.firebase).toBe('timeout');
    expect(res.body.timeouts).toEqual({ checks: ['firebase'], timeoutMs: SURE });
    expect(res.status).toBe(503); // HTTP kuralı değişmedi: çekirdek ok değilse 503
  });

  it('Z2 işçi nabzı asılı → çekirdek sağlam, degraded, HTTP 200 (öbür nabız ayakta)', async () => {
    (servis.checkActiveMissionWorker as jest.Mock).mockReturnValueOnce(asili());
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('degraded');
    expect(res.body.workers.activeMission).toBe('timeout');
    expect(res.body.timeouts.checks).toEqual(['activeMissionWorker']);
  });

  it('Z3 her şey dönerse timeouts alanı yok', async () => {
    const res = await request(app).get('/health');
    expect(res.body.timeouts).toBeUndefined();
    expect(res.body.firebase).toBe('ok');
  });

  it('Z4 sinirliDenetim: süre dolunca timeout, dönen işte sonucu', async () => {
    await expect(sinirliDenetim(asili(), 50)).resolves.toEqual({ ok: false, status: 'timeout', timeoutMs: 50 });
    await expect(sinirliDenetim(Promise.resolve({ ok: true, status: 'ok' }), 50)).resolves.toEqual({
      ok: true,
      status: 'ok',
    });
  });
});
