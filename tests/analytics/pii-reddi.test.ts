/**
 * PK-guvenlik-06 — TELEMETRİDE SUNUCU TARAFI PII KAPISI (2026-08-22).
 *
 * KUSUR: PII kapısı YALNIZ istemcideydi (`AuthTelemetry.acceptToken`).
 * Sunucuda `props`/`meta` için hiçbir reddeden kapı yoktu; kapıyı atlayan
 * bir istemci e-postayı/jetonu doğrudan `Json` sütununa yazardı.
 *
 * 🔴 BU SÜİTİN ASIL İŞİ İKİ TARAFLIDIR. "Her şeyi reddet" diyen bir kapı da
 * yalnızca reddi ölçen bir süitte yeşil yanardı. Bu yüzden aşağıda ÖNCE
 * BUGÜN CANLIDA GÖNDERİLEN gerçek şekiller 202/geçerli KALMALI diye kapıya
 * bağlandı — kapı ölçümü öldürürse huninin yarısı sessizce kaybolur.
 *
 * İKİ KANAL AYNI SÜİTTE koşar (İkiz Ekran Kuralı): `/analytics/events` ve
 * `/logs/error`. Biri yeşil kalıp diğeri açık kalırsa ihlal görünmez olurdu.
 *
 * HARNESS NOTU — kapı KENDİ KURULUMUNU ölçmemeli: test edilen şey ÜRETİM
 * router'ı (`analytics.route`) ve ÜRETİM şemasıdır (`createUiLogRequestSchema`),
 * yeniden yazılmış bir kopya değil. `/logs/error` router'ı controller→servis→
 * Prisma zincirini çektiği için orada ŞEMA doğrudan koşulur; şemanın gerçekten
 * o ucun kapısı olduğu ise KAYNAKTAN, sembolle doğrulanır (aşağıdaki
 * "kablolama" testi).
 */

jest.mock('../../src/features/analytics/analytics.queue', () => ({
  ANALYTICS_QUEUE_NAME: 'analytics_events',
  analyticsQueue: { add: jest.fn().mockResolvedValue(undefined) },
}));

import fs from 'fs';
import path from 'path';
import express from 'express';
import request from 'supertest';
import { DecodedIdToken } from 'firebase-admin/lib/auth/token-verifier';
import analyticsRouter from '../../src/features/analytics/analytics.route';
import errorMiddleware from '../../src/core/middlewares/error';
import { AuthRequest } from '../../src/core/types/request';
import { createUiLogRequestSchema } from '../../src/features/ui-log/ui-log.schema';
import { acceptToken, looksLikeSecret } from '../../src/core/validation/pii-gate';

/** Gerçek `DecodedIdToken` şekli — `as` iddiası YOK, alanlar doldurulur. */
const stubUser: DecodedIdToken = {
  aud: 'cryptohighway-test',
  auth_time: 0,
  exp: 0,
  firebase: { identities: {}, sign_in_provider: 'custom' },
  iat: 0,
  iss: 'https://securetoken.google.com/cryptohighway-test',
  sub: 'u-pii-reddi',
  uid: 'u-pii-reddi',
};

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  (req as AuthRequest).user = stubUser;
  next();
});
app.use('/analytics', analyticsRouter);
app.use(errorMiddleware);

const postProps = (props: unknown) =>
  request(app)
    .post('/analytics/events')
    .send({ events: [{ name: 'login', props }] });

const parseUiLog = (body: unknown) => createUiLogRequestSchema.safeParse({ body });

