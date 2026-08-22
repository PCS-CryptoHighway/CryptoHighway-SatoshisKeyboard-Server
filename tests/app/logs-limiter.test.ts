/**
 * PUBLIC `/logs` UCUNUN KENDİ SINIRLARI — PK-güvenlik-07 (2026-08-22).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `POST /logs/error` `app.use(authenticator)`dan ÖNCE mount edilir: token
 * istemez ve her istek bir Prisma INSERT'tir. Yine de NE hız sınırı NE gövde
 * sınırı taşıyordu — dosyada `rateLimit` importu bile yoktu. Sessiz kayıp:
 * tek bir cihaz tabloyu ve diski doldurabilir, gerçek hata kayıtları
 * gürültüde kaybolur ve KİMSE bir hata GÖRMEZ.
 *
 * ═══ BU DOSYA NE ÇİVİLER ═════════════════════════════════════════════════
 *  1. Cihaz kotası dolunca 429 gelir.
 *  2. Kova ANAHTARLIDIR — komşu cihaz aynı anda 201 alabilmelidir. (Her şeyi
 *     kesen sakat bir sınır da 1. iddiada yeşil yanardı; ayıran iddia budur.)
 *  3. Anahtar İSTEMCİ tarafından üretilir; başlığı döndüren saldırgan sonsuz
 *     kova açamamalıdır — IP katmanı onu tutar. (Cihaz sınırının tiyatro
 *     OLMADIĞININ kanıtı.)
 *  4. Gövde tavanı DAVRANIŞTA vardır: 33kb → 413, 8kb → 201. Kurulum değil
 *     davranış ölçülür; sınır yanlış yere (router içine) konsaydı NO-OP olur
 *     ve bu iddia kızarırdı.
 *  5. REGRESYON: daraltma YOLA BAĞLIDIR — global 100kb tavanı diğer uçlarda
 *     aynen durur.
 *  6. Sınırlar GERÇEK uygulamaya BAĞLIDIR: doğru çalışan ama yanlış yere
 *     takılı bir sınır hiçbir şey ifade etmez.
 *
 * ═══ İZOLASYON ═══════════════════════════════════════════════════════════
 * Sayaçlar süreç belleğindedir ve dosya boyunca YAŞAR. `app.set('trust proxy',
 * 1)` sayesinde her testin KENDİ `X-Forwarded-For` adresi kendi IP kovasını
 * açar — testler birbirinin kotasını yemez. (Tek ortak IP kullansaydım
 * testlerin SIRASI sonucu belirlerdi; bu, sinyal değil gürültüdür.)
 */
import request from 'supertest';
import app from '../../src/app';
import { ErrorCode } from '../../src/core/types/error';
import {
  UI_LOG_DEVICE_LIMIT,
  UI_LOG_NETWORK_LIMIT,
  uiLogDeviceKey,
  uiLogNetworkKey,
} from '../../src/features/ui-log/ui-log.route';
import prisma from '../../src/core/config/db';

/** Doğrulayıcıda duran gövde: DB'ye hiç dokunmaz, ama sınır çoktan işlemiştir. */
const GECERSIZ = { yok: true };
const gecerli = (mesaj: string) => ({ message: mesaj });

const gonder = (ip: string, installId?: string, body: unknown = GECERSIZ) => {
  const r = request(app).post('/logs/error').set('X-Forwarded-For', ip);
  if (installId) r.set('X-Install-Id', installId);
  return r.send(body as object);
};

afterAll(async () => {
  await prisma.uiErrorLog.deleteMany({ where: { message: { startsWith: 'PK07-' } } });
});

