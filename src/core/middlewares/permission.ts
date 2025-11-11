import { NextFunction, Response } from 'express';
import { AuthRequest } from '../types/request';
import { ensurePermission } from '../services/permission.service';

/**
 * Router'larda kullanmak için permission middleware.
 *
 * @param permission izin bilgisi - hangi izne ihtiyacı olduğu (örn: "role/CREATE")
 * @param allowRoles string[] (opsiyonel) - Direkt izin verilecek roller (örn: ["ADMIN"])
 */
export function requirePermission(permission: string, allowRoles: string[] = []) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      ensurePermission(permission, { allowRoles });
      next();
    } catch (error) {
      next(error);
    }
  };
}
