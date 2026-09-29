/**
 * `/health` — POSTA YOLU NÖBETİ (2026-08-19).
 *
 * ═══ NEDEN VAR: BUGÜN CANLIDA YAŞANDI ════════════════════════════════════
 * Gmail SMTP kimlik bilgisi geçersizleşti:
 *     535-5.7.8 Username and Password not accepted  ·  code: EAUTH
 * Hata GİRİŞ seviyesinde, mesaj başına değil — yani transporter'ı kullanan
 * HER yol öldü. Ve onu `auth.controller` da kullanıyor:
 *
 *   🔴 OYUNA KAYDOLMAK İSTEYEN HİÇ KİMSE DOĞRULAMA KODUNU ALAMIYORDU.
 *
 * Hunideki en sıcak adım ölmüştü ve **hiçbir kapı sormuyordu**: `/health`
 * db · firebase · redis · worker · vitrin denetliyordu; posta yolunu değil.
 * Kusur ancak The Reader landing formunu ELLE denediğinde göründü.
 *
 * ÇİVİLENEN: posta yolu çöktüğünde `/health` **söyler** — ve nasıl çöktüğünü
 * (`code`) de söyler, çünkü EAUTH (kimlik) ile ECONNECTION (ağ) apayrı
 * müdahale ister.
 *
 * ⚠ HTTP 200 KALIR — bilinçli: posta çökünce API'nin kendisi sağlıklıdır
 * (oyun oynanır) ve `deploy.sh` `curl -sf` ile 200'e bakar; 503 döndürmek
 * her deploy'u rollback'e sokardı. Düşen şey `status` alanıdır.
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
    // Posta nöbeti GERÇEK gövdesiyle kalır — testin konusu tam olarak o.
    checkMailTransport: gercek.checkMailTransport,
    __setMailStatusForTest: gercek.__setMailStatusForTest,
    // Sezon probu bu süitin konusu DEĞİL — sabitlenir ki `status` alanı
    // yalnız postadan etkilensin (tek değişken kuralı).
    checkSeasonChain: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  // 2026-08-22 — SEKİZİNCİ probe: Apple doğrulama hazırlığı. Bu satır
  // eksik kalırsa controller `undefined()` çağırır → 500. AYNI TUZAK ÜÇÜNCÜ
  // KEZ ısırdı (mail · season · apple) — bu turda listeyi ELLE tutmayı
  // bırakıp `health-mock-kapsami.test.ts` nöbetini kurduk: mock fabrikası
  // controller'ın KULLANDIĞI her export'u taşımak zorunda, ve o liste
  // KODDAN türetilir.
  checkAppleReadiness: jest.fn().mockReturnValue({ ok: true, status: 'ok', env: 'production', ranAt: '2026-08-22T00:00:00.000Z' }),
  };
});

import app from '../../src/app';
import { __setStorefrontAuditForTest } from '../../src/features/purchase/storefront-guard';
import { __setMailStatusForTest } from '../../src/features/health/health.servise';

beforeAll(async () => {
  await resetDatabase();
}, 60000);

beforeEach(() => {
  // Vitrin denetimi TEMİZ kurulur — bu süitin konusu vitrin değil posta.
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
  __setMailStatusForTest(null, 0);
});

describe('/health — posta yolu', () => {
  it('🔴 SMTP kimliği REDDEDİLİRSE degraded + `code` BASILIR', async () => {
    __setMailStatusForTest({
      ok: false,
      status: 'error',
      code: 'EAUTH',
      ranAt: '2026-08-19T00:00:00.000Z',
    });

    const res = await request(app).get('/health');

    // API sağlıklı → 200 KALIR (deploy kapısı ve LB probe'u buna bakar).
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('degraded');
    expect(res.body.mail.status).toBe('error');
    // "error" demek yetmez: EAUTH ile ECONNECTION apayrı müdahale ister.
    expect(res.body.mail.code).toBe('EAUTH');
  });

  it('posta yolu SAĞLAMSA status ok', async () => {
    __setMailStatusForTest({ ok: true, status: 'ok', ranAt: '2026-08-19T00:00:00.000Z' });

    const res = await request(app).get('/health');
    expect(res.body.mail.status).toBe('ok');
    expect(res.body.status).toBe('ok');
  });

  it('🔴 denetim HENÜZ KOŞMADIYSA "ok" DEMEZ — unknown + degraded', async () => {
    // Bilinmeyeni temiz saymak bu depoda en pahalı hata; `storefront` aynı
    // dersle üç hâle ayrılmıştı, posta yolu da aynı sözleşmeye tabi.
    __setMailStatusForTest(null);

    const res = await request(app).get('/health');
    expect(res.body.mail.status).toBe('unknown');
    expect(res.body.status).toBe('degraded');
    expect(res.status).toBe(200);
  });
});
