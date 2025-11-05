"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = errorMiddleware;
const logger_1 = __importDefault(require("../config/logger"));
const error_1 = require("../types/error");
/**
 * Global hata yakalama middleware'i.
 * `HttpError` değilse 500 seviyesine yükseltir ve tutarlı JSON çıktısı döner.
 */
function errorMiddleware(err, req, res, _next) {
    const httpError = err instanceof error_1.HttpError
        ? err
        : new error_1.HttpError(500, err.message || 'Internal Server Error', undefined, error_1.ErrorCode.INTERNAL_ERROR);
    if (httpError.statusCode >= 500) {
        logger_1.default.error({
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
    }
    else {
        logger_1.default.warn({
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
const getCodeFromHttpStatus = (status) => {
    switch (status) {
        case 401:
        case 403:
            return error_1.ErrorCode.INVALID_CREDENTIAL;
        case 404:
            return error_1.ErrorCode.ENTITY_NOT_FOUND;
        case 500:
            return error_1.ErrorCode.INTERNAL_ERROR;
        default:
            return error_1.ErrorCode.UNKNOWN;
    }
};
//# sourceMappingURL=error.js.map