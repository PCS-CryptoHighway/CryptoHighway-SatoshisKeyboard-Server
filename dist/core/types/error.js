"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ErrorCode = exports.HttpError = void 0;
/**
 * HTTP uyumlu hata tipi.
 * Status kodu ve isteğe bağlı detay nesnesi taşır.
 */
class HttpError extends Error {
    statusCode;
    details;
    code;
    constructor(statusCode, message, details, code) {
        super(message);
        this.name = 'HttpError';
        this.statusCode = statusCode;
        this.details = details;
        this.code = code;
        // Prototip zincirini düzeltmek için (özellikle transpile edilmiş kodda)
        Object.setPrototypeOf(this, new.target.prototype);
        // Stack trace'i düzgün almak için (opsiyonel)
        if (Error.captureStackTrace) {
            Error.captureStackTrace(this, this.constructor);
        }
    }
}
exports.HttpError = HttpError;
var ErrorCode;
(function (ErrorCode) {
    ErrorCode["UNKNOWN"] = "UNKNOWN_ERROR";
    ErrorCode["ENTITY_NOT_FOUND"] = "ENTITY_NOT_FOUND";
    ErrorCode["INVALID_CREDENTIAL"] = "INVALID_CREDENT\u0130AL";
    ErrorCode["CONFLICT"] = "CONFLICT";
    ErrorCode["ENTITY_ALREADY_EXISTS"] = "ENTITY_ALREADY_EXISTS";
    ErrorCode["FOREIGN_KEY_CONSTRAINT_FAILED"] = "FOREIGN_KEY_CONSTRAINT_FAILED";
    ErrorCode["VALIDATION_ERROR"] = "VALIDATION_ERROR";
    ErrorCode["INTERNAL_ERROR"] = "INTERNAL_ERROR";
    ErrorCode["EXPIRED_TOKEN"] = "EXPIRED_TOKEN";
    ErrorCode["LIMIT_REACHED"] = "LIMIT_REACHED";
    ErrorCode["UNAUTHORIZED_REQUEST"] = "UNAUTHORIZED_REQUEST";
    ErrorCode["FORBIDDEN_REQUEST"] = "FORBIDDEN_REQUEST";
})(ErrorCode || (exports.ErrorCode = ErrorCode = {}));
//# sourceMappingURL=error.js.map