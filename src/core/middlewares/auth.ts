import { Response, NextFunction } from 'express';
import admin from '../config/firebase';
import { AuthRequest } from '../types/request';
import { HttpError } from '../types/error';
import logger from '../config/logger';
import { guvenliUrl } from '../http/guvenli-url';
import prisma from '../config/db';
import { SecurityContext, setSecureContext } from '../config/context';
import { ensureDailySync } from '../../features/mission/mission.progress.service';
import { tickSeasonXp } from '../../features/season/season.service';

/**
 * Verilen kullanıcı için roller ve izinlerden oluşan `SecurityContext` üretir.
 *
 * @param userId Firebase UID
 */
async function getSecurityContext(userId: string) {
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: { role: true },
  });

  const roles = userRoles.map(ur => ur.role.name);

  const roleIds = userRoles.map(ur => ur.roleId);

  const rolePermissions = await prisma.rolePermission.findMany({
    where: { roleId: { in: roleIds } },
    include: { permission: true },
  });
  const permissions: string[] = rolePermissions.map(
    rp => `${rp.permission.resourceName}/${rp.permission.action}`,
  );
  const ctx: SecurityContext = {
    userId,
    roles,
    permissions,
  };
  return ctx;
}

/**
 * Firebase ID token doğrulaması yapan kimlik doğrulama middleware'i.
 * Doğrulama başarılıysa `SecurityContext` kurar ve istek yaşam döngüsüne bağlar.
 *
 * Zero Tolerance: Suspended kullanıcılar için 403 döner.
 */
export async function authenticator(req: AuthRequest, _res: Response, next: NextFunction) {
  logger.debug('auth.incoming.request', { path: guvenliUrl(req), ip: req.ip });
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new HttpError(401, 'Unauthorized', { path: guvenliUrl(req) }));
  }

  const token = authHeader.split(' ')[1];

  try {
    const decodedToken = await admin.auth().verifyIdToken(token);

    // Zero Tolerance: Suspended kullanıcı kontrolü
    const user = await prisma.user.findUnique({
      where: { id: decodedToken.uid },
      select: { isSuspended: true },
    });

    if (user?.isSuspended) {
      logger.warn('auth.suspended_user_blocked', {
        userId: decodedToken.uid,
        path: guvenliUrl(req),
      });
      return next(
        new HttpError(
          403,
          'Account suspended due to refund debt. Contact support.',
          { userId: decodedToken.uid },
          'ACCOUNT_SUSPENDED',
        ),
      );
    }

    req.user = decodedToken;

    // 2026-08-11 — BURASI ARTIK STREAK VERMEZ. Eskiden `ensureDailyStreak`
    // çağrılıyordu ve içinde `recordActivity('EXECUTE')` vardı: token yenileme,
    // arka plan reconnect, push'a dokunma — hepsi +1 seri veriyordu. Oyunu
    // AÇMAK seri tutmaya yetiyordu. Seri artık yalnız gerçek oyun eyleminden
    // gelir (LFA Omegatsu · manuel pozisyon kapatma · Daily Challenge claim).
    // Burada kalan tek iş paidTier hizalaması. Fire-and-forget — auth bloklanmaz.
    void ensureDailySync(decodedToken.uid);
    // FAZ-3 (Highway Pass) — günlük giriş HXP'si (flag kapalıyken no-op;
    // fire-and-forget, auth path'i bloklamaz).
    void tickSeasonXp(decodedToken.uid, 'LOGIN');

    const ctx = await getSecurityContext(decodedToken.uid);
    setSecureContext(ctx, async () => next());
  } catch (error) {
    return next(new HttpError(401, 'Unauthorized access', { error, path: guvenliUrl(req) }));
  }
}
