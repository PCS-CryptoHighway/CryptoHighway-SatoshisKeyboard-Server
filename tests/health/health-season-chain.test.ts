/**
 * `/health` — SEZON ZİNCİRİ PROBU (2026-08-19).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Zincir denetimi yazıldı ama onu KİMSE KOŞMUYORDU — bir nöbet ancak bir
 * kapı onu çağırıyorsa nöbettir. Devir gecesi (2026-08-19T21:13Z) bir şey
 * ters giderse `/health` ANINDA söylemeli; Sezon 1 tam olarak bu sessizlik
 * yüzünden 0 premium satışla kapandı.
 *
 * ÇİVİLENEN: üç hâl AYRI ve `first` (NE bozuk) basılıyor —
 * "issues: 3" müdahale ettirmez, "ARDIL SEZON YOK" ettirir.
 */
import request from 'supertest';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/health/health.servise', () => {
  const gercek = jest.requireActual('../../src/features/health/health.servise');
  return {
    checkDb: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
    checkFirebaseAdmin: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
    checkRedis: jest.fn().mockResolvedValue({ ok: true, status: true }),
    checkActiveMissionWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
    checkLiquidationWatcher: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
    checkSkArenaWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }), // M4 · S5-c
    // Posta bu süitin konusu değil — sabitlenir (tek değişken kuralı).
    checkMailTransport: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
    // Sezon probu GERÇEK gövdesiyle kalır: testin konusu tam olarak o.
    checkSeasonChain: gercek.checkSeasonChain,
    __setSeasonStatusForTest: gercek.__setSeasonStatusForTest,
    // Apple hazırlığı bu süitin konusu DEĞİL — sabitlenir (tek değişken
    // kuralı). Eksik bırakılsaydı controller `undefined()` çağırıp 500
    // verirdi; aynı tuzak üçüncü kez (mail · season · apple).
    checkAppleReadiness: jest.fn().mockReturnValue({ ok: true, status: 'ok', env: 'production' }),
  };
});

import app from '../../src/app';
import { __setStorefrontAuditForTest } from '../../src/features/purchase/storefront-guard';
import { __setSeasonStatusForTest } from '../../src/features/health/health.servise';

beforeAll(async () => {
  await resetDatabase();
}, 60000);

beforeEach(() => {
  __setStorefrontAuditForTest({
    violations: [],
    ranAt: new Date('2026-08-19T00:00:00Z'),
    blockedPackKeys: new Set(),
    blockedProductIds: new Set(),
    blockedCaravanItemIds: new Set(),
    blockedTopupIds: new Set(),
  });
});

afterEach(() => {
  __setStorefrontAuditForTest(null);
  __setSeasonStatusForTest(null, 0);
});

describe('/health — sezon zinciri', () => {
  it('🔴 ZİNCİR KOPUKSA degraded + NE bozuk olduğunu SÖYLER', async () => {
    __setSeasonStatusForTest({
      ok: false,
      status: 'issues',
      count: 2,
      first: 'ARDIL SEZON YOK — devir gecesinde gelir hattı SÜRESİZ kararır',
      ranAt: '2026-08-19T00:00:00.000Z',
    });

    const res = await request(app).get('/health');
    // API sağlıklı → 200 KALIR (deploy kapısı ve LB probe'u buna bakar).
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('degraded');
    expect(res.body.season.status).toBe('issues');
    expect(res.body.season.count).toBe(2);
    // "issues: 2" müdahale ettirmez; NE bozuk olduğunu söylemek ettirir.
    expect(res.body.season.first).toMatch(/ARDIL SEZON YOK/);
  });

  it('zincir sağlamsa status ok', async () => {
    __setSeasonStatusForTest({ ok: true, status: 'ok', ranAt: '2026-08-19T00:00:00.000Z' });
    const res = await request(app).get('/health');
    expect(res.body.season.status).toBe('ok');
    expect(res.body.status).toBe('ok');
  });

  it('🔴 denetim HENÜZ KOŞMADIYSA "ok" DEMEZ — unknown + degraded', async () => {
    __setSeasonStatusForTest(null);
    const res = await request(app).get('/health');
    expect(res.body.season.status).toBe('unknown');
    expect(res.body.status).toBe('degraded');
    expect(res.status).toBe(200);
  });
});
