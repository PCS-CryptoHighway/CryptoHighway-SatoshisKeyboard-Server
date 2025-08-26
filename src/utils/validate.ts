// utils/validate.ts
import z, { ZodError, ZodTypeAny } from 'zod';
import { HttpError } from '../core/types/error';

/**
 * Zod şemasına göre veriyi doğrular ve parse eder.
 * Başarısız olursa 400 HttpError fırlatır, detayları `errors` alanında taşır.
 *
 * @param schema Zod şeması
 * @param data Doğrulanacak veri
 * @returns Şemadan çıkarılan tipte parse edilmiş değer
 * @throws HttpError 400 doğrulama hatası durumunda
 */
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
