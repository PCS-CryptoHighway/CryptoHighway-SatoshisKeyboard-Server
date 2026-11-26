/**
 * #466 · `/health` › `metrics.price.wsSubscription` — fiyatın TELEFONA giden yarısı.
 *
 * 2026-11-22: yazar Redis'e yazıyordu (`ok`) ama WS aboneliği hiç kurulmamıştı;
 * bu uç `ok` dedi, telefon ÇEVRİMDIŞI gördü. Artık:
 *   · abonelik `down` + yazar `ok`/`unknown`/`off` → `metrics.price.status` = `unsubscribed`,
 *     üst `status` `degraded`, HTTP 200 KALIR (PARA YOLU KALKANI sözleşmesi).
 *   · abonelik `live` → yazarın hükmü aynen, `wsSubscription: 'live'`.
 *   · abonelik `unknown` (WS sunucusu bu süreçte yok) → üst status DÜŞMEZ.
 *   · yazar `stale` → `stale` öncelikli (asıl arıza o).
 *   · `status` gövdede İLK alan kalır (deploy kapısı anahtar sırasına bakar).
 */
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
  fiyatYazariDurumu: jest.fn(),
}));

const abonelik = jest.fn();
jest.mock('../../src/sockets/wssOnline', () => ({
  aktifBaglantiSayisi: () => 0,
  wsSunucusuKurulduMu: () => true,
  wsFiyatAboneligiDurumu: () => abonelik(),
}));

import app from '../../src/app';
import { fiyatYazariDurumu, type FiyatYazariDurumu } from '../../src/features/market/binance.service';
import { __setStorefrontAuditForTest } from '../../src/features/purchase/storefront-guard';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';

const yazar = fiyatYazariDurumu as jest.MockedFunction<typeof fiyatYazariDurumu>;
const OK: FiyatYazariDurumu = { status: 'ok', lastWriteAt: '2026-09-22T14:46:00.000Z', ageMs: 300, thresholdMs: TAZE_MS };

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
afterEach(() => __setStorefrontAuditForTest(null));

describe('/health › metrics.price.wsSubscription (#466)', () => {
  it('S1 yazar ok + abonelik down → unsubscribed, degraded, HTTP 200', async () => {
    yazar.mockReturnValue(OK);
    abonelik.mockReturnValue('down');
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('degraded');
    expect(res.body.metrics.price).toMatchObject({ status: 'unsubscribed', writer: 'ok', wsSubscription: 'down', ageMs: 300 });
    expect(Object.keys(res.body.metrics.price)[0]).toBe('status');
  });

  it('S2 yazar ok + abonelik live → ok, wsSubscription live', async () => {
    yazar.mockReturnValue(OK);
    abonelik.mockReturnValue('live');
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.metrics.price).toMatchObject({ status: 'ok', wsSubscription: 'live' });
  });

  it('S3 abonelik unknown → üst status DÜŞMEZ', async () => {
    yazar.mockReturnValue(OK);
    abonelik.mockReturnValue('unknown');
    const res = await request(app).get('/health');
    expect(res.body.status).toBe('ok');
    expect(res.body.metrics.price).toMatchObject({ status: 'ok', wsSubscription: 'unknown' });
  });

  it('S4 yazar stale + abonelik down → stale öncelikli', async () => {
    yazar.mockReturnValue({ status: 'stale', lastWriteAt: null, ageMs: null, thresholdMs: TAZE_MS });
    abonelik.mockReturnValue('down');
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('degraded');
    expect(res.body.metrics.price).toMatchObject({ status: 'stale', wsSubscription: 'down' });
  });

  it('S5 akış kapalı (off) ama WS sunucusu var, abonelik down → unsubscribed', async () => {
    yazar.mockReturnValue({ status: 'off', why: 'Binance akışı bu süreçte başlatılmadı (BINANCE_WS_ENABLED != true)' });
    abonelik.mockReturnValue('down');
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.metrics.price).toMatchObject({ status: 'unsubscribed', writer: 'off' });
  });
});
