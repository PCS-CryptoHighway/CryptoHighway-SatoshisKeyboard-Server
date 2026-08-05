import rateLimit, { type RateLimitRequestHandler } from 'express-rate-limit';
import type { Request } from 'express';
import { ErrorCode } from '../types/error';
import { AuthRequest } from '../types/request';
import { normalizeEmail } from '../../utils/redisKey';

/**
 * HIZ SINIRI — KİMLİK BAZLI ANAHTARLAMA.
 *
 * NEDEN VAR (2026-08-05, canlı kayıt kilidi): tüm uçlar TEK bir sınırı
 * paylaşıyordu (60 sn / 300 istek) ve anahtar IP'ydi. Aynı ev, ofis ya da okul
 * Wi-Fi'ından oynayan birkaç kişi tek bir kovaya yazıyordu; kovayı kim
 * doldurursa doldursun bedelini o ağdan KAYIT OLMAYA ÇALIŞAN kişi ödüyordu.
 * Üstelik cevap DÜZ METİN'di: iOS istemcisi yalnızca 2xx'i çözebildiği için
 * kullanıcı hız sınırını değil, anlamsız bir hata görüyordu.
 *
 * Üç katman:
 *   1. `networkShieldLimiter`  — IP anahtarlı, kaba sel savunması. Tek bir
 *      kullanıcının payı DEĞİŞMEDİ; tavan, bir NAT arkasındaki birkaç cihazın
 *      toplamını taşıyacak şekilde ölçüldü.
 *   2. `authenticatedUserLimiter` — oturum açmış kullanıcının KENDİ kimliğiyle
 *      (Firebase uid) anahtarlanır. Aynı IP'den kaç kişi oynarsa oynasın kimse
 *      bir diğerinin kotasını yiyemez. Kullanıcı başına tavan, eski global
 *      tavanla BİREBİR AYNI (dakikada 300) — kimsenin deneyimi daralmaz.
 *   3. `verificationCodeLimiter` / `registrationLimiter` / `loginLimiter` —
 *      kayıt ve giriş hunisi, E-POSTA anahtarlı. Bu yol artık başkasının
 *      trafiğinden bağımsızdır; buna karşılık tek bir e-postayı dövmek de
 *      mümkün değildir.
 *
 * Cevap her zaman JSON'dur ve hangi katmanın konuştuğunu söyleyen bir kod taşır.
 *
 * NOT (bilinçli sınır): sayaçlar süreç belleğindedir. Bugün API tek PM2
 * process'idir (ecosystem.config.js: instances 1, fork) — yani sayım tamdır.
 * İleride yatay ölçeklenirse sınırlar process sayısıyla çarpılır; o gün ortak
 * bir depo (Redis store) gerekir.
 */

/**
 * Test koşumunda sınırlar fiilen devre dışıdır. Sebep: suite'ler aynı e-posta
 * ve aynı IP ile onlarca istek atar; hız sınırı testin KONUSU olmadığı yerde
 * testi kırarsa sinyal değil gürültü üretir. Sınırların kendi davranışı
 * `tests/core/rate-limit.test.ts` içinde AÇIKÇA küçük tavanlarla sınanır.
 */
const isTestEnv = () => process.env.NODE_ENV === 'test';
const TEST_LIMIT = 10_000;

const MINUTE = 60 * 1000;
const FIFTEEN_MINUTES = 15 * MINUTE;

/** Anahtarı olmayan istek için son çare: IP (o da yoksa sabit bir kova). */
function ipKey(req: Request): string {
  return `ip:${req.ip ?? 'unknown'}`;
}

/**
 * Oturum açmış kullanıcının kimliği. `authenticator`'dan SONRA çalıştığı için
 * `req.user` doludur; olmadığı istisnai durumda IP'ye düşer (sınır kaybolmaz).
 */
export function authenticatedKeyGenerator(req: Request): string {
  const uid = (req as AuthRequest).user?.uid;
  return uid ? `user:${uid}` : ipKey(req);
}

/**
 * Kayıt hunisi anahtarı: gövdedeki e-posta. Yazım farkı (büyük/küçük harf,
 * baştaki boşluk) İKİ AYRI kova açmasın diye kimlik tek noktadan normalleşir —
 * aynı e-posta her zaman aynı kovadır. E-posta yoksa IP'ye düşer.
 */
export function registrationKeyGenerator(req: Request): string {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  if (typeof email === 'string' && email.trim().length > 0) {
    return `email:${normalizeEmail(email)}`;
  }
  return ipKey(req);
}

