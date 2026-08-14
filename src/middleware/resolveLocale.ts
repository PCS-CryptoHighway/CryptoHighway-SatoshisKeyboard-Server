/**
 * Y-09 — Accept-Language çözümleyici (2026-08-14).
 *
 * iOS artık her isteğe `Accept-Language` başlığı koyuyor (APIClient,
 * `AppLocale.pushLocale()` — UYGULAMA dili, cihaz dili değil). Bu ara
 * katman başlığı TEK yerde normalize eder ve `req.locale`'e yazar:
 *
 *   - dil öneki `tr` → 'tr'   (bölge farkı yok sayılır: tr-CY → tr)
 *   - diğer her şey → 'en'    (bilinmeyen dil uydurulmaz, EN'e düşer)
 *
 * Merdiven `template.service.ts` resolveVariant ile AYNI felsefe: yalnız
 * dil kodu tutuyorsa bölge farkı yok sayılır; uydurma eşleme yok.
 *
 * Tüketici sözleşmesi: içerik dönen uçlar dili `req.locale`'den okur;
 * açık `?lang=` parametresi HER ZAMAN başlığı yener (kullanıcının o
 * sayfadaki bilinçli seçimi, uygulamanın genel dilinden üstündür).
 * İlk tüketici: `legal.route.ts` (privacy/terms HTML).
 */
import type { NextFunction, Request, Response } from 'express';

export type AppLocale = 'en' | 'tr';

declare module 'express-serve-static-core' {
  interface Request {
    locale: AppLocale;
  }
}

export function resolveLocale(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers['accept-language'];
  const first = (Array.isArray(header) ? header[0] : header ?? '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  req.locale = first.split(/[-_]/)[0] === 'tr' ? 'tr' : 'en';
  next();
}
