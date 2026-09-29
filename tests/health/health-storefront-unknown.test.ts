/**
 * /health — "CLEAN" İLE "HİÇ BAKMADIM" AYRIMI (2026-08-17).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `health.controller` vitrin durumunu şöyle okuyordu:
 *     getStorefrontAudit()?.violations.length ?? 0
 * `current === null` (kalkan HİÇ KOŞMAMIŞ ya da boot'ta düşmüş) durumunda bu
 * **0** döner ve `0 → "clean"` idi. Yani **hiç bakılmamış bir vitrin "temiz"
 * raporlanıyordu** — ve `/health` bu projede deploy kapısı, LB probe'u ve
 * "prod sağlıklı mı" sorusunun TEK cevabı.
 *
 * Bu, bu oturumda defalarca yakalanan sınıfın kendisi: **iddiasını
 * doğrulamayan kapı**. En kötü anda ısırırdı: sezon devri gecesi `/health`
 * "clean" derken kalkan aslında hiç bakmamış olabilirdi.
 *
 * ⚠ Aynı ders `bot.identity.ts` başlığında da yazılı: *"HATA DURUMUNDA BOŞ
 * KÜME DÖNMEZ — boş küme 'bot yok' demektir ve ödül yolları botları insan
 * sayarak dağıtım yapar. Bilinmeyeni 'temiz' saymak, bu sistemde en pahalı
 * hatadır."* Aynı hata, farklı yüzey.
 *
 * ÇİVİLENEN: üç hâl AYRI —
 *   `clean`      koştu, ihlal yok  (+ `ranAt` KANITI: bayat sonuç taze sanılmasın)
 *   `violations` koştu, ihlal var
 *   `unknown`    HİÇ KOŞMADI      → `status: degraded` (ama HTTP 200 kalır)
 */
import request from 'supertest';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/health/health.servise', () => ({
  checkDb: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkFirebaseAdmin: jest.fn().mockResolvedValue({ ok: true, status: 'ok' }),
  checkRedis: jest.fn().mockResolvedValue({ ok: true, status: true }),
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
import {
  __setStorefrontAuditForTest,
  type StorefrontAuditResult,
} from '../../src/features/purchase/storefront-guard';

beforeAll(async () => {
  await resetDatabase();
}, 60000);

// ⚠ `surface` GERÇEK bir birleşim tipi ('caravanItem' | 'packDefinition' | …).
// İlk yazımda 'test' dizesi kullandım ve TS hatası süiti KOMPLE düşürdü
// ("Tests: 0 total" — ne yeşil ne kırmızı). Sahte değer uydurmak yerine
// gerçek yüzey adı kullanılıyor; tip zaten bir kapı.
const bosDenetim = (ihlalSayisi: number): StorefrontAuditResult => ({
  violations: Array.from({ length: ihlalSayisi }, () => ({
    kind: 'ÖLÜ_BUTON' as const,
    surface: 'packDefinition' as const,
    id: 'x',
    detail: 'test',
  })),
  ranAt: new Date('2026-08-17T20:00:00Z'),
  blockedPackKeys: new Set<string>(),
  blockedProductIds: new Set<string>(),
  blockedCaravanItemIds: new Set<string>(),
  blockedTopupIds: new Set<string>(),
});

afterEach(() => __setStorefrontAuditForTest(null));

describe('/health — vitrin denetimi üç hâl', () => {
  it('🔴 DENETİM HİÇ KOŞMADIYSA "clean" DEMEZ — `unknown` + degraded', async () => {
    __setStorefrontAuditForTest(null);
    const res = await request(app).get('/health');

    // HTTP 200 KALIR: LB probe'ları ve deploy kapısı 200'e bakar; bozuk bir
    // kalkan API'yi "down" gösteremez.
    expect(res.status).toBe(200);
    // Eski hâlde burası 'clean' idi — hiç bakılmamış vitrin temiz sayılıyordu.
    expect(res.body.storefront.status).toBe('unknown');
    expect(res.body.status).toBe('degraded');
  });

  it('koştu ve ihlal yok → `clean` VE `ranAt` kanıtı taşır', async () => {
    __setStorefrontAuditForTest(bosDenetim(0));
    const res = await request(app).get('/health');

    expect(res.body.storefront.status).toBe('clean');
    expect(res.body.status).toBe('ok');
    // `ranAt` olmadan bayat bir "clean" taze sanılır — devir gecesi fark eder.
    expect(res.body.storefront.ranAt).toBe('2026-08-17T20:00:00.000Z');
  });

  it('koştu ve ihlal VAR → `violations` + sayı + degraded', async () => {
    __setStorefrontAuditForTest(bosDenetim(3));
    const res = await request(app).get('/health');

    expect(res.body.storefront.status).toBe('violations');
    expect(res.body.storefront.count).toBe(3);
    expect(res.body.status).toBe('degraded');
    expect(res.status).toBe(200); // ihlal API'yi down göstermez
  });
});
