// config.validator.ts
import { Request, Response, NextFunction } from 'express';
import { configSchemas } from './configuration.schema';
import { ErrorCode, HttpError } from '../../core/types/error';
import { ZodError } from 'zod';

export function validateConfigValue(req: Request, _res: Response, next: NextFunction) {
  try {
    const { key, data } = req.body;
    const schema = configSchemas[key];
    if (!schema) {
      return next();
    }
    const { data: parsedData, error } = schema.safeParse(data);
    if (error) {
      const issues = error.errors.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
      return next(new HttpError(400, issues, { errors: error.errors }, ErrorCode.VALIDATION_ERROR));
    }
    req.body.value = parsedData;
    next();
  } catch (error) {
    if (error instanceof ZodError) {
      const issues = error.errors.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
      return next(new HttpError(400, issues, { errors: error.errors }, ErrorCode.VALIDATION_ERROR));
    }
  }
}
