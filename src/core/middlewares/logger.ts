// src/core/middleware/logger.ts

import { Request, Response, NextFunction } from 'express';
import logger from '../config/logger'; // Winston instance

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
    const { method, originalUrl: url } = req;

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
