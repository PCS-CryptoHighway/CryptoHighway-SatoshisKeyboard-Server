import { ZodTypeAny, ZodError } from 'zod';
import { Request, Response, NextFunction } from 'express';
import { HttpError } from '../types/error';

/**
 * Zod tabanlı istek doğrulama middleware factory.
 * Şema doğrulaması başarısız olursa 400 döner.
 */
export function validator(schema: ZodTypeAny) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      schema.parse(req);
      next();
    } catch (e) {
      if (e instanceof ZodError) {
        const issues = e.errors.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
        return next(new HttpError(400, issues, { errors: e.errors }));
      }
      // FIX (audit MEDIUM): ZodError olmayan hata yutuluyordu → next() çağrılmadığı için
      // istek sonsuza dek asılı kalıyordu. Global error handler'a forward et.
      return next(e);
    }
  };
}
