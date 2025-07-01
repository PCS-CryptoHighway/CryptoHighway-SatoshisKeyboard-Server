// src/core/middleware/logger.ts

import { Request, Response, NextFunction } from 'express';
import logger from '../../config/logger'; // Winston instance

export default function loggerMiddleware(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  const ip = req.ip || 'unknown';

  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms - ip: ${ip}`);
  });

  next();
}
