import { Response, NextFunction } from 'express';
import admin from '../config/firebase';
import { AuthRequest } from '../types/request';
import { HttpError } from '../types/error';
import logger from '../config/logger';
import prisma from '../config/db';
import { SecurityContext, setSecureContext } from '../config/context';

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
 */
export async function authenticator(req: AuthRequest, _res: Response, next: NextFunction) {
  logger.debug('auth.incoming.request', { path: req.originalUrl, ip: req.ip });
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new HttpError(401, 'Unauthorized', { path: req.originalUrl }));
  }

  const token = authHeader.split(' ')[1];

  try {
    const decodedToken = await admin.auth().verifyIdToken(token);
    req.user = decodedToken;
    const ctx = await getSecurityContext(decodedToken.uid);
    setSecureContext(ctx, async () => next());
    logger.info('auth.success', { uid: decodedToken.uid, path: req.originalUrl, context: ctx });
  } catch (error) {
    return next(new HttpError(401, 'Unauthorized access', { error, path: req.originalUrl }));
  }
}
