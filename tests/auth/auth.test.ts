import redisClient from '../../src/core/config/redis';
import request from 'supertest';
import { getPreVerifiedKey, getResetTokenKey, getVerificationKey } from '../../src/utils/redisKey';
import app from '../../src/app';
import { resetDatabase } from '../utils/resetDatabase';
import { getCache } from '../../src/core/services/redis.service';
// Modülün TAMAMI ayrıca içe aktarılır: `jest.spyOn` ile tek bir yazma çağrısını
// patlatıp "önce hangisi yazılıyor" sorusunu ölçebilmek için (sıra testi).
import * as redisService from '../../src/core/services/redis.service';
import { authSeed } from './seed/auth.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';

const TEST_EMAIL = 'emailverifyuser@cryptohighway.com';
const TEST_USERNAME = 'emailverifyuser';

// SMTP sahtesine DOĞRUDAN DOSYA YOLUNDAN eriş: gönderimi yavaşlatıp/patlatıp
// huninin ne yaptığını gerçekten ölçebilmek için.
//
// NEDEN `jest.requireMock('nodemailer')` DEĞİL: `moduleNameMapper` zaten
// 'nodemailer' adını bu dosyaya çeviriyor; requireMock bunun ÜSTÜNE bir de
// otomatik sahte üretiyor ve elimize uygulamanın kullandığından FARKLI,
// boş bir `sendMail` geçiyordu. O hayalet üzerinde yapılan `mockImplementationOnce`
// hiçbir şeyi değiştirmiyor, testler de sessizce "yeşil" görünüyordu.
import nodemailerMock, { sendMail as sendMailMock } from '../../__mocks__/nodemailer';
// T0-8 testleri Firebase-mock'un iç kayıtlarına bakar: yetim sahnesi kurmak
// (ensureMockUserByEmail) ve silme çağrısını kanıtlamak (deletedMockUids) için.
import * as firebaseMock from '../../src/test-support/firebase-auth.mock';

