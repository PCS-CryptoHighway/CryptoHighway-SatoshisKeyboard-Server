import request from 'supertest';
import type { Express } from 'express';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * `POST /pre-registrations/request` — IP BAŞINA HIZ SINIRI (F11.7, 2026-09-04).
 *
 * 08-backend-bug:262 bulgusu: uç PUBLIC ve sınırsızdı; her istek bir doğrulama
 * MAİLİ atar. Bir döngü saniyede yüzlerce mail attırabilir (SMTP kotası +
 * gönderen itibarı = hunideki en sıcak adımın borusu). iOS paylaşım bağlantısı
 * bu uca trafik getirmeden ÖNCE kapı indi.
 *
 * ÇİVİ: N istek 202 → N+1. istek 429 ve o istekte MAİL ATILMAZ (mailer mock'u
 * tam N kez çağrılır — "429 döndü ama mail yine gitti" yarı-kapı olurdu).
 * MUTASYON KANITI: route'tan `preRegistrationRequestLimiter` sökülünce 4. istek
 * 202 döner ve mailer 4 kez çağrılır → kırmızı.
 */
jest.mock('../../src/features/pre-registration/pre-registration.mailer', () => ({
  sendPreRegistrationEmail: jest.fn().mockResolvedValue({ messageId: 'test' }),
  sendPreRegistrationSuccessEmail: jest.fn().mockResolvedValue({ messageId: 'test' }),
}));

const mailer = jest.requireMock(
  '../../src/features/pre-registration/pre-registration.mailer',
) as { sendPreRegistrationEmail: jest.Mock };

const SINIR = 3;
let app: Express;

beforeAll(async () => {
  // Route modülü limiti YÜKLENİRKEN okur — env, uygulama içe alınmadan önce.
  process.env.PREREG_REQUEST_MAX = String(SINIR);
  app = (await import('../../src/app')).default;
  await resetDatabase();
}, 120000);

afterAll(() => {
  delete process.env.PREREG_REQUEST_MAX;
});

describe('POST /pre-registrations/request — hız sınırı', () => {
  it(`🔴 ${SINIR} istek 202, ${SINIR + 1}. istek 429 ve o istekte mail ATILMAZ`, async () => {
    mailer.sendPreRegistrationEmail.mockClear();
    for (let i = 1; i <= SINIR; i++) {
      const r = await request(app)
        .post('/pre-registrations/request')
        .send({ email: `limit${i}@example.com`, source: 'share-ios' });
      // VAKUM: sınırın altındakiler GERÇEKTEN geçiyor (kapı her şeyi kesmiyor).
      expect({ i, status: r.status }).toEqual({ i, status: 202 });
    }
    const r = await request(app)
      .post('/pre-registrations/request')
      .send({ email: `limit${SINIR + 1}@example.com`, source: 'share-ios' });
    expect({ status: r.status, ok: r.body?.ok }).toEqual({ status: 429, ok: false });
    expect(mailer.sendPreRegistrationEmail).toHaveBeenCalledTimes(SINIR);
  }, 60000);
});
