// src/core/middlewares/validate.ts
import { AnyZodObject, ZodError } from 'zod';
import { Request, Response, NextFunction } from 'express';
import { HttpError } from '../types/error'; // Yolu güncelle!

export function validate(schema: AnyZodObject) {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      schema.parse({ body: req.body });
      next();
    } catch (e) {
      if (e instanceof ZodError) {
        return next(new HttpError(400, 'Validation error', { errors: e.errors }));
      }
      return next(new HttpError(500, 'Internal Server Error'));
    }
  };
}
