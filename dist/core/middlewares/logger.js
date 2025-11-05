"use strict";
// src/core/middleware/logger.ts
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = loggerMiddleware;
const logger_1 = __importDefault(require("../config/logger")); // Winston instance
/**
 * Temel HTTP istek/cevap loglama middleware'i.
 * İşlem süresini ve istemci IP bilgisini kaydeder.
 * Durum koduna göre farklı log seviyeleri kullanır (info, warn, error).
 */
function loggerMiddleware(req, res, next) {
    const start = Date.now();
    const ip = req.ip || 'unknown';
    res.on('finish', () => {
        const duration = Date.now() - start;
        const { method, originalUrl: url } = req;
        const logMessage = `${method} ${url} ${res.statusCode} - ${duration}ms - ip: ${ip}`;
        if (res.statusCode >= 500) {
            logger_1.default.error(logMessage);
        }
        else if (res.statusCode >= 400) {
            logger_1.default.warn(logMessage);
        }
        else {
            logger_1.default.info(logMessage);
        }
    });
    next();
}
//# sourceMappingURL=logger.js.map