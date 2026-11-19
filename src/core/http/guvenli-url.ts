/**
 * #173 — log'a giden URL'de query sırları maskelenir.
 *
 * Google Pub/Sub push sırrı (`GOOGLE_PUBSUB_SECRET`) bugün URL'nin `?token=`
 * kısmıyla geliyor. Her isteği tam URL'siyle yazan günlük katmanı bu değeri
 * düz metin olarak log dosyasına yazıyordu: sır string içine gömülü olduğu için
 * transport redaksiyonu (`core/config/logger.ts`) onu göremez, `url` anahtarı da
 * `SENSITIVE_KEY_PATTERN`e takılmaz.
 *
 * TEK KAYNAK: log / HttpError ayrıntısına URL yazan her yer bunu kullanır
 * (`middlewares/logger.ts`, `middlewares/error.ts`, `middlewares/auth.ts`).
 * Ham `req.originalUrl` yalnız burada okunur.
 *
 * Masum parametreler (ör. `?page=2`) baytı baytına korunur; yalnız adı sır
 * desenine uyan parametrenin DEĞERİ `[REDACTED]` olur.
 */
import type { Request } from 'express';

export const URL_SIR_DESENI = /token|secret|key|password|signature/i;
export const URL_MASKESI = '[REDACTED]';

const adCoz = (ham: string): string => {
  try {
    return decodeURIComponent(ham.replace(/\+/g, ' '));
  } catch {
    return ham;
  }
};

/** Ham URL'nin query kısmındaki sır değerlerini maskeler. */
export function urlMaskele(url: string): string {
  const soru = url.indexOf('?');
  if (soru < 0) return url;
  const yol = url.slice(0, soru);
  const sorgu = url
    .slice(soru + 1)
    .split('&')
    .map((parca) => {
      const esit = parca.indexOf('=');
      const hamAd = esit < 0 ? parca : parca.slice(0, esit);
      if (!URL_SIR_DESENI.test(adCoz(hamAd))) return parca;
      return `${hamAd}=${URL_MASKESI}`;
    })
    .join('&');
  return `${yol}?${sorgu}`;
}

/** Log'a yazılacak istek URL'si: yol + maskelenmiş query. */
export function guvenliUrl(req: Pick<Request, 'originalUrl'>): string {
  return urlMaskele(req.originalUrl ?? '');
}