describe('/logs/error — cihaz payı', () => {
  it('🔴 aynı cihazdan gelen istekler kotayı doldurunca 429 gelmeli', async () => {
    const IP = '203.0.113.10';
    const CIHAZ = 'pk07-tekrarlayan-cihaz';

    // ⚠ VAKUM KORUMASI: "31. istek 429" iddiası, ilk 30 istek HİÇ ULAŞMASA da
    // (ör. uç 404 olsa) yeşil yanabilirdi. Bu yüzden önce ilk 30'un GERÇEKTEN
    // uca vardığını çiviliyoruz: doğrulayıcıdan dönen 400 = istek 429 DEĞİL,
    // yani sınır bunları geçirdi.
    const oncekiler: number[] = [];
    for (let i = 0; i < UI_LOG_DEVICE_LIMIT; i++) {
      oncekiler.push((await gonder(IP, CIHAZ)).status);
    }
    expect(oncekiler.every(s => s === 400)).toBe(true);

    const asan = await gonder(IP, CIHAZ);

    expect(asan.status).toBe(429);
    expect(asan.headers['content-type']).toMatch(/application\/json/);
    expect(asan.body.code).toBe(ErrorCode.RATE_LIMITED);
  });

  it('🔴 kota ANAHTARLI olmalı — komşu cihaz aynı ağdan hâlâ log yazabilmeli', async () => {
    const IP = '203.0.113.11';
    const YOGUN = 'pk07-yogun-cihaz';
    const KOMSU = 'pk07-komsu-cihaz';

    for (let i = 0; i <= UI_LOG_DEVICE_LIMIT; i++) await gonder(IP, YOGUN);
    expect((await gonder(IP, YOGUN)).status).toBe(429);

    // Ayıran iddia: aynı IP, farklı kimlik. Her şeyi kesen bir sınır burada
    // kızarır. Gövde GEÇERLİ — yalnız "429 değil" değil, ucun UÇTAN UCA
    // çalıştığı (DB yazımı dahil) ölçülür.
    const komsu = await gonder(IP, KOMSU, gecerli('PK07-komsu-cihaz-hala-yazabiliyor'));

    expect(komsu.status).toBe(201);
    expect(komsu.body.data.id).toBeTruthy();
  });

  it('cihaz kimliği yoksa sınır BUHARLAŞMAMALI — IP kovasına düşmeli', async () => {
    const IP = '203.0.113.12';

    for (let i = 0; i < UI_LOG_DEVICE_LIMIT; i++) await gonder(IP);
    const asan = await gonder(IP);

    expect(asan.status).toBe(429);
  });
});

describe('/logs/error — ağ tavanı (cihaz sınırı tiyatro DEĞİL)', () => {
  it('🔴 installId DÖNDÜREREK sınır aşılamamalı', async () => {
    const IP = '203.0.113.20';

    // Anahtarı saldırgan üretir: her istekte YENİ bir kimlik → cihaz kovası hiç
    // dolmaz. Tek başına installId anahtarlı bir sınır burada SONSUZA KADAR
    // yeşil kalırdı. Tutan şey döndürülemeyen IP katmanıdır.
    const durumlar: number[] = [];
    for (let i = 0; i < UI_LOG_NETWORK_LIMIT; i++) {
      durumlar.push((await gonder(IP, `pk07-donen-kimlik-${i}`)).status);
    }
    // VAKUM KORUMASI: hepsi geçmiş olmalı — yoksa "sonraki 429" iddiası
    // yanlış katmanı ölçerdi.
    expect(durumlar.every(s => s === 400)).toBe(true);

    const asan = await gonder(IP, 'pk07-donen-kimlik-son');

    expect(asan.status).toBe(429);
    expect(asan.body.code).toBe(ErrorCode.RATE_LIMITED_NETWORK);
  }, 60000);
});

