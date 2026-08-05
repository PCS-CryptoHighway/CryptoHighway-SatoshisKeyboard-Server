import express from 'express';
import request from 'supertest';
import app from '../../src/app';
import { ErrorCode, HttpError } from '../../src/core/types/error';
import errorMiddleware from '../../src/core/middlewares/error';
import {
  authenticatedKeyGenerator,
  createRateLimiter,
  registrationKeyGenerator,
} from '../../src/core/middlewares/rate-limit';

/**
 * HIZ SINIRI — KİMLİK BAZLI ANAHTARLAMANIN KANITI.
 *
 * Canlı kilit: tek bir global sınır (60 sn / 300) TÜM uçlarda ve IP anahtarlı
 * çalışıyordu. Aynı ev/ofis/okul Wi-Fi'ından oynayan birkaç kişi kotayı
 * doldurunca, o ağdan KAYIT OLMAK isteyen yeni kullanıcı 429 + düz metin
 * alıyordu; iOS istemcisi yalnızca 2xx çözdüğü için ekranda anlamsız bir hata
 * beliriyordu.
 *
 * Testler sınırın SAYISINI değil, KOVANIN KİME AİT OLDUĞUNU sınar: aynı IP,
 * farklı kimlik → ayrı kova. Bu yüzden tavan kasıtlı olarak 1'e çekilir; suite
 * genelinde sınırlar zaten devre dışıdır (NODE_ENV=test).
 */

const buildApp = (middleware: express.RequestHandler, withUser = false) => {
  const app = express();
  app.use(express.json());
  if (withUser) {
    // `authenticator`'ın yaptığı tek şeyi taklit eder: kimliği isteğe iliştirir.
    app.use((req, _res, next) => {
      (req as express.Request & { user?: { uid: string } }).user = { uid: String(req.query.uid) };
      next();
    });
  }
  app.use(middleware);
  app.post('/probe', (_req, res) => {
    res.status(200).json({ ok: true });
  });
  return app;
};

describe('kayıt hunisi sınırı e-posta ile anahtarlanır', () => {
  const limiter = () =>
    createRateLimiter({
      windowMs: 60_000,
      limit: 1,
      keyGenerator: registrationKeyGenerator,
      code: ErrorCode.RATE_LIMITED_SIGNUP,
      message: 'Too many attempts for this email. Please wait a few minutes and try again.',
    });

  it('bir e-postanın kotası bitince AYNI ağdaki başka e-posta hâlâ kayıt olabilmeli', async () => {
    const app = buildApp(limiter());

    const first = await request(app).post('/probe').send({ email: 'busy@cryptohighway.app' });
    const second = await request(app).post('/probe').send({ email: 'busy@cryptohighway.app' });
    // Aynı süreç, aynı IP — yalnızca kimlik farklı. Kilidin can alıcı noktası.
    const newcomer = await request(app)
      .post('/probe')
      .send({ email: 'newcomer@cryptohighway.app' });

    expect(first.status).toBe(200);
    expect(second.status).toBe(429);
    expect(newcomer.status).toBe(200);
  });

  it('aynı e-postanın farklı yazımı ikinci bir kova AÇMAMALI', async () => {
    const app = buildApp(limiter());

    await request(app).post('/probe').send({ email: 'Reader@CryptoHighway.app' });
    const sameIdentity = await request(app)
      .post('/probe')
      .send({ email: ' reader@cryptohighway.app ' });

    expect(sameIdentity.status).toBe(429);
  });

  it('429 cevabı JSON ve ayırt edici kod taşımalı (düz metin DEĞİL)', async () => {
    const app = buildApp(limiter());

    await request(app).post('/probe').send({ email: 'busy@cryptohighway.app' });
    const blocked = await request(app).post('/probe').send({ email: 'busy@cryptohighway.app' });

    expect(blocked.status).toBe(429);
    expect(blocked.headers['content-type']).toMatch(/application\/json/);
    expect(blocked.body).toEqual({
      status: 'error',
      message: expect.stringContaining('Too many attempts'),
      code: ErrorCode.RATE_LIMITED_SIGNUP,
    });
  });

  it('e-posta taşımayan istek sınırsız kalmamalı — IP kovasına düşmeli', async () => {
    const app = buildApp(limiter());

    const first = await request(app).post('/probe').send({});
    const second = await request(app).post('/probe').send({});

    expect(first.status).toBe(200);
    expect(second.status).toBe(429);
  });
});

