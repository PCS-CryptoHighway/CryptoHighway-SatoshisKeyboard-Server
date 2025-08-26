import { Response, NextFunction } from 'express';
import admin from '../config/firebase';
import { AuthRequest } from '../types/request';
import { HttpError } from '../types/error';
import logger from '../config/logger';
import prisma from '../config/db';
import { Permission } from '../../features/role/role.types';
import { SecurityContext, setSecureContext } from '../config/context';

/**
 * Verilen kullanıcı için roller ve izinlerden oluşan `SecurityContext` üretir.
 *
 * @param userId Firebase UID
 */
async function getSecurityContext(userId: string) {
  logger.debug('auth.context.build.start', { userId });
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

  logger.debug('auth.context.build.done', {
    userId,
    rolesCount: roles.length,
    permCount: permissions.length,
  });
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
    logger.warn('Authorization header missing or malformed', { path: req.originalUrl, ip: req.ip });
    return next(new HttpError(401, 'Unauthorized', { path: req.originalUrl }));
  }

  const token = authHeader.split(' ')[1];

  try {
    const decodedToken = await admin.auth().verifyIdToken(token);
    req.user = decodedToken;
    const ctx = await getSecurityContext(decodedToken.uid);
    setSecureContext(ctx, async () => next());
    logger.info('auth.success', { uid: decodedToken.uid, path: req.originalUrl });
  } catch (error) {
    logger.error('auth.error', { error, path: req.originalUrl });
    return next(new HttpError(401, 'Unauthorized access', { error, path: req.originalUrl }));
  }
}
