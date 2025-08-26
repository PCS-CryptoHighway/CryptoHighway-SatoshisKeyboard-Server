import { Request, Response, NextFunction } from 'express';
import logger from '../config/logger';
import { HttpError } from '../types/error';

/**
 * Global hata yakalama middleware'i.
 * `HttpError` değilse 500 seviyesine yükseltir ve tutarlı JSON çıktısı döner.
 */
export default function errorMiddleware(
  err: HttpError | Error,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  const httpError =
    err instanceof HttpError ? err : new HttpError(500, err.message || 'Internal Server Error');

  logger.error({
    message: httpError.message,
    method: req.method,
    url: req.originalUrl,
    statusCode: httpError.statusCode,
    ip: req.ip,
    body: req.body,
    query: req.query,
    params: req.params,
    stack: httpError.stack,
    // Eğer detay varsa logla
    ...(httpError.details ? { details: httpError.details } : {}),
    // istersen error type'ı da ekleyebilirsin
    errorName: httpError.name,
    timestamp: new Date().toISOString(),
  });

  res.status(httpError.statusCode).json({
    status: 'error',
    message: httpError.message,
    ...(httpError.details ? { details: httpError.details } : {}),
  });
}
