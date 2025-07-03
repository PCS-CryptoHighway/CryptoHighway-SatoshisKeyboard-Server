// utils/validate.ts
import { AnyZodObject, ZodError } from 'zod';
import { HttpError } from '../core/types/error';

/**
 * Validates input data against a given Zod schema.
 *
 * Bu fonksiyon, verilen Zod şeması ile input verisini doğrular.
 * Eğer veri şemaya uyuyorsa döndürür, uymuyorsa HttpError (400) fırlatır.
 * Hata durumunda hangi alanlarda hata olduğunu ve detaylı Zod hatalarını
 * error objesinin içinde görebilirsin.
 *
 * @param schema - Doğrulama için kullanılacak Zod şeması (ör: UserSchema)
 * @param data - Doğrulanacak veri (herhangi bir obje, örn: request body)
 * @throws {HttpError} Eğer validation başarısız olursa, 400 koduyla özel bir hata fırlatır
 * @throws {any} Diğer beklenmeyen hatalar aynen yukarıya fırlatılır
 * @returns Zod parse başarılıysa doğrulanmış veri (genellikle input data ile aynıdır)
 */

export function validate(schema: AnyZodObject, data: unknown) {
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
