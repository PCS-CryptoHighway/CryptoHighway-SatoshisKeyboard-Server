import { Response, NextFunction } from 'express';
import { AuthRequest } from '../types/request';
import { HttpError } from '../types/error';
import { getSecureContext } from '../config/context';
import { hasRole } from '../services/permission.service';

/**
 * IDOR koruması: `/users/:id/...` route'larında caller yalnızca KENDİ
 * kaynağına erişebilir. `req.params.id` authed kullanıcı ile eşleşmeli;
 * aksi halde 403. Admin/SUPER_ADMIN muaf.
 *
 * Sebep (audit CRITICAL): item/memory-core/subscription handler'ları
 * userId'yi `req.params.id`'den alıyor ve route guard'ı (requirePermission
 * 'user/READ', ['USER']) yalnızca rol kontrol ettiği için her kullanıcı
 * başkasının cüzdanını/envanterini okuyabiliyor/değiştirebiliyordu.
 */
export function requireSelfOrAdmin(req: AuthRequest, _res: Response, next: NextFunction) {
  const targetId = req.params.id;
  const ctx = getSecureContext();
  if (!ctx?.userId) {
    return next(new HttpError(401, 'Unauthorized', { reason: 'NO_CONTEXT' }));
  }
  if (ctx.userId === targetId || hasRole('ADMIN')) {
    return next();
  }
  return next(new HttpError(403, 'Forbidden', { reason: 'OWNER_MISMATCH' }));
}
