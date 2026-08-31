import { NextFunction, Request, Response } from 'express';
import crypto, { randomInt } from 'crypto';
import { getHtmlTemplate } from '../../utils/getVerificationHtml';
import { getPreVerifiedKey, getResetTokenKey, getVerificationKey } from '../../utils/redisKey';
import { ErrorCode, HttpError } from '../../core/types/error';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { delCache, getCache, setCache } from '../../core/services/redis.service';
import transporter from '../../core/config/transporter';
import {
  checkUsernameSchema,
  confirmVerificationSchema,
  resetPasswordSchema,
  checkEmailSchema,
} from './auth.schema';
import { loginSchema } from './auth.schema';
import admin from '../../core/config/firebase';
import { existsByUsername, existsByEmail } from '../user/user.service';
import { signInTestUser } from '../../utils/firebaseRestApi';

/**
 * E-posta gönderiminin YANIT SON TARİHİ (ms).
 *
 * NEDEN VAR: Kod, SMTP'ye hiç dokunmadan ÖNCE Redis'e yazılır. Yani istemcinin
 * kod ekranına geçebilmesi için mektubun tamamlanmasını beklemek şart değildir.
 * Eski davranışta gönderim koşulsuz `await` ediliyordu; SMTP yavaşladığında
 * yanıt iOS'un 15 sn'lik sınırını aşıyor ve kullanıcı ELİNDE GEÇERLİ KOD
 * VARKEN "Sign-Up Failed" görüyordu — kayıt tam da burada ölüyordu.
 *
 * NEDEN SIFIR DEĞİL (neden hemen dönmüyoruz): Kesin başarısızlıklar (bağlantı
 * reddi, kimlik hatası, alıcının SMTP tarafından reddedilmesi) bu pencerenin
 * içinde ortaya çıkar. Onları 500 ile bildirmek, kullanıcıyı asla gelmeyecek
 * bir kodu bekleyen ekranda bırakmaktan iyidir. İyimser sayılan tek durum
 * YAVAŞLIKTIR; orada da kod ekranındaki "Resend" düğmesi kullanıcıyı
 * kilitlenmekten korur.
 *
 * NEDEN 5000: İstemci sınırının (15 sn) çok altında, ama sağlıklı bir SMTP
 * turunun (havuz ısındıktan sonra tipik olarak < 1 sn) kat kat üstünde.
 */
const MAIL_SEND_DEADLINE_MS = 5000;

/**
 * Gönderim sonucunun VERİYE çevrilmiş hâli.
 *
 * NEDEN sözü reject ettirmiyoruz: Son tarih dolup yanıt gönderildikten SONRA
 * gelen bir SMTP hatasının sahibi kalmazsa Node (v15+) süreci "unhandled
 * rejection" ile düşürür. Hatayı değere çevirmek bu riski kökten kaldırır.
 */
type MailOutcome =
  | { kind: 'sent'; rejected: string[] }
  | { kind: 'failed'; error: unknown }
  | { kind: 'slow' };

/**
 * Gönderim sonucunu son tarihe kadar bekler; süre dolarsa `slow` döner.
 *
 * NEDEN clearTimeout: Yarışı kaybeden dalın zamanlayıcısı temizlenmezse olay
 * döngüsünde saniyelerce yaşayan bir timer kalır (testlerde açık handle,
 * üretimde gereksiz timer trafiği).
 */