describe('Auth Flow test', () => {
  beforeAll(async () => {
    await resetDatabase();
    await authSeed();
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }
  }, 60000);

  afterAll(async () => {
    await redisClient.close();
  });

  // ─── POST /auth/verifications ───────────────────────────────────────────────

  describe('POST /auth/verifications', () => {
    it('happy path: should send verification code and store in redis', async () => {
      const redisKey = getVerificationKey(TEST_EMAIL);
      const response = await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });

      expect(response.status).toBe(200);
      expect(response.body.message).toBeDefined();

      const code = await getCache<string>(redisKey);
      expect(code).toBeDefined();
      expect(code).toHaveLength(4);
    });

    it('negative path: should return 400 for invalid email format', async () => {
      const response = await request(app)
        .post('/auth/verifications')
        .send({ email: 'not-an-email' });
      expect(response.status).toBe(400);
    });

    it('negative path: should return 400 when email is missing', async () => {
      const response = await request(app).post('/auth/verifications').send({});
      expect(response.status).toBe(400);
    });
  });

  // ─── SMTP KAYIT HUNİSİNİ KİLİTLEMEMELİ (2026-08-05) ─────────────────────────
  //
  // Eski hâlde her istek YENİ bir transport kuruyor ve gönderimi koşulsuz
  // `await` ediyordu. Nodemailer varsayılanları (connect 120 sn, greeting 30 sn,
  // socket 600 sn) istemcinin 15 sn'lik sınırının ÇOK üstünde. SMTP yavaşladığı
  // anda kod Redis'e yazılmış ve mektup çoğu zaman gitmiş oluyor, ama istemci
  // isteği başarısız sayıyordu: kullanıcı ELİNDE GEÇERLİ KOD VARKEN kayıt
  // ekranından atılıyordu. Aşağıdaki testler o üç davranışı da kilitler.
  describe('SMTP yavaşlığı kayıt hunisini kilitlememeli', () => {
    const SLOW_EMAIL = 'slowsmtp@cryptohighway.com';
    const FAIL_EMAIL = 'failsmtp@cryptohighway.com';
    const REJECT_EMAIL = 'rejectsmtp@cryptohighway.com';

    // iOS APIClient.timeout = 15 sn. Yanıt bunun altında kalmazsa kullanıcı
    // için istek "başarısız"dır — kod doğru olsa bile.
    const CLIENT_TIMEOUT_MS = 15000;

    // Yavaş ama SONUNDA teslim edilen gönderim. İstemci sınırının KASITLI
    // olarak üstünde: yanıt gönderimin bitmesini beklerse test, tam da canlıda
    // yaşanan başarısızlığı ölçer.
    const SLOW_SMTP_MS = 20000;

    it('yavaş gönderim yanıtı geciktirmemeli: istemci sınırından önce 200 + kod Redis’te', async () => {
      sendMailMock.mockImplementationOnce(
        ({ to }: { to: string }) =>
          new Promise(resolve => {
            // `unref`: bu zamanlayıcı testin bitmesini engellemesin — yanıt
            // çoktan verilmiş olacak, gönderim arka planda sürüyor.
            const timer = setTimeout(
              () => resolve({ accepted: [to], rejected: [], messageId: '<slow-msg>' }),
              SLOW_SMTP_MS,
            );
            timer.unref();
          }),
      );

      const startedAt = Date.now();
      const response = await request(app).post('/auth/verifications').send({ email: SLOW_EMAIL });
      const elapsed = Date.now() - startedAt;

      expect(response.status).toBe(200);
      expect(elapsed).toBeLessThan(CLIENT_TIMEOUT_MS);

      // Asıl mesele: kullanıcının kodu GERÇEKTEN elinde olmalı.
      const code = await getCache<string>(getVerificationKey(SLOW_EMAIL));
      expect(code).toHaveLength(4);
    }, 30000);

    it('kesin SMTP hatası 500 dönmeli: asla gelmeyecek kod beklettirilmez', async () => {
      sendMailMock.mockImplementationOnce(() => Promise.reject(new Error('ECONNREFUSED')));

      const response = await request(app).post('/auth/verifications').send({ email: FAIL_EMAIL });
      expect(response.status).toBe(500);
    });

    it('SMTP alıcıyı reddederse 500 dönmeli', async () => {
      sendMailMock.mockImplementationOnce(({ to }: { to: string }) =>
        Promise.resolve({ accepted: [], rejected: [to], messageId: '<test-msg>' }),
      );

      const response = await request(app).post('/auth/verifications').send({ email: REJECT_EMAIL });
      expect(response.status).toBe(500);
    });

    it('istek başına yeni transport kurulmamalı: paylaşılan havuz kullanılır', async () => {
      // `clearMocks` her testten önce çağrı kaydını sıfırlar; modül yükleme
      // anındaki tek kurulum bu sayede sayıma girmez. Burada sayılan YALNIZCA
      // istek sırasında kurulan transport'lardır — beklenen: sıfır.
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });

      expect(nodemailerMock.createTransport).not.toHaveBeenCalled();
    });

    it('paylaşılan transporter havuzlu ve istemci sınırının altında timeout ile kurulmalı', () => {
      // Modülü İZOLE bir kayıt defterinde yeniden yükleyip kurulum
      // seçeneklerini okuyoruz; ana defterdeki kurulum test başlamadan önce
      // gerçekleştiği için çağrı kaydı `clearMocks` ile silinmiş olurdu.
      let options: Record<string, unknown> | undefined;
      jest.isolateModules(() => {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        require('../../src/core/config/transporter');
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const isolated = require('../../__mocks__/nodemailer') as {
          default: { createTransport: jest.Mock };
        };
        const calls = isolated.default.createTransport.mock.calls;
        options = calls[calls.length - 1]?.[0];
      });

      expect(options).toBeDefined();
      expect(options!.pool).toBe(true);
      // BAĞLANTI KURULAMAMA sinyali istemcinin 15 sn'lik sınırından ÇOK önce
      // gelmeli; aksi hâlde sunucu hâlâ beklerken istemci çoktan pes eder.
      expect(options!.connectionTimeout as number).toBeLessThanOrEqual(5000);
      expect(options!.greetingTimeout as number).toBeLessThanOrEqual(5000);
      // `socketTimeout` BİR GÖNDERİM SON TARİHİ DEĞİL, ATIL SÜREDİR
      // (nodemailer: "Time of inactivity until the connection is closed").
      // Bu testin ilk hâli onu yanıt sınırı sanıp <=5 sn çiviliyordu; o değer
      // havuzu işlevsiz bırakıyordu (her bağlantı 5 sn sonra ölüp yeniden
      // kuruluyor, üstelik ERROR loglanıyordu). Doğru sözleşme: havuzun
      // yeniden kullanımına izin verecek kadar UZUN, nodemailer
      // varsayılanından (1 saat) belirgin KISA.
      expect(options!.socketTimeout as number).toBeGreaterThanOrEqual(30_000);
      expect(options!.socketTimeout as number).toBeLessThanOrEqual(120_000);
    });
  });

  // ─── POST /auth/check-email ─────────────────────────────────────────────────

  describe('POST /auth/check-email', () => {
    it('happy path: should return exists=true for seeded email', async () => {
      const res = await request(app).post('/auth/check-email').send({ email: TEST_EMAIL });
      expect(res.status).toBe(200);
      expect(res.body.data.exists).toBe(true);
    });

    it('happy path: should return exists=false for unknown email', async () => {
      const res = await request(app)
        .post('/auth/check-email')
        .send({ email: 'nonexistent@example.com' });
      expect(res.status).toBe(200);
      expect(res.body.data.exists).toBe(false);
    });

    it('negative path: should return 400 for invalid email', async () => {
      const res = await request(app).post('/auth/check-email').send({ email: 'not-an-email' });
      expect(res.status).toBe(400);
    });
  });

  // ─── POST /auth/check-username ──────────────────────────────────────────────

  describe('POST /auth/check-username', () => {
    it('happy path: should return exists=true for seeded username', async () => {
      const res = await request(app)
        .post('/auth/check-username')
        .send({ username: TEST_USERNAME });
      expect(res.status).toBe(200);
      expect(res.body.data.exists).toBe(true);
    });

    it('happy path: should return exists=false for unknown username', async () => {
      const res = await request(app)
        .post('/auth/check-username')
        .send({ username: 'nonexistentuser999' });
      expect(res.status).toBe(200);
      expect(res.body.data.exists).toBe(false);
    });

    it('negative path: should return 400 for username too short', async () => {
      const res = await request(app).post('/auth/check-username').send({ username: 'ab' });
      expect(res.status).toBe(400);
    });
  });

  // ─── POST /auth/check-user-existence ────────────────────────────────────────

  describe('POST /auth/check-user-existence', () => {
    it('happy path: should return exists=true for seeded email', async () => {
      const res = await request(app)
        .post('/auth/check-user-existence')
        .send({ email: TEST_EMAIL });
      expect(res.status).toBe(200);
      expect(res.body.data.exists).toBe(true);
    });

    it('happy path: should return exists=false for unknown email', async () => {
      const res = await request(app)
        .post('/auth/check-user-existence')
        .send({ email: 'nobody@example.com' });
      expect(res.status).toBe(200);
      expect(res.body.data.exists).toBe(false);
    });

    it('negative path: should return 400 for invalid email', async () => {
      const res = await request(app)
        .post('/auth/check-user-existence')
        .send({ email: 'invalid' });
      expect(res.status).toBe(400);
    });
  });

  // ─── POST /auth/verifications/confirm - signup ──────────────────────────────

  describe('POST /auth/verifications/confirm (type: signup)', () => {
    it('happy path: should confirm signup verification code', async () => {
      const redisKey = getVerificationKey(TEST_EMAIL);
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });

      const code = await getCache<string>(redisKey);
      const response = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code, type: 'signup' });

      expect(response.status).toBe(200);
      expect(response.body.message).toMatch(/successfull/);

      const redisCode = await getCache<string>(redisKey);
      expect(redisCode).toBeNull();
    });

    it('negative path: should return 400 for wrong verification code', async () => {
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });
      const response = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code: '0000', type: 'signup' });
      expect(response.status).toBe(400);
    });

    it('negative path: should return 400 for missing type', async () => {
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });
      const code = await getCache<string>(getVerificationKey(TEST_EMAIL));
      const response = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code });
      expect(response.status).toBe(400);
    });
  });

  // ─── POST /auth/verifications/confirm - pre-verify ──────────────────────────

  describe('POST /auth/verifications/confirm (type: pre-verify)', () => {
    it('happy path: should pre-verify email and cache the result', async () => {
      const redisKey = getVerificationKey(TEST_EMAIL);
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });

      const code = await getCache<string>(redisKey);
      const response = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code, type: 'pre-verify' });

      expect(response.status).toBe(200);
      expect(response.body.message).toBeDefined();

      const verificationCode = await getCache<string>(redisKey);
      expect(verificationCode).toBeNull();

      const preVerified = await getCache<string>(getPreVerifiedKey(TEST_EMAIL));
      expect(preVerified).toBe('true');
    });
  });

  // ─── E-POSTA YAZIMI (2026-08-05 canlı kayıt kilidi) ─────────────────────────
  //
  // Kod GÖNDERİLİRKEN kullanıcının yazdığı hâl, ONAYLANIRKEN küçük harfli hâl
  // geliyordu. Anahtar e-postadan birebir kurulduğu için kod ASLA bulunamıyor
  // ve e-postasında tek bir büyük harf olan hiç kimse kayıt olamıyordu.
  // Aşağıdaki üç test tam da o yazım farkını taklit eder.
  describe('e-posta yazımı huniyi kırmamalı', () => {
    const MIXED_CASE = 'EmailVerifyUser@CryptoHighway.com';
    const LOWER = MIXED_CASE.toLowerCase();

    it('büyük harfle istenen kod, küçük harfle onaylanabilmeli', async () => {
      await request(app).post('/auth/verifications').send({ email: MIXED_CASE });

      // Kod, YAZIMDAN BAĞIMSIZ tek bir anahtar altında durmalı.
      const code = await getCache<string>(getVerificationKey(LOWER));
      expect(code).toHaveLength(4);

      const response = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: LOWER, code, type: 'pre-verify' });

      expect(response.status).toBe(200);
    });

    it('pre-verified işareti yazımdan bağımsız okunmalı', async () => {
      await request(app).post('/auth/verifications').send({ email: LOWER });
      const code = await getCache<string>(getVerificationKey(LOWER));

      // Karışık yazımla onayla…
      const response = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: MIXED_CASE, code, type: 'pre-verify' });
      expect(response.status).toBe(200);

      // …küçük harfli anahtardan okunabilmeli (POST /users Firebase jetonundaki
      // e-postayı kullanır ve Firebase her zaman küçük harf döner).
      const preVerified = await getCache<string>(getPreVerifiedKey(LOWER));
      expect(preVerified).toBe('true');
    });

    it('reset token anahtarı da yazımdan bağımsız olmalı', async () => {
      await request(app).post('/auth/verifications').send({ email: MIXED_CASE });
      const code = await getCache<string>(getVerificationKey(LOWER));

      const confirmRes = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: LOWER, code, type: 'reset-password' });

      expect(confirmRes.status).toBe(200);
      expect(confirmRes.body.resetToken).toBeDefined();

      const storedByMixedCase = await getCache<string>(getResetTokenKey(MIXED_CASE));
      expect(storedByMixedCase).toBeDefined();
      expect(storedByMixedCase).not.toBeNull();
    });
  });

  // ─── reset-password flow ─────────────────────────────────────────────────────

  describe('reset password flow', () => {
    it('happy path: should confirm code, get reset token, and reset password', async () => {
      const redisKey = getVerificationKey(TEST_EMAIL);
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });

      const code = await getCache<string>(redisKey);
      const confirmRes = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code, type: 'reset-password' });

      expect(confirmRes.status).toBe(200);
      expect(confirmRes.body.resetToken).toBeDefined();

      const resetPasswordData = {
        email: TEST_EMAIL,
        password: 'Resetpassword1234!',
        resetToken: confirmRes.body.resetToken,
      };

      const resetPasswordRes = await request(app)
        .post('/auth/reset-password')
        .send(resetPasswordData);
      expect(resetPasswordRes.status).toBe(204);

      const user = await signInTestUser(resetPasswordData.email, resetPasswordData.password);
      expect(user).toBeDefined();
      expect(user.idToken).toBeDefined();
      expect(user.localId).toBeDefined();

      const redisCode = await getCache<string>(getResetTokenKey(TEST_EMAIL));
      expect(redisCode).toBeNull();
    }, 50000);

    it('negative path: should return 400 for invalid reset token', async () => {
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });
      const code = await getCache<string>(getVerificationKey(TEST_EMAIL));
      await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code, type: 'reset-password' });

      const res = await request(app).post('/auth/reset-password').send({
        email: TEST_EMAIL,
        password: 'Resetpassword1234!',
        resetToken: 'invalid-token',
      });
      expect(res.status).toBe(400);
    });

    it('negative path: should return 404 when reset token not found', async () => {
      const res = await request(app).post('/auth/reset-password').send({
        email: 'nobody@example.com',
        password: 'Resetpassword1234!',
        resetToken: 'nonexistent-token',
      });
      expect(res.status).toBe(404);
    });

    it('negative path: should return 400 for invalid password format', async () => {
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });
      const code = await getCache<string>(getVerificationKey(TEST_EMAIL));
      const confirmRes = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code, type: 'reset-password' });

      const res = await request(app).post('/auth/reset-password').send({
        email: TEST_EMAIL,
        password: 'weak',
        resetToken: confirmRes.body.resetToken,
      });
      expect(res.status).toBe(400);
    });
  });

  // ─── PRE-VERIFY: SIRA ve ÖMÜR (2026-08-05 huni denetimi) ────────────────────
  //
  // Bu iki test, kaydın "doğru kodu girdim ama olmadı" diye öldüğü iki sessiz
  // yolu kapatır: (1) işaret yazılmadan kodun silinmesi, (2) işaretin huni
  // bitmeden ölmesi.
  describe('pre-verify: kanıt önce yazılır, sonra kod silinir', () => {
    const FUNNEL_IP = '198.51.100.11';

    it('işaret yazılamazsa kod SİLİNMEMELİ — kullanıcı elindeki kodla tekrar deneyebilmeli', async () => {
      await request(app)
        .post('/auth/verifications')
        .set('X-Forwarded-For', FUNNEL_IP)
        .send({ email: TEST_EMAIL });
      const code = await getCache<string>(getVerificationKey(TEST_EMAIL));
      expect(code).toHaveLength(4);

      // Redis'in "pre-verified" yazımını reddettiği anı taklit et. Diğer
      // anahtarlar normal çalışsın ki test yalnızca SIRAYI ölçsün.
      const realSetCache = redisService.setCache;
      const spy = jest.spyOn(redisService, 'setCache').mockImplementation((async (
        key: string,
        value: unknown,
        ttlSeconds?: number,
      ) => {
        if (key.startsWith('pre-verified:')) {
          throw new Error('redis pre-verified yazamadı (test)');
        }
        await realSetCache(key, value, ttlSeconds);
      }) as typeof redisService.setCache);

      try {
        const res = await request(app)
          .post('/auth/verifications/confirm')
          .set('X-Forwarded-For', FUNNEL_IP)
          .send({ email: TEST_EMAIL, code, type: 'pre-verify' });
        expect(res.status).toBeGreaterThanOrEqual(500);
      } finally {
        spy.mockRestore();
      }

      // KANIT: kod hâlâ yerinde. Ters sırada (önce sil, sonra yaz) burada
      // null olurdu ve kullanıcı doğru kodla 400 yerdi.
      expect(await getCache<string>(getVerificationKey(TEST_EMAIL))).toBe(code);

      const retry = await request(app)
        .post('/auth/verifications/confirm')
        .set('X-Forwarded-For', FUNNEL_IP)
        .send({ email: TEST_EMAIL, code, type: 'pre-verify' });
      expect(retry.status).toBe(200);
    });

    it('işaret, kayıt hunisini bekleyecek kadar yaşamalı (30 dk yetmiyordu)', async () => {
      await request(app)
        .post('/auth/verifications')
        .set('X-Forwarded-For', FUNNEL_IP)
        .send({ email: TEST_EMAIL });
      const code = await getCache<string>(getVerificationKey(TEST_EMAIL));

      const res = await request(app)
        .post('/auth/verifications/confirm')
        .set('X-Forwarded-For', FUNNEL_IP)
        .send({ email: TEST_EMAIL, code, type: 'pre-verify' });
      expect(res.status).toBe(200);

      // Kod onayı ile POST /users arasında isim/kullanıcı adı/şifre/avatar
      // ekranları var; bu aralık saatlerle ölçülebilir. Bir saatin altındaki
      // her ömür kullanıcıyı doğrulama kapısında kilitler.
      const ttl = await redisClient.ttl(getPreVerifiedKey(TEST_EMAIL));
      expect(ttl).toBeGreaterThan(60 * 60);
    });
  });

  // ─── YANLIŞ KOD CEZASI KİMİ BAĞLAR (2026-08-05 huni denetimi) ───────────────
  //
  // Sayaç yalnızca e-postaya bağlıyken, birinin e-postasını bilen herkes 5
  // yanlış istekle o kişinin geçerli kodunu sildirebiliyordu.
  describe('yanlış kod cezası, denemeyi yapan kaynağı bağlar', () => {
    const VICTIM_IP = '198.51.100.21';
    const STRANGER_IP = '203.0.113.21';
    const LOCKED_IP = '203.0.113.31';

    it('yabancı kaynağın yanlış denemeleri kurbanın kodunu ÖLDÜRMEMELİ', async () => {
      await request(app)
        .post('/auth/verifications')
        .set('X-Forwarded-For', VICTIM_IP)
        .send({ email: TEST_EMAIL });
      const code = await getCache<string>(getVerificationKey(TEST_EMAIL));
      expect(code).toHaveLength(4);

      // Yabancı kaynak tavanı aşacak kadar dener (kod 1000-9999 aralığında
      // üretildiği için '0000' kesinlikle yanlıştır).
      for (let i = 0; i < 6; i++) {
        await request(app)
          .post('/auth/verifications/confirm')
          .set('X-Forwarded-For', STRANGER_IP)
          .send({ email: TEST_EMAIL, code: '0000', type: 'pre-verify' });
      }

      // KANIT 1: kurbanın kodu duruyor.
      expect(await getCache<string>(getVerificationKey(TEST_EMAIL))).toBe(code);

      // KANIT 2: kurban kendi kaynağından hâlâ geçebiliyor.
      const victim = await request(app)
        .post('/auth/verifications/confirm')
        .set('X-Forwarded-For', VICTIM_IP)
        .send({ email: TEST_EMAIL, code, type: 'pre-verify' });
      expect(victim.status).toBe(200);
    });

    it('aynı kaynak 5. yanlış denemede kilitlenmeli ve DOĞRU kodla bile geçememeli', async () => {
      await request(app)
        .post('/auth/verifications')
        .set('X-Forwarded-For', LOCKED_IP)
        .send({ email: TEST_EMAIL });
      const code = await getCache<string>(getVerificationKey(TEST_EMAIL));

      for (let i = 1; i <= 4; i++) {
        const res = await request(app)
          .post('/auth/verifications/confirm')
          .set('X-Forwarded-For', LOCKED_IP)
          .send({ email: TEST_EMAIL, code: '0000', type: 'pre-verify' });
        expect(res.status).toBe(400);
      }

      const fifth = await request(app)
        .post('/auth/verifications/confirm')
        .set('X-Forwarded-For', LOCKED_IP)
        .send({ email: TEST_EMAIL, code: '0000', type: 'pre-verify' });
      expect(fifth.status).toBe(429);

      // Kilit gerçek: doğru kod bile pencere dolmadan geçmez.
      const withRealCode = await request(app)
        .post('/auth/verifications/confirm')
        .set('X-Forwarded-For', LOCKED_IP)
        .send({ email: TEST_EMAIL, code, type: 'pre-verify' });
      expect(withRealCode.status).toBe(429);
    });

    it('yeni kod istemek, o kaynağın kilidini açmalı (huninin çıkış kapısı)', async () => {
      // Bir önceki test LOCKED_IP'yi kilitli bıraktı; kullanıcı "Tekrar
      // gönder"e basıyor.
      await request(app)
        .post('/auth/verifications')
        .set('X-Forwarded-For', LOCKED_IP)
        .send({ email: TEST_EMAIL });
      const freshCode = await getCache<string>(getVerificationKey(TEST_EMAIL));

      const res = await request(app)
        .post('/auth/verifications/confirm')
        .set('X-Forwarded-For', LOCKED_IP)
        .send({ email: TEST_EMAIL, code: freshCode, type: 'pre-verify' });
      expect(res.status).toBe(200);
    });
  });

  // ─── T0-8 KAYIT KAPISI (2026-08-08 canlı vakası) ─────────────────────────────
  //
  // Yaşanan: kayıtlı bir e-posta kayıt hunisine girdi, kod ALDI, doğruladı,
  // 5 ekran doldurdu ve EN SON adımda "email-already-in-use" çıkmazına düştü.
  // Kural: çakışma İLK adımda söylenir; yetim hesap (Firebase var / DB yok)
  // kod kanıtıyla onarılır. Bu blok her iki kuralı da kilitler.

  describe('T0-8: POST /auth/verifications (intent: signup) — kayıt kapısı', () => {
    it('kayıtlı e-posta signup kodu ALAMAZ: 200 + status registered, kod yazılmaz, mektup gitmez', async () => {
      // Önceki testler TEST_EMAIL'e kod bırakmış olabilir — sahne temizlenir;
      // bu test "kod YAZILMADI" iddiasını ancak temiz zeminde kanıtlar.
      await redisService.delCache(getVerificationKey(TEST_EMAIL));
      const mailCallsBefore = sendMailMock.mock.calls.length;

      const res = await request(app)
        .post('/auth/verifications')
        .send({ email: TEST_EMAIL, intent: 'signup' });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('registered');
      expect(await getCache<string>(getVerificationKey(TEST_EMAIL))).toBeNull();
      expect(sendMailMock.mock.calls.length).toBe(mailCallsBefore);
    });

    it('müsait e-posta signup ile normal akar: kod yazılır + status sent', async () => {
      const FRESH = 'freshsignup@cryptohighway.com';
      const res = await request(app)
        .post('/auth/verifications')
        .send({ email: FRESH, intent: 'signup' });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('sent');
      const code = await getCache<string>(getVerificationKey(FRESH));
      expect(code).toHaveLength(4);
    });

    it("intent'siz istek kayıtlı e-postaya da kod gönderir (şifre-sıfırlama yolu regresyonsuz)", async () => {
      // Aynı ucu Forgot Password da kullanır; kapı YALNIZ signup niyetine
      // bakar. intent göndermeyen eski istemci ve reset akışı değişmemeli.
      await redisService.delCache(getVerificationKey(TEST_EMAIL));

      const res = await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });

      expect(res.status).toBe(200);
      expect(await getCache<string>(getVerificationKey(TEST_EMAIL))).toHaveLength(4);
    });
  });

  describe('T0-8d: yetim hesap onarımı — pre-verify kanıtıyla', () => {
    it('yetim Firebase hesabı, kod kanıtıyla temizlenir (deleteUser çağrılır)', async () => {
      const ORPHAN = 'orphanrepair@cryptohighway.com';
      // Yarım doğum sahnesi: Firebase-mock'ta hesap VAR, DB'de satır YOK.
      const orphanUser = await firebaseMock.ensureMockUserByEmail(ORPHAN);

      const sendRes = await request(app)
        .post('/auth/verifications')
        .send({ email: ORPHAN, intent: 'signup' });
      // Yetim kapıdan GEÇER: sahiplik kanıtlanmadan ne bilgi verilir ne silinir.
      expect(sendRes.body.status).toBe('sent');

      const code = await getCache<string>(getVerificationKey(ORPHAN));
      const confirmRes = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: ORPHAN, code, type: 'pre-verify' });

      expect(confirmRes.status).toBe(200);
      expect(await getCache<string>(getPreVerifiedKey(ORPHAN))).toBe('true');
      expect(firebaseMock.deletedMockUids).toContain(orphanUser.uid);
      // Enkaz gerçekten kalkmış: Firebase-mock artık bu e-postayı tanımıyor.
      await expect(firebaseMock.getMockUserByEmail(ORPHAN)).rejects.toMatchObject({
        code: 'auth/user-not-found',
      });
    });

    it('kanıt yoksa dokunulmaz: yanlış kod yetimi SİLMEZ', async () => {
      const ORPHAN = 'orphanuntouched@cryptohighway.com';
      const orphanUser = await firebaseMock.ensureMockUserByEmail(ORPHAN);

      await request(app).post('/auth/verifications').send({ email: ORPHAN, intent: 'signup' });
      const realCode = await getCache<string>(getVerificationKey(ORPHAN));
      const wrongCode = realCode === '9999' ? '1111' : '9999';

      const confirmRes = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: ORPHAN, code: wrongCode, type: 'pre-verify' });

      expect(confirmRes.status).toBe(400);
      expect(firebaseMock.deletedMockUids).not.toContain(orphanUser.uid);
      await expect(firebaseMock.getMockUserByEmail(ORPHAN)).resolves.toMatchObject({
        uid: orphanUser.uid,
      });
    });

    it("DB'li hesap ASLA silinmez: kayıtlı e-posta pre-verify geçse bile deleteUser çağrılmaz", async () => {
      // TEST_EMAIL seed'de DB satırıyla var = 'registered'. Onarım dalı
      // yalnız 'orphan' durumunda girilir; DB'li hesabın Firebase kaydını
      // silmek gerçek kullanıcının girişini yok ederdi.
      await request(app).post('/auth/verifications').send({ email: TEST_EMAIL });
      const code = await getCache<string>(getVerificationKey(TEST_EMAIL));

      const dbUser = await firebaseMock.getMockUserByEmail(TEST_EMAIL);
      const confirmRes = await request(app)
        .post('/auth/verifications/confirm')
        .send({ email: TEST_EMAIL, code, type: 'pre-verify' });

      expect(confirmRes.status).toBe(200);
      expect(firebaseMock.deletedMockUids).not.toContain(dbUser.uid);
    });
  });
});