/**
 * Ortak fabrika. 429 gövdesi `errorMiddleware`'in ürettiği şeklin AYNISIDIR
 * ({ status, message, code }) — istemcinin hata çözümleyicisi tek bir şekil
 * tanır, hız sınırı için ikinci bir yola ihtiyaç duymaz.
 */
export function createRateLimiter(params: {
  windowMs: number;
  limit: number;
  keyGenerator: (req: Request) => string;
  code: ErrorCode;
  message: string;
}): RateLimitRequestHandler {
  return rateLimit({
    windowMs: params.windowMs,
    limit: params.limit,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: params.keyGenerator,
    handler: (_req, res) => {
      res.status(429).json({
        status: 'error',
        message: params.message,
        code: params.code,
      });
    },
  });
}

/**
 * 1. KATMAN — ağ (IP) kalkanı.
 *
 * Tavan ölçüsü: tek kullanıcı payı dakikada 300 istektir (2. katman). Bir ev/
 * ofis NAT'ı arkasında dört cihaz aynı anda oynayabilir; kalkan bu toplamı
 * taşımalı, aksi hâlde düzeltmek istediğimiz kilidin ta kendisini üretir.
 * 4 × 300 = 1200. Bu bir kullanım hedefi değil, olağandışı sel için tavandır.
 */
export const networkShieldLimiter = createRateLimiter({
  windowMs: MINUTE,
  limit: isTestEnv() ? TEST_LIMIT : 1200,
  keyGenerator: ipKey,
  code: ErrorCode.RATE_LIMITED_NETWORK,
  message: 'Too many requests from this network. Please try again in a minute.',
});

/**
 * 2. KATMAN — oturum açmış kullanıcı. Tavan eski global tavanla aynı (300/dk);
 * değişen tek şey kovanın KİME ait olduğudur.
 */
export const authenticatedUserLimiter = createRateLimiter({
  windowMs: MINUTE,
  limit: isTestEnv() ? TEST_LIMIT : 300,
  keyGenerator: authenticatedKeyGenerator,
  code: ErrorCode.RATE_LIMITED_USER,
  message: 'Too many requests. Please slow down and try again in a minute.',
});

/**
 * 3. KATMAN — doğrulama kodu gönderimi. Bu uç gerçek e-posta yollar: hem para
 * hem itibar (spam şikâyeti) harcar. 15 dakikada 10, kodu alamayıp birkaç kez
 * tekrar isteyen gerçek kullanıcıyı rahatça geçirir, dövmeyi geçirmez.
 */
export const verificationCodeLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES,
  limit: isTestEnv() ? TEST_LIMIT : 10,
  keyGenerator: registrationKeyGenerator,
  code: ErrorCode.RATE_LIMITED_SIGNUP,
  message: 'Too many verification codes requested for this email. Please wait a few minutes.',
});

/**
 * 3. KATMAN — kayıt hunisinin geri kalanı (kod onayı, e-posta/kullanıcı adı
 * varlığı, şifre sıfırlama). 15 dakikada 60 istek tek bir e-posta kimliği için
 * fazlasıyla geniştir; amaç gerçek kullanıcıyı hiç görmediği bir duvara
 * toslatmadan tek hesabı hedefleyen ısrarı kesmektir.
 */
export const registrationLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES,
  limit: isTestEnv() ? TEST_LIMIT : 60,
  keyGenerator: registrationKeyGenerator,
  code: ErrorCode.RATE_LIMITED_SIGNUP,
  message: 'Too many attempts for this email. Please wait a few minutes and try again.',
});

/**
 * 3. KATMAN — giriş. AYRI bir kovadır ve bu KASITLIDIR: şifresini unutup
 * arka arkaya yanlış deneyen kullanıcı, kurtarma yolunu (kod isteme / şifre
 * sıfırlama) kendi başarısız denemeleriyle kapatmamalıdır. Aynı kovayı
 * paylaşsalardı çıkışı olmayan bir kilit üretirdik.
 */
export const loginLimiter = createRateLimiter({
  windowMs: FIFTEEN_MINUTES,
  limit: isTestEnv() ? TEST_LIMIT : 30,
  keyGenerator: registrationKeyGenerator,
  code: ErrorCode.RATE_LIMITED_SIGNUP,
  message: 'Too many sign-in attempts for this email. Please wait a few minutes and try again.',
});