describe('/logs/error — gövde tavanı DAVRANIŞTA', () => {
  it('🔴 32kb üstü gövde 413 dönmeli (500 DEĞİL)', async () => {
    const IP = '203.0.113.30';
    // ⚠ Bu iddia "sınırı router.use ile koydum" kurulumunu değil DAVRANIŞI
    // ölçer: ayrıştırıcı global `express.json()`DAN SONRA takılsaydı gövde
    // çoktan 100kb tavanıyla okunmuş olur, bu istek 400 alır ve iddia kızarır.
    const res = await gonder(IP, 'pk07-buyuk-govde', gecerli('x'.repeat(33 * 1024)));

    expect(res.status).toBe(413);
    // 413 KANONİK ŞEKİLDE dönmeli: body-parser'ın ham hatası `HttpError`
    // değildir ve `errorMiddleware` onu 500'e yükseltirdi — sınır, istemciye
    // "sunucu çöktü" diye görünürdü.
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.code).toBe(ErrorCode.LIMIT_REACHED);
  });

  it('sınırın ALTINDAKİ gövde normal geçmeli (tavan ucu öldürmemeli)', async () => {
    const IP = '203.0.113.31';
    const res = await gonder(IP, 'pk07-normal-govde', gecerli(`PK07-${'y'.repeat(8 * 1024)}`));

    expect(res.status).toBe(201);
  });

  it('🔴 REGRESYON: daraltma YOLA BAĞLI — global 100kb tavanı diğer uçlarda durmalı', async () => {
    // `/analytics/events` `authenticator` ARKASINDADIR ama gövde ondan ÖNCE,
    // global ayrıştırıcıda okunur. Global tavan yanlışlıkla 32kb'a çekilmiş
    // olsaydı bu istek 401 değil 413 alırdı — kapı tam olarak orayı ölçer.
    const res = await request(app)
      .post('/analytics/events')
      .set('X-Forwarded-For', '203.0.113.32')
      .send({ events: [{ name: 'pk07_probe', props: { pad: 'z'.repeat(60 * 1024) } }] });

    expect(res.status).not.toBe(413);
    expect(res.status).toBe(401);
  });
});

describe('/logs/error — sınırlar GERÇEK uygulamaya bağlı', () => {
  it('🔴 bu yolda görünen tavan UCUN KENDİ tavanı olmalı (ağ kalkanınınki değil)', async () => {
    // Doğru çalışan ama YANLIŞ YERE takılı bir sınır hiçbir şey ifade etmez.
    // Zincirde en son çalışan katman `RateLimit-*` başlıklarını yazar; bu
    // yolda en son çalışan `uiLogDeviceLimiter`dır. Kontrol ucu, kendi sınırı
    // OLMAYAN bir public uçtur: orada kalkanın test tavanı görünür.
    const kendi = await gonder('203.0.113.40', 'pk07-baslik-olcumu');
    const kontrol = await request(app)
      .post('/auth/check-username')
      .set('X-Forwarded-For', '203.0.113.41')
      .send({ username: 'x' });

    expect(kendi.headers['ratelimit-limit']).toBe(String(UI_LOG_DEVICE_LIMIT));
    expect(kontrol.headers['ratelimit-limit']).not.toBe(String(UI_LOG_DEVICE_LIMIT));
  });
});

describe('/logs/error — anahtar üreticileri', () => {
  const sahteIstek = (headers: Record<string, unknown>, ip = '10.0.0.7') =>
    ({ headers, ip }) as never;

  it('başlık varken cihaz anahtarı IP DEĞİL kurulum kimliği olmalı', () => {
    expect(uiLogDeviceKey(sahteIstek({ 'x-install-id': 'cihaz-1' }))).toBe('install:cihaz-1');
    // Aynı ağdaki iki cihaz AYRI kova almalı — düzeltilen kilidin özü.
    expect(uiLogDeviceKey(sahteIstek({ 'x-install-id': 'cihaz-2' }))).not.toBe(
      uiLogDeviceKey(sahteIstek({ 'x-install-id': 'cihaz-1' })),
    );
  });

  it('başlık yok/boşken IP kovasına düşmeli (sınır kaybolmamalı)', () => {
    expect(uiLogDeviceKey(sahteIstek({}))).toBe('ip:10.0.0.7');
    expect(uiLogDeviceKey(sahteIstek({ 'x-install-id': '   ' }))).toBe('ip:10.0.0.7');
    expect(uiLogNetworkKey(sahteIstek({}))).toBe('ip:10.0.0.7');
  });

  it('🔴 anahtar KIRPILMALI — kova adını saldırgan yazıyor, sayaç bellekte', () => {
    const key = uiLogDeviceKey(sahteIstek({ 'x-install-id': 'a'.repeat(5000) }));

    expect(key.length).toBe('install:'.length + 64);
  });

  it('ağ anahtarı istemcinin gönderdiği hiçbir şeye BAKMAMALI (döndürülemez)', () => {
    expect(uiLogNetworkKey(sahteIstek({ 'x-install-id': 'donen' }))).toBe(
      uiLogNetworkKey(sahteIstek({ 'x-install-id': 'baska' })),
    );
  });
});
