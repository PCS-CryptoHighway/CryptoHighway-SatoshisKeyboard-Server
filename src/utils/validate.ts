// utils/validate.ts
import z, { ZodError, ZodTypeAny } from 'zod';
import { HttpError } from '../core/types/error';

export function validate<T extends ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  try {
    return schema.parse(data);
  } catch (error) {
    if (error instanceof ZodError) {
      const issues = error.errors.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
      throw new HttpError(400, issues, { errors: error.errors });
    }
    throw error;
  }
}
