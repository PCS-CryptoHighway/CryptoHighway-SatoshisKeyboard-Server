/**
 * `/health` › `metrics.price` — FİYAT YAZARI SESSİZLİĞİ GÖRÜNÜR (2026-09-28 olayı)
 *
 * Olayda fiyat akışı 2 saat sustu; süreç ayaktaydı ve bu uç "ok" diyordu.
 * Artık yazarın hükmü gövdede ADIYLA durur ve `cron` ile aynı sözleşmeye uyar:
 *   · `stale` (ÖLÇÜLMÜŞ aşım) → üst `status` `degraded`, HTTP 200 KALIR
 *     (503 her deploy'u rollback'e sokardı — controller'ın yazılı dersi).
 *   · `off` (akış bu süreçte kapalı) ve `unknown` (taze açılış) üst
 *     `status`u DÜŞÜRMEZ; gövdede görünür kalır.
 * Hükmün kendisi (eşik = `TAZE_MS`) `tests/market/fiyat-yazari-yeniden-baglanma.test.ts`te
 * çivili; burada yalnız uca bağlanması sınanır.
 */
import request from 'supertest';

// `health-mock-kapsami.test.ts` nöbeti: fabrika controller'ın kullandığı HER
// export'u taşımak zorunda (eksik export → `undefined()` → 500).
jest.mock('../../src/features/health/health.servise', () => ({
  checkDb: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkFirebaseAdmin: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkRedis: jest.fn().mockResolvedValue({ ok: true, status: true }),
  checkActiveMissionWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkLiquidationWatcher: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkSkArenaWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }), // M4 · S5-c
  checkMailTransport: jest.fn().mockResolvedValue({ ok: true, status: 'ok', ranAt: '2026-09-28T00:00:00.000Z' }),
  checkSeasonChain: jest.fn().mockResolvedValue({ ok: true, status: 'ok', ranAt: '2026-09-28T00:00:00.000Z' }),
  checkAppleReadiness: jest.fn().mockReturnValue({ ok: true, status: 'ok', env: 'production', ranAt: '2026-09-28T00:00:00.000Z' }),
}));

jest.mock('../../src/features/market/binance.service', () => ({
  ...jest.requireActual('../../src/features/market/binance.service'),
  fiyatYazariDurumu: jest.fn(),
}));

import app from '../../src/app';
import { fiyatYazariDurumu, type FiyatYazariDurumu } from '../../src/features/market/binance.service';
import { __setStorefrontAuditForTest } from '../../src/features/purchase/storefront-guard';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';

const durum = fiyatYazariDurumu as jest.MockedFunction<typeof fiyatYazariDurumu>;
const ver = (d: FiyatYazariDurumu) => durum.mockReturnValue(d);

beforeEach(() => {
  __setStorefrontAuditForTest({
    violations: [],
    ranAt: new Date('2026-09-28T13:00:00Z'),
    blockedPackKeys: new Set(),
    blockedProductIds: new Set(),
    blockedCaravanItemIds: new Set(),
    blockedTopupIds: new Set(),
  });
});

afterEach(() => __setStorefrontAuditForTest(null));

describe('/health › metrics.price', () => {
  it('P1 akış kapalı (`off`): gövdede görünür, üst status DÜŞMEZ', async () => {
    ver({ status: 'off', why: 'Binance akışı bu süreçte başlatılmadı (BINANCE_WS_ENABLED != true)' });
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.metrics.price.status).toBe('off');
    expect(res.body.metrics.cron.status).not.toBe('slow'); // öncül: cron bu hükmü boyamıyor
    expect(res.body.status).toBe('ok');
  });

  it('P2 yazar taze (`ok`): son yazım ve yaş gövdede', async () => {
    ver({ status: 'ok', lastWriteAt: '2026-09-28T13:14:00.000Z', ageMs: 400, thresholdMs: TAZE_MS });
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.metrics.price).toMatchObject({ status: 'ok', ageMs: 400, thresholdMs: TAZE_MS });
  });

  it('P3 yazar sustu (`stale`): status `degraded`, HTTP 200 KALIR', async () => {
    ver({ status: 'stale', lastWriteAt: '2026-09-28T13:14:00.000Z', ageMs: 6_720_000, thresholdMs: TAZE_MS });
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('degraded');
    expect(res.body.metrics.price).toMatchObject({ status: 'stale', ageMs: 6_720_000 });
  });

  it('P4 taze açılış (`unknown`): üst status DÜŞMEZ', async () => {
    ver({ status: 'unknown', why: 'akış yeni başladı, henüz tik yazılmadı', thresholdMs: TAZE_MS });
    const res = await request(app).get('/health');
    expect(res.body.status).toBe('ok');
    expect(res.body.metrics.price.status).toBe('unknown');
  });
});