async function awaitMailWithin(outcome: Promise<MailOutcome>, ms: number): Promise<MailOutcome> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race<MailOutcome>([
      outcome,
      new Promise<MailOutcome>(resolve => {
        timer = setTimeout(() => resolve({ kind: 'slow' }), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * "E-posta kayıt öncesi doğrulandı" işaretinin ömrü (saniye).
 *
 * NEDEN 30 DAKİKA DEĞİL (2026-08-05, kayıt hunisi denetimi): bu işaret kod
 * onayında yazılır, `POST /users` çağrısında tüketilir. İkisinin ARASINDA
 * kullanıcı isim, kullanıcı adı, şifre ve avatar ekranlarından geçer. Bu
 * aralık dakikalarla ölçülmez: telefon çalar, uygulama arka plana atılır,
 * kullanıcı e-postasını okumak için başka uygulamaya geçer, şifre üretmek
 * için parola yöneticisine gider, ertesi sabah kaldığı yerden devam eder.
 * 30 dk dolduğunda işaret sessizce kaybolur; `emailVerified` HİÇ yazılmaz;
 * kullanıcı o oturumda oyuna girer ama SONRAKİ açılışta doğrulama kapısına
 * çarpar ve orada KİLİTLENİR — para ödeyemeyen kullanıcı böyle doğar.
 *
 * NEDEN SONSUZ DEĞİL: işaret bir kimlik bilgisi değil, "bu posta kutusu
 * yakın geçmişte bir kodun sahibi olduğunu kanıtladı" kaydıdır. 24 saat,
 * kanıtı AYNI GÜNE bağlar (aylar önce yarım kalmış bir akış bugün gelip
 * e-posta doğrulatamaz) ve gerçekçi her huni kesintisini kapsar. İşaret
 * ayrıca TEK KULLANIMLIKTIR: kayıt doğduğu anda tüketilir.
 */
export const PRE_VERIFIED_TTL_SECONDS = 24 * 60 * 60;

/**
 * Bir kaynağın (e-posta + istek sahibi) art arda kaç yanlış kod denemesine
 * hakkı olduğu. 4 haneli kod = 9000 kombinasyon; sayaç olmadan kaba kuvvet
 * ucuzdur.
 */
const MAX_VERIFY_ATTEMPTS = 5;

/**
 * Sayacın (ve dolayısıyla kilidin) ömrü. Kodun kendi ömrüyle aynı tutulur:
 * kod öldükten sonra o koda ait deneme geçmişini taşımanın anlamı yok.
 */
const VERIFY_ATTEMPT_WINDOW_SECONDS = 5 * 60;

/**
 * Yanlış deneme sayacının anahtarı: e-posta + İSTEĞİN GELDİĞİ KAYNAK.
 *
 * NEDEN KAYNAK BİLEŞENİ ŞART (2026-08-05 denetimi): sayaç yalnızca e-postaya
 * göre tutuluyordu ve tavana vurunca KURBANIN KODUNU siliyordu. Yani bir
 * kişinin e-postasını bilen herhangi biri, 5 yanlış kod göndererek o kişinin
 * elindeki geçerli kodu geçersiz kılabiliyordu; hedef alınan kullanıcı her
 * denemesinde "Invalid or expired" görüyor ve kayıt olamıyordu. Sayaç kaynağa
 * bağlanınca yanlış denemelerin bedelini yalnızca DENEYEN öder.
 *
 * NEDEN IP HAM DEĞİL, ÖZETLENMİŞ: Redis'te kişisel veri biriktirmemek için.
 * Özet yalnızca "aynı kaynak mı" sorusunu cevaplamaya yeter; kimliği taşımaz.
 */
function getVerifyAttemptsKey(email: string, req: Request): string {
  const source = req.ip ?? req.socket?.remoteAddress ?? 'unknown';
  const sourceHash = crypto.createHash('sha256').update(source).digest('hex').slice(0, 16);
  return `${getVerificationKey(email)}:attempts:${sourceHash}`;
}

/**
 * Bir e-postanın kimlik durumu — kayıt kapısının tek gerçeği (T0-8).
 *
 * ÜÇ DURUM VARDIR, İKİ DEĞİL. İki ayrı kontrol ucu (`/check-email` Firebase'e,
 * `/check-user-existence` DB'ye bakar) yıllarca yan yana durdu ve İKİSİNİ DE
 * hiçbir istemci çağırmadı; üstelik yarım-doğmuş hesapta (Firebase var, DB yok)
 * birbirine ZIT cevap verirler. Bu fonksiyon iki kaynağı TEK cevapta birleştirir:
 *
 *   'registered' — DB satırı var. Hesap gerçektir; doğru kapı Login'dir.
 *                  (Firebase'e bakılmaz bile: DB satırı Firebase UID'siyle
 *                  doğar; DB varsa hesap vardır.)
 *   'orphan'     — DB yok ama Firebase var. Yarım doğum: önceki bir kayıt
 *                  denemesi Firebase hesabını yaratmış, POST /users'a
 *                  ulaşamamış. Bu e-posta ne kayıt olabilir (Firebase
 *                  email-already-in-use) ne giriş yapabilir (backend 404) —
 *                  onarılmazsa KALICI kilitli.
 *   'available'  — ikisi de yok; kayıt yolu açık.
 */
export type EmailIdentityState = 'registered' | 'orphan' | 'available';

export async function getEmailIdentityState(email: string): Promise<EmailIdentityState> {
  if (await existsByEmail(email)) return 'registered';
  try {
    await admin.auth().getUserByEmail(email);
    return 'orphan';
  } catch (error: unknown) {
    if ((error as { code?: string })?.code === 'auth/user-not-found') return 'available';
    // Firebase'e ulaşılamadıysa karar VERİLMEZ; hata yukarı akar ve istek
    // 500 döner. "Emin değilken available say" kapıyı deler, "registered
    // say" gerçek yeni kullanıcıyı kapıda çevirir — ikisi de yalandır.
    throw error;
  }
}

/**
 * Kullanıcıya doğrulama kodu gönderir.
 * - 4 haneli kod üretir ve kısa süreliğine Redis'te saklar.
 * - SMTP üzerinden e-posta ile gönderir.
 * - `intent: 'signup'` ile gelen istekte e-posta ZATEN kayıtlıysa kod
 *   GÖNDERİLMEZ; 200 + `status: 'registered'` döner (T0-8 kapısı).
 */
export async function sendVerificationCodeHandler(req: Request, res: Response, next: NextFunction) {
  try {
    logger.info('auth.verification.code.start');

    const { email, intent } = req.body;

    // ── T0-8 KAYIT KAPISI ─────────────────────────────────────────────────
    // Canlı vaka (2026-08-08): kayıtlı bir e-posta kayıt hunisine girdi,
    // kod ALDI, kodu doğruladı, 5 ekran doldurdu ve EN SON adımda Firebase
    // "email-already-in-use" ile çıkmaza düştü. Sistem doğruyu söylüyordu
    // ama yanlış yerde ve çıkışsız. Kural: çakışma İLK adımda söylenir.
    //
    // Neden 200 ve neden hata değil: bu bir hata değil, CEVAPTIR — "bu
    // e-postanın hesabı var, kapın Login". İstemci bu cevapla köprü çizer
    // (Giriş yap + Şifremi unuttum). Signup bağlamında varlık bilgisi
    // vermek endüstri standardıdır ve uç zaten verificationCodeLimiter
    // ile e-posta-anahtarlı sınırlıdır.
    //
    // 'orphan' burada BİLEREK koddan geçirilir: posta kutusu sahipliği
    // kanıtlanmadan yetim hesap hakkında hiçbir şey söylenmez ve hiçbir
    // şey silinmez; onarım, kanıtın doğduğu yerde — kod onayında — yapılır.
    if (intent === 'signup') {
      const state = await getEmailIdentityState(email);
      if (state === 'registered') {
        logger.info('auth.signup.blocked_registered', { email });
        res.status(200).json({
          message: 'This email already has an account',
          status: 'registered',
        });
        return;
      }
    }

    const code = randomInt(1000, 9999).toString();
    logger.debug('auth.verification.code.cached');
    // TTL fix: önceki değer `60 * 1000` = 60000 SANIYE (~16.7 saat) idi —
    // setCache saniye alıyor (setEx). 4 haneli kodun 16.7 saat yaşaması
    // brute-force penceresini devasa açıyordu. Standart 5 dk OTP TTL.
    await setCache(getVerificationKey(email), code, 5 * 60);
    // Yeni kod → BU KAYNAĞIN eski başarısız-deneme sayacını sıfırla.
    // Kilidin çıkış kapısı burasıdır: 5 kez yanlış yazıp kilitlenen kullanıcı
    // "Tekrar gönder"e bastığında kendi sayacını temizler ve akışa döner.
    // Başka bir kaynağın sayacına dokunmaz; kilit kişiye değil, KAYNAĞA aittir.
    await delCache(getVerifyAttemptsKey(email, req));
    const subject = 'CryptoHighway Doğrulama Kodu';
    const text = `Doğrulama kodunuz: ${code}`;
    // Havuzlu, kısa timeout'lu PAYLAŞILAN transporter (core/config/transporter).
    // İstek başına transport kurmak her seferinde TLS + kimlik doğrulama
    // maliyeti ödetiyordu.
    const mailOutcome: Promise<MailOutcome> = transporter
      .sendMail({
        from: 'CryptoHighway <noreply@cryptohighway.app>',
        to: email,
        subject,
        text,
        html: getHtmlTemplate(code),
      })
      .then<MailOutcome>(info => ({ kind: 'sent', rejected: info.rejected ?? [] }))
      .catch<MailOutcome>(error => ({ kind: 'failed', error }));

    const outcome = await awaitMailWithin(mailOutcome, MAIL_SEND_DEADLINE_MS);

    if (outcome.kind === 'failed') {
      // Kesin başarısızlık: mektup GİTMEDİ. Kullanıcıyı boş bir kod ekranında
      // bırakmak yerine hatayı bildiriyoruz.
      logger.error('auth.verification.mail.failed', {
        email,
        error: String((outcome.error as Error)?.message ?? outcome.error),
      });
      throw new HttpError(500, 'Failed to deliver email', undefined, ErrorCode.INTERNAL_ERROR);
    }

    if (outcome.kind === 'sent') {
      if (outcome.rejected.length) {
        logger.warn('Mail rejected by SMTP server', { rejected: outcome.rejected });
        throw new HttpError(500, 'Failed to deliver email', undefined, ErrorCode.INTERNAL_ERROR);
      }
      logger.info('Verification code is sended', { email });
    } else {
      // YAVAŞ dal: kod Redis'te duruyor ve gönderim sürüyor. Kullanıcıyı kod
      // ekranına alıyoruz; gerçek sonucu arkadan öğrenip loglarız. Mektup
      // hiç gitmezse kullanıcı "Resend" ile aynı akışı tekrar başlatabilir.
      logger.warn('auth.verification.mail.slow', { email, deadlineMs: MAIL_SEND_DEADLINE_MS });
      void mailOutcome.then(final => {
        if (final.kind === 'failed') {
          logger.error('auth.verification.mail.late.failed', {
            email,
            error: String((final.error as Error)?.message ?? final.error),
          });
        } else if (final.kind === 'sent' && final.rejected.length) {
          logger.warn('auth.verification.mail.late.rejected', { email, rejected: final.rejected });
        } else {
          logger.info('auth.verification.mail.late.sent', { email });
        }
      });
    }

    res.status(200).json({ message: 'Verification code is sended to ' + email, status: 'sent' });
  } catch (error) {
    next(error);
  }
}

const RESET_TOKEN_TTL_SECONDS = 15 * 60;

/**
 * Kullanıcının doğrulama kodunu onaylar.
 * - Redis'teki kod ile eşleşmesini kontrol eder.
 * - Kullanıcıyı `isVerified=true` olarak günceller.
 */
export async function confirmVerificationHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, code, type } = confirmVerificationSchema.parse(req).body;
    const attemptsKey = getVerifyAttemptsKey(email, req);

    // Brute-force guard: 4 haneli kod (9000 kombinasyon). Kilit KAYNAK
    // bazındadır ve kod karşılaştırmasından ÖNCE bakılır — kilitli bir kaynak,
    // doğru kodu bulsa bile pencere dolmadan geçemesin diye.
    //
    // NEDEN KURBANIN KODUNA DOKUNULMUYOR: eski hâlde tavana vurulduğunda
    // `verification:<e-posta>` siliniyordu. Sayaç e-posta bazlı olduğu için
    // bunu tetiklemek yabancı birinin elindeydi: 5 yanlış istek, kurbanın
    // posta kutusundaki geçerli kodu öldürüyordu. Artık ceza yalnızca denemeyi
    // yapan kaynağı bağlar; kurbanın kodu yerinde kalır.
    const attempts = (await getCache<number>(attemptsKey)) ?? 0;
    if (attempts >= MAX_VERIFY_ATTEMPTS) {
      logger.warn('auth.confirm.verification.locked', { email, type });
      throw new HttpError(429, 'Too many attempts. Please request a new code.');
    }

    const redisCode = await getCache<string>(getVerificationKey(email));
    logger.debug('auth.confirm.verification.start', {
      email,
      type,
      hasCode: !!redisCode,
    });
    if (!redisCode || redisCode !== code) {
      const nextAttempts = attempts + 1;
      // Sayaç ÖNCE yazılır: yanıt yolda kaybolsa bile deneme sayılmış olur.
      await setCache(attemptsKey, nextAttempts, VERIFY_ATTEMPT_WINDOW_SECONDS);
      if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
        throw new HttpError(429, 'Too many attempts. Please request a new code.');
      }
      throw new HttpError(
        400,
        'Invalid or expired verification code',
        undefined,
        ErrorCode.EXPIRED_TOKEN,
      );
    }
    // Kod doğru → BU KAYNAĞIN başarısız-deneme sayacını temizle.
    await delCache(attemptsKey);
    if (type === 'pre-verify') {
      // SIRA HAYATİDİR: önce işaret yazılır, SONRA kod silinir.
      //
      // Tersi (eski hâl) şu tuzağı kuruyordu: kod siliniyor, ardından işaret
      // yazılamıyor (Redis anlık hata verdi, süreç yeniden başladı, ne olursa).
      // Kullanıcının elinde DOĞRU kod var ama Redis'te karşılığı yok; tekrar
      // denediğinde 400 "Invalid or expired" alıyor, üstüne başarısız deneme
      // sayacı işliyor ve 5'te bir de 429 yiyor. Yani kaydı ölen kullanıcı,
      // hatasız davrandığı hâlde suçlu muamelesi görüyordu.
      //
      // Bu sırada işaret yazılamazsa kod YERİNDE kalır → kullanıcı elindeki
      // kodla tekrar dener ve geçer. Kaybedilen tek şey bir istektir.
      await setCache(getPreVerifiedKey(email), 'true', PRE_VERIFIED_TTL_SECONDS);
      // Kodun silinmesi artık kritik değil; işaret yazıldıysa kayıt yolu
      // açıktır. Silme hatası yüzünden 500 dönüp kullanıcıyı düşürmeyiz —
      // kod zaten kendi TTL'iyle (5 dk) ölür.
      try {
        await delCache(getVerificationKey(email));
      } catch (error) {
        logger.warn('auth.verify.pre-verify.code_cleanup_failed', {
          email,
          error: String((error as Error)?.message ?? error),
        });
      }
      logger.info('auth.verify.pre-verify.success', { email });

      // ── T0-8d YETİM HESAP ONARIMI ────────────────────────────────────────
      // Bu noktada posta kutusu sahipliği KANITLANDI (kod doğru girildi).
      // E-posta 'orphan' ise (Firebase hesabı var, DB satırı yok — yarım
      // doğum), o Firebase hesabı SAHİBİNİN önünde duran bir enkazdır:
      // kayıt "email-already-in-use" ile, giriş backend-404 ile ölür.
      // Kanıt eldeyken enkaz kaldırılır; StartView'daki Firebase signUp
      // temiz zeminde açılır.
      //
      // İKİ KORKULUK:
      //   1. DB satırı VARSA asla silinmez — o gerçek bir hesaptır; Firebase
      //      hesabını silmek gerçek kullanıcının girişini yok ederdi.
      //      (getEmailIdentityState 'registered' döner, dal hiç girilmez.)
      //   2. Onarım hatası confirm'i DÜŞÜRMEZ: işaret yazıldı, kullanıcı
      //      akışa devam eder; en kötü ihtimalle eski çıkmaza StartView
      //      köprüsü (Giriş yap) yakalar. Onarım bir iyileştirmedir,
      //      kapı değil.
      try {
        const state = await getEmailIdentityState(email);
        if (state === 'orphan') {
          const fbUser = await admin.auth().getUserByEmail(email);
          await admin.auth().deleteUser(fbUser.uid);
          logger.info('auth.signup.orphan_recovered', { email, uid: fbUser.uid });
        }
      } catch (error) {
        logger.warn('auth.signup.orphan_recovery_failed', {
          email,
          error: String((error as Error)?.message ?? error),
        });
      }

      res.status(200).json({ message: 'Email pre-verified' });
      return;
    }

    if (type === 'signup') {
      try {
        const user = await admin.auth().getUserByEmail(email);
        const uid = user.uid;
        await admin.auth().updateUser(uid, { emailVerified: true });
        await delCache(getVerificationKey(email));
        logger.info('auth.verify.signup.success', { email });
        res.status(200).json({
          message: 'verification is successfull',
        });
        // FIX (audit HIGH): return YOKTU → kod akışı reset-password bloğuna düşüp İKİNCİ
        // res.json çağırıyordu (ERR_HTTP_HEADERS_SENT / crash).
        return;
      } catch (err) {
        throw err;
      }
    }

    // reset-password flow: allow firebase-only users too
    let uid: string | null = null;
    const user = await prisma.user.findUnique({ where: { email } });
    if (user) {
      uid = user.id;
    } else {
      try {
        const fbUser = await admin.auth().getUserByEmail(email);
        uid = fbUser.uid;
      } catch {
        await delCache(getVerificationKey(email));
        logger.warn('auth.verify.reset.user_not_found', { email });
        throw new HttpError(400, 'Invalid or expired verification code');
      }
    }
    const resetToken = crypto.randomBytes(32).toString('base64url');
    await setCache(
      getResetTokenKey(email),
      JSON.stringify({
        userId: uid,
        email,
        createdAt: Date.now(),
        used: false,
        resetToken: resetToken,
      }),
      RESET_TOKEN_TTL_SECONDS,
    );
    await delCache(getVerificationKey(email));
    logger.info('auth.verify.reset.success', {
      email: email,
      userId: uid,
      ttl: RESET_TOKEN_TTL_SECONDS,
    });
    res.status(200).json({
      resetToken,
      expiresIn: RESET_TOKEN_TTL_SECONDS,
      message: 'verification is successful',
    });
  } catch (error) {
    next(error);
  }
}

export async function resetPasswordHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password, resetToken } = resetPasswordSchema.parse(req).body;
    const cacheVal = await getCache<string>(getResetTokenKey(email));
    logger.info('auth.reset-password.start', { email });
    if (!cacheVal) {
      throw new HttpError(404, 'Reset token not found or expired');
    }
    const tokenData = JSON.parse(cacheVal) as {
      userId: string;
      email: string;
      createdAt: number;
      used: boolean;
      resetToken: string;
    };

    if (tokenData.used) {
      throw new HttpError(410, 'Reset token already used');
    }

    // ═══ 🔒 D-6 · SIR KARŞILAŞTIRMASI SABİT ZAMANLI (2026-08-31) ═══════
    //
    // `!==` ilk farklı bayta gelince DURUR — yani harcadığı süre, tahminin
    // doğru ÖN EKİNİN uzunluğuyla değişir. Bir sırrın karşılaştırılması
    // bunu yapamaz: ölçülebilir her fark, sırrın kendisini bayt bayt
    // sızdırır.
    //
    // ⚠ MARUZİYET DAR AMA SIFIR DEĞİL (ölçüldü): rota `registrationLimiter`
    // arkasında, anahtar e-posta başına ve token 32 bayt rastgele. Yani
    // pratikte zor. Ama "zor" bir gerekçe değildir — sabit-zamanlı
    // karşılaştırma ÜÇ SATIR ve maliyeti yok.
    //
    // ⚠ `timingSafeEqual` UZUNLUK FARKINDA PATLAR, o yüzden uzunluk ÖNCE
    // ayrı kontrol edilir. Uzunluk zaten gizli bir bilgi değil (token
    // biçimi sabit); sızan tek şey "yanlış biçim" olur.
    const beklenen = Buffer.from(tokenData.resetToken, 'utf8');
    const gelen = Buffer.from(resetToken, 'utf8');
    const esit =
      beklenen.length === gelen.length && crypto.timingSafeEqual(beklenen, gelen);
    if (!esit) {
      throw new HttpError(400, 'Invalid reset token');
    }

    const uid = tokenData.userId;
    try {
      await admin.auth().updateUser(uid, { password });
      await admin.auth().revokeRefreshTokens(uid);
    } catch (e) {
      await delCache(getResetTokenKey(email));
      throw e;
    }
    await delCache(getResetTokenKey(email));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function checkEmailHandler(req: Request, res: Response, next: NextFunction) {
  try {
    logger.info('auth.verification.code.start');
    const { email } = checkEmailSchema.parse(req).body;

    const user = await admin.auth().getUserByEmail(email);
    res.status(200).json({ data: { exists: true } });
  } catch (error: any) {
    if (error?.code === 'auth/user-not-found') {
      // FIX (audit HIGH): return YOKTU → 200 response sonrası koşulsuz next(error) ile
      // çift response/crash. user-not-found bu endpoint için NORMAL sonuç (exists:false).
      res.status(200).json({ data: { exists: false } });
      return;
    }
    next(error);
  }
}

export async function checkUsernameHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { username } = req.body;
    const exists = await existsByUsername(username);
    res.status(200).json({ data: { exists } });
  } catch (error) {
    next(error);
  }
}

export async function checkUserExistenceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = req.body;
    const exists = await existsByEmail(email);
    res.status(200).json({ data: { exists } });
  } catch (error) {
    next(error);
  }
}

export async function loginHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = loginSchema.parse(req).body;
    const { idToken, localId } = await signInTestUser(email, password);

    res.status(200).json({
      data: {
        token: idToken,
        userId: localId,
      },
    });
  } catch (error) {
    next(error);
  }
}

