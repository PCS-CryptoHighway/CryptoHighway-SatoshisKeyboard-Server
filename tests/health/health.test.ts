import request from 'supertest';
import { resetDatabase } from '../utils/resetDatabase';

// NOT: health.controller artık 5 probe çağırıyor — core (db/firebase/redis)
// + likidasyon canlılığı (activeMission worker VEYA liquidation watcher
// heartbeat'i). Mock factory eksik export bırakırsa controller `undefined()`
// çağırır → 500. Bu yüzden BEŞİ de mock'lanır.
jest.mock('../../src/features/health/health.servise', () => ({
  checkDb: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkFirebaseAdmin: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkRedis: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkActiveMissionWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkLiquidationWatcher: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }),
  checkSkArenaWorker: jest.fn().mockResolvedValue({ ok: true, status: 'alive' }), // M4 · S5-c
  // 2026-08-19 — ALTINCI probe: posta yolu. Bu satır eksik kalınca
  // controller `undefined()` çağırıp 500 veriyor ve süit `storefront`
  // okunamıyor diye çöküyor — dosyanın kendi başlığındaki uyarının
  // birebir tekrarı ("mock factory eksik export bırakırsa…"). Nöbet
  // eklendiği turda yakalandı; kendi üç hâli ayrıca çivili:
  // `health-mail-transport.test.ts`.
  checkMailTransport: jest.fn().mockResolvedValue({ ok: true, status: 'ok', ranAt: '2026-08-19T00:00:00.000Z' }),
  // 2026-08-19 — YEDİNCİ probe: sezon zinciri. Eksik kalırsa controller
  // `undefined()` çağırır → 500 (bu tuzağa altıncıda bir kez düşüldü).
  checkSeasonChain: jest.fn().mockResolvedValue({ ok: true, status: 'ok', ranAt: '2026-08-19T00:00:00.000Z' }),
  // 2026-08-22 — SEKİZİNCİ probe: Apple doğrulama hazırlığı. Bu satır
  // eksik kalırsa controller `undefined()` çağırır → 500. AYNI TUZAK ÜÇÜNCÜ
  // KEZ ısırdı (mail · season · apple) — bu turda listeyi ELLE tutmayı
  // bırakıp `health-mock-kapsami.test.ts` nöbetini kurduk: mock fabrikası
  // controller'ın KULLANDIĞI her export'u taşımak zorunda, ve o liste
  // KODDAN türetilir.
  checkAppleReadiness: jest.fn().mockReturnValue({ ok: true, status: 'ok', env: 'production', ranAt: '2026-08-22T00:00:00.000Z' }),
}));

import app from '../../src/app';
// 🔴 2026-08-17 — `/health` artık "clean" ile "HİÇ BAKMADIM"ı AYIRIYOR:
// kalkan denetimi hiç koşmamışsa `storefront: unknown` + `status: degraded`
// döner (eskiden sessizce "clean" diyordu — iddiasını doğrulamayan kapı).
// Bu süitin "her şey yolunda" testleri kalkanı KURMADAN koşuyordu ve o
// yüzden artık `degraded` alıyorlar. Testler yanlış değildi; EKSİKTİ —
// vitrin durumunu hiç kurmuyorlardı. Kurulum `beforeEach`e eklendi.
import { __setStorefrontAuditForTest } from '../../src/features/purchase/storefront-guard';
import * as healthService from '../../src/features/health/health.servise';

const mocked = healthService as jest.Mocked<typeof healthService>;

const OK = { ok: true, status: 'ok' };
const REDIS_OK = { ok: true, status: true };
const ALIVE = { ok: true, status: 'alive' as const, ageMs: 100 };
const STALE = { ok: false, status: 'stale' as const, ageMs: 999_999 };

beforeAll(async () => {
  await resetDatabase();
}, 60000);

beforeEach(() => {
  mocked.checkDb.mockResolvedValue(OK);
  mocked.checkFirebaseAdmin.mockResolvedValue(OK);
  mocked.checkRedis.mockResolvedValue(REDIS_OK);
  mocked.checkActiveMissionWorker.mockResolvedValue(ALIVE);
  mocked.checkLiquidationWatcher.mockResolvedValue(ALIVE);
  mocked.checkSkArenaWorker.mockResolvedValue(ALIVE);
  // Vitrin denetimi KOŞMUŞ ve TEMİZ — bu süitin konusu vitrin değil, core
  // probe'ları. Kurulmazsa `/health` artık haklı olarak `degraded` döner
  // (denetim hiç koşmamış demektir). Üç vitrin hâli ayrıca çivili:
  // `health-storefront-unknown.test.ts`.
  __setStorefrontAuditForTest({
    violations: [],
    ranAt: new Date('2026-08-17T20:00:00Z'),
    blockedPackKeys: new Set(),
    blockedProductIds: new Set(),
    blockedCaravanItemIds: new Set(),
    blockedTopupIds: new Set(),
  });
});

afterEach(() => __setStorefrontAuditForTest(null));

describe('/health endpoint', () => {
  it('should return status 200 and status: ok when everything is fine', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('tek likidasyon yolu canlıysa hâlâ ok/200 (worker VEYA watcher yeter)', async () => {
    mocked.checkActiveMissionWorker.mockResolvedValue(STALE);

    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.workers.activeMission).toBe('stale');
    expect(res.body.workers.liquidationWatcher).toBe('alive');
  });

  it('HER İKİ likidasyon yolu da ölüyse degraded/503 — pozisyonlar auto-close olmaz', async () => {
    mocked.checkActiveMissionWorker.mockResolvedValue(STALE);
    mocked.checkLiquidationWatcher.mockResolvedValue(STALE);

    const res = await request(app).get('/health');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('degraded');
  });

  // X323: fiyat taraması kapalı (GRID_STREAM_ENABLED=false) GÖRÜNÜR, ama
  // canlı worker `alive` kalır ve üst `status`u boyamaz.
  describe('X323 activeMissionGridStream', () => {
    const onceki = process.env.GRID_STREAM_ENABLED;
    afterEach(() => {
      if (onceki === undefined) delete process.env.GRID_STREAM_ENABLED;
      else process.env.GRID_STREAM_ENABLED = onceki;
    });

    it("GRID_STREAM_ENABLED=false iken worker alive, gridStream 'off', status ok/200", async () => {
      process.env.GRID_STREAM_ENABLED = 'false';
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.workers.activeMission).toBe('alive');
      expect(res.body.workers.activeMissionGridStream).toBe('off');
    });

    it("GRID_STREAM_ENABLED yokken gridStream 'on'", async () => {
      delete process.env.GRID_STREAM_ENABLED;
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.workers.activeMissionGridStream).toBe('on');
    });
  });

  it('core bağımlılık düşerse error/503', async () => {
    mocked.checkRedis.mockResolvedValue({ ok: false, status: "error", error: new Error("redis down") });

    const res = await request(app).get('/health');
    expect(res.status).toBe(503);
    expect(res.body.status).toBe('error');
  });
});
