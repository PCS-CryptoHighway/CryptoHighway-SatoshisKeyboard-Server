import { NextFunction, Response } from 'express';
import { AuthRequest } from '../types/request';
import { checkPermission } from '../services/permission.service';
import { HttpError } from '../types/error';

/**
 * Router'larda kullanmak için permission middleware.
 *
 * @param permission izin bilgisi - hangi izne ihtiyacı olduğu (örn: "role/CREATE")
 * @param allowRoles string[] (opsiyonel) - Direkt izin verilecek roller (örn: ["ADMIN"])
 */
export function requirePermission(permission: string, allowRoles: string[] = []) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!checkPermission(permission, allowRoles)) {
      const error = new HttpError(403, 'Forbidden');
      return next(error);
    }
    next();
  };
}
