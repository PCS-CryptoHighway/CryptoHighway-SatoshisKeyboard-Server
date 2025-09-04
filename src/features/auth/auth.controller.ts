import { NextFunction, Request, Response } from 'express';
// import transporter from '../../core/config/transporter';
import { randomInt } from 'crypto';
import { getHtmlTemplate } from '../../utils/getVerificationHtml';
import { getVerificationKey } from '../../utils/redisKey';
import { ErrorCode, HttpError } from '../../core/types/error';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { prismaProblems } from '../../utils/problems';
import { delCache, getCache, setCache } from '../../core/services/redis.service';
import nodemailer from 'nodemailer';

/**
 * Kullanıcıya doğrulama kodu gönderir.
 * - 6 haneli kod üretir ve kısa süreliğine Redis'te saklar.
 * - SMTP üzerinden e-posta ile gönderir.
 */
export async function sendVerificationCodeHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = req.body;

    const code = randomInt(100000, 999999).toString();

    await setCache(getVerificationKey(email), code, 60 * 1000);

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: 465,
      secure: true,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    const info = await transporter.sendMail({
      from: 'CryptoHighway <info@cryptohighway.app>',
      to: email,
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

/**
 * Kullanıcının doğrulama kodunu onaylar.
 * - Redis'teki kod ile eşleşmesini kontrol eder.
 * - Kullanıcıyı `isVerified=true` olarak günceller.
 */
export async function confirmVerificationHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, code } = req.body;
    const redisCode = await getCache<string>(getVerificationKey(email));
    if (!redisCode || redisCode !== code) {
      throw new HttpError(
        400,
        'Invalid or expired verification code',
        undefined,
        ErrorCode.INVALID_CREDENTIALS,
      );
    }
    try {
      await prisma.user.update({
        where: { email },
        data: { isVerified: true },
      });
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw prismaProblems(err, 'User');
    }
    await delCache(getVerificationKey(email));
    res.status(200).json({
      message: 'verification is successfull',
    });
  } catch (error) {
    next(error);
  }
}
