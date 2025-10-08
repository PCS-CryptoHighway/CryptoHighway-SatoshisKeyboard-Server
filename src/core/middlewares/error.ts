import { Request, Response, NextFunction } from 'express';
import logger from '../config/logger';
import { ErrorCode, HttpError } from '../types/error';
import { http } from 'winston';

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
    err instanceof HttpError
      ? err
      : new HttpError(
          500,
          err.message || 'Internal Server Error',
          undefined,
          ErrorCode.INTERNAL_ERROR,
        );
  if (httpError.statusCode >= 500) {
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
  } else {
    logger.warn({
      message: httpError.message,
      method: req.method,
      url: req.originalUrl,
      statusCode: httpError.statusCode,
      ip: req.ip,
      body: req.body,
      query: req.query,
      params: req.params,
      stack: httpError.stack,
      ...(httpError.details ? { details: httpError.details } : {}),
      errorName: httpError.name,
      timestamp: new Date().toISOString(),
    });
  }

  const code = getCodeFromHttpStatus(httpError.statusCode);

  res.status(httpError.statusCode).json({
    status: 'error',
    message: httpError.message,
    ...(httpError.details ? { details: httpError.details } : {}),
    code: httpError.code ?? code,
  });
}

const getCodeFromHttpStatus = (status: number) => {
  switch (status) {
    case 401:
    case 403:
      return ErrorCode.INVALID_CREDENTIAL;
    case 404:
      return ErrorCode.ENTITY_NOT_FOUND;
    case 500:
      return ErrorCode.INTERNAL_ERROR;
    default:
      return ErrorCode.UNKNOWN;
  }
};
