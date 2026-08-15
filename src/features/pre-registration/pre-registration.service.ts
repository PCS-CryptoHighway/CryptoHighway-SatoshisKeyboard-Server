// src/features/pre-registration/pre-registration.service.ts
import prisma from '../../core/config/db';
import crypto from 'crypto';
import { HttpError } from '../../core/types/error';
import { PreRegistrationRequestStatus } from '@prisma/client';
import { prismaProblems } from '../../utils/problems';
import logger from '../../core/config/logger';
import {
  sendPreRegistrationEmail,
  sendPreRegistrationSuccessEmail,
} from './pre-registration.mailer';
import { ListItemRequest } from '../../core/types/schema';
import { ensurePermission } from '../../core/services/permission.service';
import { buildWhere } from '../../utils/filter-parser';
import { buildOrderBy } from '../../utils/deployment-by';
import { listWithCursorKeyset } from '../../utils/cursor-helper';
import { PRE_REGISTRATION_SORT_CFG } from './pre-registration.config';
import { PRE_REGISTRATION_CURSOR_DEFAULTS } from './pre-registration.config';

const TOKEN_TTL_MS = 1000 * 60 * 30; // 30 dk

export const preRegistrationRequest = async (email: string, lang: 'en' | 'tr' = 'en') => {
  try {
    logger.info('preRegistrationRequest.start', { email });
    const normEmail = email.trim().toLowerCase();
    const token = crypto.randomBytes(32).toString('hex'); // 64-char hex
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
    await prisma.preRegistrationRequest.upsert({
      where: { email: normEmail },
      create: {
        email: normEmail,
        tokenHash,
        expiresAt,
        status: PreRegistrationRequestStatus.PENDING,
      },
      update: { tokenHash, expiresAt, status: PreRegistrationRequestStatus.PENDING },
    });
    logger.info('preRegistrationRequest.upserted', { email: normEmail });
    const info = await sendPreRegistrationEmail(normEmail, token, lang);
    logger.info('preRegistrationRequest.success', { email: normEmail, messageId: info.messageId });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'PreRegistrationRequest');
  }
};

export const preRegistrationVerify = async (email: string, token: string, lang: 'en' | 'tr' = 'en') => {
  try {
    const normEmail = email.trim().toLowerCase();
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    const req = await prisma.preRegistrationRequest.findUnique({ where: { tokenHash } });

    if (!req || req.email.toLowerCase() !== normEmail) {
      throw new HttpError(400, 'Invalid or expired token');
    }

    // expire olduysa flagle ve hata ver
    if (req.expiresAt < new Date() || req.status === PreRegistrationRequestStatus.EXPIRED) {
      if (req.status !== PreRegistrationRequestStatus.EXPIRED) {
        await prisma.preRegistrationRequest.update({
          where: { id: req.id },
          data: { status: PreRegistrationRequestStatus.EXPIRED },
        });
      }
      throw new HttpError(400, 'Pre registration token expired');
    }

    // ✅ Idempotent: COMPLETED ise başarılı say
    if (req.status === PreRegistrationRequestStatus.COMPLETED) {
      logger.info('preRegistrationVerify.idempotent', { email: req.email });
      return;
    }

    await prisma.$transaction(async tx => {
      await tx.preRegistrationRequest.update({
        where: { id: req.id },
        data: { status: PreRegistrationRequestStatus.COMPLETED },
      });
      await tx.preRegistration.upsert({
        where: { email: req.email },
        create: { email: req.email },
        update: {},
      });
    });
    await sendPreRegistrationSuccessEmail(req.email, lang);
    logger.info('preRegistrationVerify.success', { email: req.email });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'PreRegistrationRequest');
  }
};

export const getPreRegistrations = async (req: ListItemRequest) => {
  try {
    ensurePermission('preRegistration/QUERY', { allowRoles: ['ADMIN'] });
    const { search, query, cursor, limit, sort } = req.query;
    logger.debug('preRegistration.list.start', { search, query, cursor, limit, sort });
    const where = buildWhere({
      search,
      query,
      searchFields: [],
    });
    const orderByRaw = buildOrderBy(
      sort,
      PRE_REGISTRATION_SORT_CFG,
      PRE_REGISTRATION_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset({
      prismaFindMany: prisma.preRegistration.findMany,
      sortCfg: PRE_REGISTRATION_SORT_CFG,
      cursorDefaults: PRE_REGISTRATION_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
    });
    logger.info('preRegistration.list.success.cursor', { result });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'PreRegistrationRequest');
  }
};

export const isPreRegisteredEmail = async (email: string): Promise<boolean> => {
  try {
    const normEmail = email.trim().toLowerCase();
    const found = await prisma.preRegistration.findUnique({
      where: { email: normEmail },
      select: { id: true },
    });
    return Boolean(found);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'PreRegistration.isPreRegisteredEmail');
  }
};

export const getPreRegistrationCount = async (): Promise<number> => {
  try {
    logger.debug('preRegistration.count.start');
    const count = await prisma.preRegistration.count();
    logger.info('preRegistration.count.success', { count });
    return count;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'PreRegistration.count');
  }
};
