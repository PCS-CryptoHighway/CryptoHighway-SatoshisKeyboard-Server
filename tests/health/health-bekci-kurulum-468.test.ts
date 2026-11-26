/**
 * #468 · `/health` › `liquidationWatcherSetup` — bekçinin BU süreçteki kurulum durumu.
 *
 *  B1 — kurulum yoksa `unknown`; `workers` bloğu ve `liquidationOk` hükmü aynen (deploy kapısı `workers`ta yalnız "alive" kabul eder).
 *  B2 — kurulum DB hatasıyla düştü → `retrying` + son hata zamanı + sonraki deneme; üst `status` boyanmaz, HTTP 200.
 *  B3 — kuruldu → `up`.
 */
import { EventEmitter } from 'events';
import request from 'supertest';

// `health-mock-kapsami.test.ts` nöbeti: fabrika controller'ın kullandığı HER export'u taşır.
jest.mock('../../src/features/health/health.servise', () => ({
  checkDb: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkFirebaseAdmin: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkRedis: jest.fn().mockResolvedValue({ ok: true, status: true }),
  checkActiveMissionWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkLiquidationWatcher: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkSkArenaWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkMailTransport: jest.fn().mockResolvedValue({ ok: true, status: 'ok', ranAt: '2026-09-22T00:00:00.000Z' }),
  checkSeasonChain: jest.fn().mockResolvedValue({ ok: true, status: 'ok', ranAt: '2026-09-22T00:00:00.000Z' }),
  checkAppleReadiness: jest.fn().mockReturnValue({ ok: true, status: 'ok', env: 'production', ranAt: '2026-09-22T00:00:00.000Z' }),
}));

jest.mock('../../src/features/market/binance.service', () => ({
  ...jest.requireActual('../../src/features/market/binance.service'),
  fiyatYazariDurumu: jest.fn().mockReturnValue({ status: 'off', why: 'test' }),
}));

jest.mock('../../src/sockets/wssOnline', () => ({
  aktifBaglantiSayisi: () => 0,
  wsSunucusuKurulduMu: () => true,
  wsFiyatAboneligiDurumu: () => 'live',
}));

import app from '../../src/app';
import { redisHazirOluncaKur, type HazirKurulum } from '../../src/core/process/redis-hazir-kurulum';
import { __setStorefrontAuditForTest } from '../../src/features/purchase/storefront-guard';

class SahteIstemci extends EventEmitter {
  isReady = true;
  isOpen = true;
  connect = async () => undefined;
}
const sessizLog = () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() });

let kurulum: HazirKurulum | null = null;

beforeEach(() => {
  __setStorefrontAuditForTest({
    violations: [],
    ranAt: new Date('2026-09-22T13:00:00Z'),
    blockedPackKeys: new Set(),
    blockedProductIds: new Set(),
    blockedCaravanItemIds: new Set(),
    blockedTopupIds: new Set(),
  });
});
afterEach(() => {
  kurulum?.durdur();
  __setStorefrontAuditForTest(null);
});

describe('/health › liquidationWatcherSetup (#468)', () => {
  it('B1 kurulum yok → unknown; workers bloğu yalnız nabız', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.liquidationWatcherSetup).toMatchObject({ status: 'unknown' });
    expect(res.body.workers.liquidationWatcher).toBe('alive');
    expect(res.body.workers).not.toHaveProperty('liquidationWatcherSetup');
    expect(Object.keys(res.body)[0]).toBe('status');
  });

  it('B2 DB hatası → retrying + lastErrorAt + nextRetryAt; üst status boyanmaz', async () => {
    kurulum = redisHazirOluncaKur({
      istemci: new SahteIstemci(),
      isler: [{ ad: 'liquidationWatcher', kur: async () => { throw new Error('db yok'); } }],
      logger: sessizLog(),
      yenidenDeneme: { ilkMs: 60_000, ustMs: 60_000 },
    });
    await kurulum.tur();
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.liquidationWatcherSetup).toMatchObject({ status: 'retrying', attempts: 1 });
    expect(Date.parse(res.body.liquidationWatcherSetup.lastErrorAt)).not.toBeNaN();
    expect(Date.parse(res.body.liquidationWatcherSetup.nextRetryAt)).toBeGreaterThan(Date.parse(res.body.liquidationWatcherSetup.lastErrorAt));
    expect(JSON.stringify(res.body.liquidationWatcherSetup)).not.toContain('db yok');
  });

  it('B3 kuruldu → up', async () => {
    kurulum = redisHazirOluncaKur({
      istemci: new SahteIstemci(),
      isler: [{ ad: 'liquidationWatcher', kur: async () => undefined }],
      logger: sessizLog(),
    });
    await kurulum.tur();
    const res = await request(app).get('/health');
    expect(res.body.liquidationWatcherSetup).toEqual({ status: 'up', attempts: 0, lastErrorAt: null, nextRetryAt: null });
  });
});
