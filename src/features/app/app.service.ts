import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { ErrorCode, HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import { validate } from '../../utils/validate';
import { createAppInfoCommandSchema, updateAppInfoCommandSchema } from './app.schema';
import { surumAyristirilabilir } from './semver';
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

    // 🔴 OKUMA YOLU ALARMI — yazma kapısı GEÇMİŞ satırı düzeltmez.
    // Doğrulama bugün kuruldu; DB'de dünden kalmış ayrıştırılamaz bir
    // `minVersion` hâlâ olabilir ve o satır zorla-güncelleme kolunu ÖLDÜRÜR
    // (istemci FAIL-OPEN'dır: anlamadığı değerde kapıyı açık bırakır).
    // Böyle bir satır yalnız İHTİYAÇ DUYULDUĞU GÜN fark edilirdi — bozuk
    // build zaten sahadayken. Bu satır onu BUGÜN görünür yapar.
    // ⚠ FIRLATMAZ: her istemci açılışta bu ucu çağırıyor; burada atılan bir
    //   hata kolu kurtarmaz, oyunu kapatır. Alarm operatörün gözü içindir.
    if (!surumAyristirilabilir(result.minVersion)) {
      logger.error('appInfo.minVersion.olu', {
        platform: result.platform,
        // Sürüm dizesi gizli değil ve tam olarak SORUNUN KENDİSİ — kesilmez.
        minVersion: result.minVersion,
        etki: 'zorla-guncelleme kolu OLU: istemci bu degeri ayristiramaz (fail-open)',
      });
    }

    logger.info('appInfo.getByPlatform.success', { id: result.id, platform: result.platform });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'AppInfo');
  }
};
