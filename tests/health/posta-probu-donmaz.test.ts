/**
 * POSTA PROBU DONMAZ — mandal SONSUZA DEK kilitlenemez (2026-08-27)
 *
 * ═══ 🔴 PROD'DA YAŞANDI ════════════════════════════════════════════════
 * `/health` **dakikalarca** aynı `ranAt` ile `degraded · mail EAUTH` dedi.
 * Aynı anda ölçüldü: TAZE bir bağlantı 465 ve 587'de **3/3 OK** — yani
 * kimlik bilgileri de havuz da SAĞLAMDI.
 *
 * Kök neden: `postaTazeleniyor` ZAMAN SINIRSIZ bir mandaldı. Havuzlu
 * transporter'ın (`pool: true`, `maxConnections: 3`) bağlantıları meşgul ya
 * da bozuksa `verify()` boşta bir bağlantı için SONSUZA DEK bekler; `finally`
 * hiç koşmaz, mandal açılmaz, ve `checkMailTransport` her çağrıda ANINDA
 * eski hükmü döndürür.
 *
 * ⇒ Boot anındaki TEK bir geçici throttle, sağlık sinyalini YANLIŞ BİR HÂLDE
 * DONDURDU. Ve bu, okuyanı olmayan bir parola arayışına gönderirdi
 * ([[feedback_vakum_basari]]: araç koştu, sayı üretti, sayı bayat gerçeğe
 * dayanıyordu).
 *
 * ⚠ `connectionTimeout`/`greetingTimeout` bunu KAPSAMAZ — onlar bağlantı ve
 * selamlama içindir, HAVUZDA SIRA BEKLEMEK için değil.
 */
import * as health from '../../src/features/health/health.servise';

jest.setTimeout(60000);

describe('posta probu donmaz', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    health.__setMailStatusForTest(null, 0);
  });

  it('🔴 VAKUM: prob koşabiliyor ve mandal SONRA açık', async () => {
    health.__setMailStatusForTest(null, 0);
    await health.__runMailProbeForTest(async () => true);
    expect(health.__mailProbeBusyForTest()).toBe(false);
    expect((await health.checkMailTransport()).status).toBe('ok');
  });

  it('🔴 ASILI `verify` MANDALI KİLİTLEMEZ — zaman sınırı açar', async () => {
    // Sonsuza dek asılı kalan bir verify: havuzun üç bağlantısı da meşgul.
    health.__setMailStatusForTest(null, 0);
    await health.__runMailProbeForTest(() => new Promise(() => undefined));
    // 🔴 KRİTİK: mandal AÇIK olmalı, yoksa prob bir daha ASLA koşmaz.
    expect(health.__mailProbeBusyForTest()).toBe(false);
  });

  it('🔴 ZAMAN AŞIMI KENDİ KODUYLA BİLDİRİLİR — `EAUTH` diye YALAN SÖYLEMEZ', async () => {
    // Prod'daki kusur tam buydu: donmuş hüküm `EAUTH` diyordu ve okuyan
    // kişiyi PAROLA aramaya gönderirdi. Zaman aşımı AYRI bir arızadır.
    health.__setMailStatusForTest(null, 0);
    await health.__runMailProbeForTest(() => new Promise(() => undefined));
    const d = await health.checkMailTransport();
    expect(d.status).toBe('error');
    expect(d.code).toBe('PROBE_TIMEOUT');
    expect(d.code).not.toBe('EAUTH');
  });

  it('🔴 DONMUŞ HÜKÜM TOPARLANIR — sonraki prob YENİ gerçeği yazar', async () => {
    let cagri = 0;
    health.__setMailStatusForTest(null, 0);
    await health.__runMailProbeForTest(() => { cagri++; return new Promise(() => undefined); });
    expect((await health.checkMailTransport()).status).toBe('error');
    await health.__runMailProbeForTest(async () => { cagri++; return true; });
    expect((await health.checkMailTransport()).status).toBe('ok');
    expect(cagri).toBe(2);
  });

  it('🔴 GERÇEK EAUTH HÂLÂ EAUTH — zaman aşımı onu maskelemez', async () => {
    health.__setMailStatusForTest(null, 0);
    await health.__runMailProbeForTest(async () => {
      throw Object.assign(new Error('Invalid login'), { code: 'EAUTH' });
    });
    const d = await health.checkMailTransport();
    expect(d.code).toBe('EAUTH');
  });
});
