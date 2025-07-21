// src/core/middlewares/validate.ts
import { AnyZodObject, ZodError } from 'zod';
import { Request, Response, NextFunction } from 'express';
import { HttpError } from '../types/error'; // Yolu güncelle!

export function validator(schema: AnyZodObject) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      schema.parse(req);
      next();
    } catch (e) {
      if (e instanceof ZodError) {
        const issues = e.errors.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
        return next(new HttpError(400, issues, { errors: e.errors }));
      }
    }
  };
}