// ─────────────────────────────────────────────────────────────────────────────
describe('PK-guvenlik-06 · birim — pii-gate kural kümesi', () => {
  it('VAKUM KORUMASI: meşru jetonlar KABUL edilir (kapı her şeyi reddetmiyor)', () => {
    // Bu test önce gelir. Geçmezse aşağıdaki "reddedildi" iddialarının hiçbiri
    // bir şey kanıtlamaz — hepsi "kapı kapalı" ile aynı şekle sahip olurdu.
    expect(acceptToken('otp_sent')).toBe(true);
    expect(acceptToken('BTC')).toBe(true);
    expect(acceptToken('sub.premium')).toBe(true);
    expect(acceptToken('client.empty_response')).toBe(true);
    expect(acceptToken('confirm_verification_code')).toBe(true);
  });

  it('e-posta REDDEDİLİR — kalemin adını taşıyan asıl tehdit', () => {
    expect(acceptToken('a@b.com')).toBe(false);
    expect(looksLikeSecret('kullanici@ornek.com')).toBe(true);
    expect(looksLikeSecret('iletisim: ad.soyad@sirket.co.uk hemen')).toBe(true);
  });

  it('JWT / Bearer / özel anahtar REDDEDİLİR', () => {
    expect(acceptToken('eyJhbGciOi.x.y')).toBe(false);
    expect(looksLikeSecret('Bearer abc.def.ghi')).toBe(true);
    expect(looksLikeSecret('-----BEGIN RSA PRIVATE KEY-----')).toBe(true);
    expect(looksLikeSecret('sk_live_abcdefgh1234')).toBe(true);
  });

  it('telefon (E.164) ve Luhn geçen kart numarası REDDEDİLİR', () => {
    expect(looksLikeSecret('+905551234567')).toBe(true);
    expect(looksLikeSecret('4539578763621486')).toBe(true);
    expect(looksLikeSecret('4539 5787 6362 1486')).toBe(true);
  });

  /**
   * 🔴 PLANDAN BİLİNÇLİ SAPMA — ÖLÇÜMLE. Kalemin taslağı "6+ haneli bitişik
   * sayı dizisi REDDEDİLİR" diyordu ve `acceptToken('123456') === false`
   * bekliyordu. UYGULANMADI, çünkü `AnalyticsManager.trackPurchase` fiyatı
   * `price: "\(product.price)"` ile MAĞAZA YEREL PARA BİRİMİNDE yollar ve
   * hedef global. IDR/VND vitrinlerinde bir IAP fiyatı rutin olarak 7 hane.
   * O kural `purchase_success`i yalnız yüksek-kupürlü pazarlarda 400'e
   * düşürürdü: MONEY IN hunisinin en pahalı olayı, sessizce, ülkeye göre.
   * Telefon/kart endişesi yukarıdaki İKİ DAR kuralla karşılanıyor.
   */
  it('REGRESYON: yerel para birimi fiyat jetonu KABUL edilir (7 hane, IDR)', () => {
    expect(acceptToken('1499000')).toBe(true);
    expect(acceptToken('123456')).toBe(true);
    expect(acceptToken('9.99')).toBe(true);
    expect(looksLikeSecret('1499000')).toBe(false);
  });

  /**
   * 🔴 İKİNCİ BİLİNÇLİ SAPMA. Taslak "UUID/IDFV biçimi REDDEDİLİR" diyordu.
   * UYGULANMADI: BİZİM `install_id`imiz `UUID().uuidString`tir ve her
   * `/logs/error` olayının `meta`sında gider. Kural uygulansaydı kapı
   * telemetrinin TAMAMINI keserdi. Kimliği ŞEKİL değil KANAL belirler.
   */
  it('REGRESYON: install_id UUID sır sayılmaz (yoksa her olay düşerdi)', () => {
    expect(looksLikeSecret('550E8400-E29B-41D4-A716-446655440000')).toBe(false);
    expect(looksLikeSecret('9F2A1C4B')).toBe(false); // FunnelTelemetry `sid`
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('PK-guvenlik-06 · /analytics/events props kapısı', () => {
  it('VAKUM KORUMASI: temiz yük 202 döner (uç zaten kırık değil)', async () => {
    const res = await postProps({ step: 'otp_sent' });
    expect(res.status).toBe(202);
  });

  it('REGRESYON: bugün canlıda gönderilen gerçek şekiller 202 KALIR', async () => {
    // `trackPurchase` — yüksek kupürlü vitrin fiyatıyla birlikte.
    const purchase = await postProps({
      product: 'sub.premium',
      kind: 'subscription',
      price: '1499000',
      cur: 'IDR',
    });
    expect(purchase.status).toBe(202);

    // Tek anahtarlı gündelik şekiller.
    expect((await postProps({ method: 'oauth' })).status).toBe(202);
    expect((await postProps({ surface: 'terminal', kind: 'limit' })).status).toBe(202);
    expect((await postProps({ tab: 'gold' })).status).toBe(202);
  });

  /**
   * 🔴 KARDEŞ KALEMİN İŞİNİ KORUYAN NÖBET. İlk uygulamada PII kapısı `props`
   * değerlerini doğrudan `acceptToken`tan (≤32) geçiriyordu ve PK-guvenlik-05'in
   * BİLEREK bıraktığı payı (`MAX_PROP_VALUE_LEN = 120`) sessizce geri alıyordu;
   * `props-limits.test.ts` → "tam tavanda (12 anahtar / 120 karakter) → 202"
   * KIRILDI. Çözüm: uzunluk PK-guvenlik-05'in ekseni, içerik bu kalemin.
   * Bu test iki kapının bir daha üst üste binmemesini bekler.
   */
  it('KARDEŞ EKSEN: 120 karakterlik değer PII kapısına TAKILMAZ', async () => {
    const props: Record<string, string> = {};
    for (let i = 0; i < 12; i++) props[`k${i}`] = 'v'.repeat(120);
    expect((await postProps(props)).status).toBe(202);
  });

  it('props DEĞERİNDE e-posta → 400', async () => {
    const res = await postProps({ email: 'ad@ornek.com' });
    expect(res.status).toBe(400);
  });

  it('props ANAHTARINDA e-posta → 400 (yük anahtara da saklanabilir)', async () => {
    const res = await postProps({ 'ad@ornek.com': '1' });
    expect(res.status).toBe(400);
  });

  it('props değerinde JWT → 400', async () => {
    const res = await postProps({ tok: 'eyJhbGciOiJIUzI1.abcd' });
    expect(res.status).toBe(400);
  });

  /**
   * 🔴 BU TESTİ MUTASYON YAZDIRDI. `props` kapısı İKİ katmandır: jeton
   * ALLOWLIST'i (biçim) + sır DENYLIST'i (içerik). Süitin ilk hâlinde yalnız
   * denylist çapalanmıştı: `acceptPropToken` çağrısı tamamen kaldırılıp yerine
   * düz `looksLikeSecret` konduğunda 46 testin HEPSİ YEŞİL kaldı — yani
   * allowlist katmanı nöbetsizdi ve sessizce silinebilirdi.
   *
   * Aşağıdaki iki şekil TAM da iki katman arasındaki boşluktadır: hiçbiri
   * denylist desenine uymaz (ne e-posta, ne JWT, ne kart), ama ikisi de
   * serbest-metin/alan-adı sızıntısının klasik taşıyıcısıdır ve yalnız
   * allowlist onları durdurur.
   */
  it('ALLOWLIST KATMANI: jeton olmayan biçim → 400 (denylist bunu görmez)', async () => {
    // Boşluk içeren serbest metin — `[String: String]` üreten istemci böyle
    // bir değer üretmez; yalnız elle atılan istekten gelir.
    expect((await postProps({ note: 'hello world' })).status).toBe(400);
    // Noktalı-uzun jeton: alan adı sızıntısının şekli (`@` yok, denylist sessiz).
    expect((await postProps({ host: 'sub.domain.example.internal' })).status).toBe(400);
    // ANAHTAR katmanı ayrıca çapalanır: anahtarın allowlist'i bırakılınca da
    // süit yeşil kalıyordu (mutasyon G), çünkü tek anahtar nöbeti e-postaydı
    // ve onu denylist zaten yakalıyordu. Jeton olmayan anahtar denylist'e
    // görünmez — yalnız allowlist durdurur.
    expect((await postProps({ 'my key': 'ok' })).status).toBe(400);
  });

  it('kusurlu DEĞER hata gövdesine ECHO EDİLMEZ', async () => {
    const res = await postProps({ email: 'ad@ornek.com' });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain('ad@ornek.com');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('PK-guvenlik-06 · /logs/error kapısı (İKİZ EKRAN)', () => {
  it('kablolama: şema gerçekten bu ucun kapısı — kaynaktan, SEMBOLLE', () => {
    // Şemayı doğrudan koşuyoruz; o şemanın canlı yolda ASILI olduğu
    // varsayılmaz, okunur. Satır numarasıyla değil sembolle çapalanır.
    const routeSrc = fs.readFileSync(
      path.join(__dirname, '../../src/features/ui-log/ui-log.route.ts'),
      'utf8',
    );
    expect(routeSrc).toContain('validator(createUiLogRequestSchema)');
  });

  it('VAKUM KORUMASI: iOS gerçek yükü GEÇERLİ kalır (install_id UUID dahil)', () => {
    const res = parseUiLog({
      message: 'auth_fail step=oauth code=client.empty_response',
      appVersion: '1.0.0',
      locale: 'tr-TR',
      userAgent: 'CryptoHighway/250 iOS/26.6.1',
      meta: {
        event: 'auth_fail',
        step: 'oauth',
        code: 'client.empty_response',
        platform: 'ios',
        os: '26.6.1',
        online: '1',
        build: '250',
        sim: '0',
        dbg: '0',
        install_id: '550E8400-E29B-41D4-A716-446655440000',
      },
    });
    expect(res.success).toBe(true);
  });

  it('VAKUM KORUMASI: RN gerçek yükü GEÇERLİ kalır (iç içe nesne + dizi)', () => {
    // `log.service.ts` → meta = { args: [...], platform: { os, version } }.
    // Jeton allowlist'i buraya konsaydı bu test KIRMIZI olurdu.
    const res = parseUiLog({
      message: 'Console error',
      userAgent: 'ios 26.6',
      appVersion: '1.4.2',
      locale: 'tr-TR',
      meta: {
        args: ['render failed', { code: 'E_RENDER', retries: 3 }],
        platform: { os: 'ios', version: 26.6 },
      },
    });
    expect(res.success).toBe(true);
  });

  it('meta İÇİNDE e-posta → REDDEDİLİR', () => {
    expect(parseUiLog({ message: 'x', meta: { userEmail: 'a@b.com' } }).success).toBe(false);
    expect(parseUiLog({ message: 'x', meta: { screen: 'terminal' } }).success).toBe(true);
  });

  it('İÇ İÇE args dizisinde e-posta → REDDEDİLİR (asıl RN sızıntı yolu)', () => {
    // `console.error(user)` bütün nesneyi serileştirir. Yalnız üst düzeye
    // bakan bir kapı tam da bu kanalı ıskalardı.
    const res = parseUiLog({
      message: 'Console error',
      meta: { args: ['login failed', { user: { mail: 'ad@ornek.com' } }] },
    });
    expect(res.success).toBe(false);
  });

  it('meta ANAHTARINDA e-posta → REDDEDİLİR', () => {
    expect(parseUiLog({ message: 'x', meta: { 'ad@ornek.com': '1' } }).success).toBe(false);
  });

  it('serbest metin alanları da kapıdan geçer (message · stack)', () => {
    expect(parseUiLog({ message: 'signup failed for ad@ornek.com' }).success).toBe(false);
    expect(
      parseUiLog({ message: 'x', stack: 'at login (Bearer eyJhbGciOiJIUzI1.abc)' }).success,
    ).toBe(false);
  });

  it('uzunluk tavanları CANLI — dört alanın hiçbirinde sınır yoktu', () => {
    expect(parseUiLog({ message: 'a'.repeat(16385) }).success).toBe(false);
    expect(parseUiLog({ message: 'x', stack: 'a'.repeat(16385) }).success).toBe(false);
    expect(parseUiLog({ message: 'x', url: 'a'.repeat(2049) }).success).toBe(false);
    expect(parseUiLog({ message: 'x', userAgent: 'a'.repeat(257) }).success).toBe(false);
    // Tavanın ALTI geçerli kalmalı — tavan "her şeyi reddet" değil.
    expect(parseUiLog({ message: 'a'.repeat(16384) }).success).toBe(true);
  });

  /**
   * 🔴 İKİNCİ KARDEŞ EKSEN NÖBETİ. `message` tavanı önce 4096'ydı ve PK07'nin
   * gövde-tavanı nöbetini kırdı (`logs-limiter.test.ts` 8kb `message` ile 201
   * bekler). Boyut PK07'nin ekseni, içerik bu kalemin; tavan onun ölçülmüş
   * iddiasının ÜSTÜNE konur. Bu test iki eksenin bir daha çakışmamasını bekler.
   */
  it('KARDEŞ EKSEN: 8kb message içerik kapısına TAKILMAZ (PK07 gövde nöbeti)', () => {
    expect(parseUiLog({ message: `PK07-${'y'.repeat(8 * 1024)}` }).success).toBe(true);
  });

  it('kusurlu ANAHTAR ADI hata yoluna ECHO EDİLMEZ', () => {
    const res = parseUiLog({ message: 'x', meta: { 'ad@ornek.com': '1' } });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(JSON.stringify(res.error.issues)).not.toContain('ad@ornek.com');
    }
  });
});