describe('kimliği doğrulanmış trafik kullanıcı ile anahtarlanır', () => {
  it('aynı ağdaki iki kullanıcı birbirinin kotasını yiyememeli', async () => {
    const app = buildApp(
      createRateLimiter({
        windowMs: 60_000,
        limit: 1,
        keyGenerator: authenticatedKeyGenerator,
        code: ErrorCode.RATE_LIMITED_USER,
        message: 'Too many requests. Please slow down and try again in a minute.',
      }),
      true,
    );

    const heavyFirst = await request(app).post('/probe?uid=heavy-player').send({});
    const heavySecond = await request(app).post('/probe?uid=heavy-player').send({});
    const roommate = await request(app).post('/probe?uid=roommate').send({});

    expect(heavyFirst.status).toBe(200);
    expect(heavySecond.status).toBe(429);
    expect(roommate.status).toBe(200);
    expect(roommate.body).toEqual({ ok: true });
  });
});

describe('gerçek uygulamaya bağlanmış olmalı', () => {
  // Sınırların doğru çalışması, DOĞRU YERE takılı olmadıkça hiçbir şey ifade
  // etmez. Test ortamında tavanlar devre dışıdır (sayı 10.000), bu yüzden
  // kanıt sayıya değil PENCEREYE bakar: kayıt uçlarının penceresi 15 dakika,
  // ağ kalkanının penceresi 1 dakikadır. Hangi pencere görünüyorsa o katman
  // o yolda gerçekten çalışmıştır.
  const resetSeconds = (res: request.Response) => Number(res.headers['ratelimit-reset']);

  it('kayıt ucunda e-posta anahtarlı sınır çalışmalı (15 dk penceresi)', async () => {
    // Geçersiz e-posta: istek doğrulayıcıda durur, veritabanına hiç dokunmaz —
    // ama sınır katmanları çoktan çalışmıştır.
    const res = await request(app).post('/auth/verifications').send({ email: 'not-an-email' });

    expect(res.status).toBe(400);
    expect(resetSeconds(res)).toBeGreaterThan(120);
  });

  it('kendi sınırı olmayan uçta ağ kalkanı çalışmalı (1 dk penceresi)', async () => {
    const res = await request(app).post('/auth/check-username').send({ username: 'x' });

    expect(res.status).toBe(400);
    expect(resetSeconds(res)).toBeLessThanOrEqual(60);
  });
});

describe('uygulama içinden atılan 429 da ayırt edilebilmeli', () => {
  it('kod onayı gibi elle atılan 429 "bilinmeyen hata" görünmemeli', async () => {
    // `auth.controller` kod deneme hakkı bitince 429 atar. Bu cevap JSON'du ama
    // kodu UNKNOWN_ERROR'a düşüyordu; istemci bekleyip tekrar denenebilir bir
    // durumu "bir şeyler ters gitti" diye anlatmak zorunda kalıyordu.
    const app = express();
    app.get('/probe', (_req, _res, next) => {
      next(new HttpError(429, 'Too many attempts. Please request a new code.'));
    });
    app.use(errorMiddleware);

    const res = await request(app).get('/probe');

    expect(res.status).toBe(429);
    expect(res.body.code).toBe(ErrorCode.RATE_LIMITED);
  });
});

describe('anahtar üreticileri', () => {
  const fakeRequest = (body: unknown, ip = '10.0.0.7', uid?: string) =>
    ({ body, ip, user: uid ? { uid } : undefined }) as unknown as express.Request;

  it('e-posta kimliği yazımdan bağımsız tek anahtar üretmeli', () => {
    const written = registrationKeyGenerator(fakeRequest({ email: ' Reader@Mail.com ' }));

    expect(written).toBe(registrationKeyGenerator(fakeRequest({ email: 'reader@mail.com' })));
    // Anahtar IP'ye DÜŞMEMELİ: aynı ağdaki herkesi tek kovaya yazmak,
    // düzeltilen kilidin ta kendisiydi.
    expect(written).toBe('email:reader@mail.com');
  });

  it('e-posta yokken IP anahtarına düşmeli (sınır kaybolmamalı)', () => {
    expect(registrationKeyGenerator(fakeRequest({}))).toBe('ip:10.0.0.7');
    expect(registrationKeyGenerator(fakeRequest({ email: '   ' }))).toBe('ip:10.0.0.7');
  });

  it('kullanıcı anahtarı IP değil uid olmalı, uid yoksa IP', () => {
    expect(authenticatedKeyGenerator(fakeRequest({}, '10.0.0.7', 'uid-1'))).toBe('user:uid-1');
    expect(authenticatedKeyGenerator(fakeRequest({}, '10.0.0.7'))).toBe('ip:10.0.0.7');
  });
});
