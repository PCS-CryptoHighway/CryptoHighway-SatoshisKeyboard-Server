import { NextFunction, Request, Response } from 'express';
import transporter from '../../core/config/transporter';
import { randomInt } from 'crypto';
import { getHtmlTemplate } from '../../utils/getVerificationHtml';
import redisClient from '../../core/config/redis';
import { getVerificationKey } from '../../utils/redisKey';
import { HttpError } from '../../core/types/error';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';

export async function sendVerificationCodeHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { email } = req.body;

    const code = randomInt(100000, 999999).toString();

    await redisClient.set(getVerificationKey(email), code, {
      expiration: {
        type: 'EX',
        value: 600,
      },
    });

    const info = await transporter.sendMail({
      from: 'CryptoHighway <info@seezsoft.com>',
      to: email,
      html: getHtmlTemplate(code),
    });

    if (info.rejected?.length) {
      logger.warn('Mail rejected by SMTP server', { rejected: info.rejected });
      throw new HttpError(500, 'Failed to deliver email');
    }

    logger.info('Verification code is sended', { email, info });

    res.status(200).json({ message: 'Verification code is sended to ' + email });
  } catch (error) {
    next(error);
  }
}

export async function confirmVerificationHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, code } = req.body;

    const redisCode = await redisClient.get(getVerificationKey(email));

    if (!redisCode || redisCode !== code) {
      throw new HttpError(400, 'Invalid or expired verification code');
    }

    try {
      await prisma.user.update({
        where: { email },
        data: { isVerified: true },
      });
    } catch (err) {
      if (err instanceof PrismaClientKnownRequestError && err.code === 'P2025') {
        throw new HttpError(404, 'User not found to verify ' + email);
      }
      throw err;
    }

    await redisClient.del(getVerificationKey(email));

    res.status(200).json({
      message: 'verification is successfull',
    });
  } catch (error) {
    next(error);
  }
}
