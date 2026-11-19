import crypto from 'crypto';

/**
 * Sabit-zamanlı dize karşılaştırması. `!==` erken çıkar ve karakter karakter
 * sızdırır; paylaşılan sırlarda doğru ilkel budur.
 *
 * ⚠ `timingSafeEqual` farklı uzunlukta FIRLATIR — bu yüzden uzunluk önce
 * karşılaştırılır. Uzunluk farkının kendisi de bir sızıntıdır ama sırrı
 * karakter karakter türetmeye yetmez.
 *
 * Kaynak: `subscription.controller.ts` G-4 (2026-08-30); #173 ile buraya
 * taşındı, iade webhook'u da kullanır. İkinci kopya yazılmaz.
 */
export const sabitZamanliEsit = (a: string, b: string): boolean => {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
};
