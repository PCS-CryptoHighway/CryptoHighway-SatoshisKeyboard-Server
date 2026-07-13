import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { validate } from '../../../utils/validate';
import { createDeviceTokenCommandSchema } from './device.schema';
import { createHash } from 'crypto';

const mask = (t: string) => createHash('sha256').update(t).digest('hex').slice(0, 8);

export const createOrRefreshDeviceToken = async (data: unknown) => {
  try {
    const parsed = validate(createDeviceTokenCommandSchema, data);
    logger.debug('device.create.start', { userId: parsed.userId, token: mask(parsed.token) });

    const existing = await prisma.deviceToken.findUnique({
      where: { token: parsed.token },
      select: { id: true, userId: true },
    });

    if (existing && existing.userId && existing.userId !== parsed.userId) {
      // 2026-07-14 — Cihaz el değiştirmiş (aynı cihazda HESAP DEĞİŞİMİ).
      // FCM/APNs token cihazı temsil eder; doğru semantik 409 değil sahipliği
      // DEVRETMEK (endüstri standardı). Eski davranış ikinci hesabın login'ini
      // kırıyordu: iOS akışı register hatasını fatal sayıyor → "Giriş Başarısız"
      // (canlı repro: simülatörde uzayzihin → intentionalreader geçişi).
      // Güvenlik: userId controller'da req.user.uid'den gelir (auth'lu) —
      // client spoof edemez; token'a fiilen sahip olan cihazın aktif kullanıcısı
      // yeni sahiptir. Aşağıdaki upsert userId'yi devreder.
      logger.info('device.create.ownership_transfer', {
        token: mask(parsed.token),
        fromUser: existing.userId,
        toUser: parsed.userId,
      });
    }

    // Transaction: ya hepsi başarılı ya hiçbiri
    const result = await prisma.$transaction(async tx => {
      // 1) Yeni token'ı upsert et (önce bunu yap, başarısız olursa eski tokenlara dokunulmaz)
      const newToken = await tx.deviceToken.upsert({
        where: { token: parsed.token },
        create: parsed,
        update: {
          ...parsed,
          lastSeenAt: new Date(),
          enabled: true,
          revokedAt: null,
        },
      });

      // 2) Kullanıcının diğer tüm token'larını devre dışı bırak
      await tx.deviceToken.updateMany({
        where: {
          userId: parsed.userId,
          id: { not: newToken.id }, // Yeni token hariç
          enabled: true,
        },
        data: {
          enabled: false,
          revokedAt: new Date(),
        },
      });

      return newToken;
    });

    logger.info('device.create.success', { deviceId: result.id });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Device');
  }
};

export const getActiveDeviceTokensByUserId = async (userId: string) => {
  try {
    const result = await prisma.deviceToken.findMany({
      where: { userId, enabled: true, revokedAt: null },
      orderBy: [{ lastSeenAt: 'desc' }, { createdAt: 'desc' }],
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'DeviceToken');
  }
};

export const revokeDeviceToken = async (tokenId: string, userId: string, reason?: string) => {
  try {
    // GÜVENLİK (audit HIGH IDOR): yalnız token'ın SAHİBİ iptal edebilir. userId scope'u
    // olmadan herhangi bir kullanıcı başkasının cihaz token'ını revoke edip onu
    // push'tan/oturumdan düşürebiliyordu. updateMany + ownership + count guard.
    const res = await prisma.deviceToken.updateMany({
      where: { id: tokenId, userId },
      data: { enabled: false, revokedAt: new Date() },
    });
    if (res.count === 0) {
      throw new HttpError(404, 'Device token not found');
    }
    logger.info('device.revoke', { tokenId, userId, reason });
    return res;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'DeviceToken');
  }
};

export const getActiveDevicesForUsers = async (userIds: string[]) => {
  try {
    const result = await prisma.deviceToken.findMany({
      where: { userId: { in: userIds }, enabled: true, revokedAt: null },
    });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'DeviceToken');
  }
};
