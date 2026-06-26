import { NextFunction, Request, Response } from 'express';
import crypto, { randomInt } from 'crypto';
import { getHtmlTemplate } from '../../utils/getVerificationHtml';
import { getResetTokenKey, getVerificationKey } from '../../utils/redisKey';
import { ErrorCode, HttpError } from '../../core/types/error';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { delCache, getCache, setCache } from '../../core/services/redis.service';
import nodemailer from 'nodemailer';
import {
  checkUsernameSchema,
  confirmVerificationSchema,
  resetPasswordSchema,
  verifyRequestSchema,
  checkEmailSchema,
} from './auth.schema';
import { loginSchema } from './auth.schema';
import admin from '../../core/config/firebase';
import { existsByUsername, existsByEmail } from '../user/user.service';
import { signInTestUser } from '../../utils/firebaseRestApi';

/**
 * Kullanıcıya doğrulama kodu gönderir.
 * - 4 haneli kod üretir ve kısa süreliğine Redis'te saklar.
 * - SMTP üzerinden e-posta ile gönderir.
 */
export async function sendVerificationCodeHandler(req: Request, res: Response, next: NextFunction) {
  try {
    logger.info('auth.verification.code.start');

    const { email } = req.body;

    const code = randomInt(1000, 9999).toString();
    logger.debug('auth.verification.code.cached');
    // TTL fix: önceki değer `60 * 1000` = 60000 SANIYE (~16.7 saat) idi —
    // setCache saniye alıyor (setEx). 4 haneli kodun 16.7 saat yaşaması
    // brute-force penceresini devasa açıyordu. Standart 5 dk OTP TTL.
    await setCache(getVerificationKey(email), code, 5 * 60);
    // Yeni kod → eski başarısız-deneme sayacını sıfırla.
    await delCache(`${getVerificationKey(email)}:attempts`);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: 465,
      secure: true,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    const subject = 'CryptoHighway Doğrulama Kodu';
    const text = `Doğrulama kodunuz: ${code}`;
    const info = await transporter.sendMail({
      from: 'CryptoHighway <noreply@cryptohighway.app>',
      to: email,
      subject,
      text,
      html: getHtmlTemplate(code),
    });
    if (info.rejected?.length) {
      logger.warn('Mail rejected by SMTP server', { rejected: info.rejected });
      throw new HttpError(500, 'Failed to deliver email', undefined, ErrorCode.INTERNAL_ERROR);
    }
    logger.info('Verification code is sended', { email, info });
    res.status(200).json({ message: 'Verification code is sended to ' + email });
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
    const attemptsKey = `${getVerificationKey(email)}:attempts`;
    const redisCode = await getCache<string>(getVerificationKey(email));
    logger.debug('auth.confirm.verification.start', {
      email,
      type,
      hasCode: !!redisCode,
    });
    if (!redisCode || redisCode !== code) {
      // Brute-force guard: 4 haneli kod (9000 kombinasyon). Başarısız deneme
      // sayacı tutulur; MAX'a ulaşınca kod geçersiz kılınır → yeni kod istemeye
      // zorlar. Global rate-limit tek başına yetmiyordu.
      const attempts = (await getCache<number>(attemptsKey)) ?? 0;
      const nextAttempts = attempts + 1;
      const MAX_VERIFY_ATTEMPTS = 5;
      if (nextAttempts >= MAX_VERIFY_ATTEMPTS) {
        await delCache(getVerificationKey(email));
        await delCache(attemptsKey);
        throw new HttpError(429, 'Too many attempts. Please request a new code.');
      }
      await setCache(attemptsKey, nextAttempts, 5 * 60);
      throw new HttpError(
        400,
        'Invalid or expired verification code',
        undefined,
        ErrorCode.EXPIRED_TOKEN,
      );
    }
    // Kod doğru → başarısız-deneme sayacını temizle.
    await delCache(attemptsKey);
    if (type === 'pre-verify') {
      await delCache(getVerificationKey(email));
      await setCache(`pre-verified:${email}`, 'true', 1800);
      logger.info('auth.verify.pre-verify.success', { email });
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

    if (tokenData.resetToken !== resetToken) {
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

