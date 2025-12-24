import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { ErrorCode, HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import { createAppInfoCommandSchema, updateAppInfoCommandSchema } from './app.schema';
import { Platform } from '@prisma/client';
import { ensurePermission } from '../../core/services/permission.service';

export interface CreateAppInfoCommand {
  platform: Platform;
  minVersion: string;
  currentVersion: string;
}

export interface UpdateAppInfoCommand {
  platform: Platform;
  minVersion?: string;
  currentVersion?: string;
}

/** AppInfo oluşturma use-case'i. */
export const createAppInfo = async (data: CreateAppInfoCommand) => {
  try {
    ensurePermission('appInfo/CREATE', { allowRoles: ['ADMIN'] });
    logger.debug('appInfo.create.start', { platform: data.platform });
    const parsed = validate(createAppInfoCommandSchema, data);

    // Aynı platform için zaten kayıt var mı kontrol et
    const existing = await prisma.appInfo.findFirst({
      where: { platform: parsed.platform },
    });

    if (existing) {
      throw new HttpError(
        409,
        `AppInfo for platform ${parsed.platform} already exists`,
        undefined,
        ErrorCode.ENTITY_ALREADY_EXISTS,
      );
    }

    const result = await prisma.appInfo.create({
      data: {
        platform: parsed.platform,
        minVersion: parsed.minVersion,
        currentVersion: parsed.currentVersion,
      },
    });
    logger.info('appInfo.create.success', { id: result.id, platform: result.platform });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'AppInfo');
  }
};

/** AppInfo güncelleme use-case'i. */
export const updateAppInfo = async (data: UpdateAppInfoCommand) => {
  try {
    ensurePermission('appInfo/UPDATE', { allowRoles: ['ADMIN'] });
    logger.debug('appInfo.update.start', { platform: data.platform });
    const parsed = validate(updateAppInfoCommandSchema, data);

    // Platforma göre kayıt bul
    const existing = await prisma.appInfo.findFirst({
      where: { platform: parsed.platform },
    });

    if (!existing) {
      throw new HttpError(
        404,
        `AppInfo for platform ${parsed.platform} not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    }

    const result = await prisma.appInfo.update({
      where: { id: existing.id },
      data: {
        ...(parsed.minVersion !== undefined && { minVersion: parsed.minVersion }),
        ...(parsed.currentVersion !== undefined && { currentVersion: parsed.currentVersion }),
      },
    });
    logger.info('appInfo.update.success', { id: result.id, platform: result.platform });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'AppInfo');
  }
};

/** Platforma göre AppInfo getirme use-case'i. */
export const getAppInfoByPlatform = async (platform: Platform) => {
  try {
    logger.debug('appInfo.getByPlatform.start', { platform });
    const result = await prisma.appInfo.findFirst({
      where: { platform },
    });

    if (!result) {
      throw new HttpError(
        404,
        `AppInfo for platform ${platform} not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    }

    logger.info('appInfo.getByPlatform.success', { id: result.id, platform: result.platform });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'AppInfo');
  }
};
