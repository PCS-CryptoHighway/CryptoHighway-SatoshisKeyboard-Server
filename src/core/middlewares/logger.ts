// src/core/middleware/logger.ts

import { Request, Response, NextFunction } from 'express';
import logger from '../config/logger'; // Winston instance
import { guvenliUrl } from '../http/guvenli-url';

/**
 * Temel HTTP istek/cevap loglama middleware'i.
 * İşlem süresini ve istemci IP bilgisini kaydeder.
 * Durum koduna göre farklı log seviyeleri kullanır (info, warn, error).
 */
export default function loggerMiddleware(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  const ip = req.ip || 'unknown';

  res.on('finish', () => {
    const duration = Date.now() - start;
    const { method } = req;
    // #173: query sırları (ör. Pub/Sub `?token=`) log satırına düz metin düşmesin.
    const url = guvenliUrl(req);

    const logMessage = `${method} ${url} ${res.statusCode} - ${duration}ms - ip: ${ip}`;

    if (res.statusCode >= 500) {
      logger.error(logMessage);
    } else if (res.statusCode >= 400) {
      logger.warn(logMessage);
    } else {
      logger.info(logMessage);
    }
  });

  next();
}
