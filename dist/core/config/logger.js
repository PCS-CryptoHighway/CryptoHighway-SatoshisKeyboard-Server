"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const winston_1 = require("winston");
const winston_daily_rotate_file_1 = __importDefault(require("winston-daily-rotate-file"));
const path_1 = __importDefault(require("path"));
const util_1 = __importDefault(require("util"));
const logLevel = process.env.LOG_LEVEL || 'info';
const { combine, timestamp, errors, splat, printf, colorize } = winston_1.format;
/**
 * Kök dışındaki tüm alanları `meta` içine taşı ve kökten sil.
 * (metadata() kullanmıyoruz; tek kaynak burası.)
 */
const hoistRestToMeta = (0, winston_1.format)((info) => {
    const keep = new Set(['timestamp', 'level', 'message', 'stack']);
    const meta = info.meta ?? {};
    for (const key of Object.keys(info)) {
        if (!keep.has(key) && key !== 'meta') {
            meta[key] = info[key];
            delete info[key];
        }
    }
    info.meta = meta;
    return info;
});
/** Tek printf; satırı burada üret */
const makeTransportFormat = (useColors = false) => combine(useColors ? colorize() : (0, winston_1.format)(i => i)(), // no-op for files
timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }), errors({ stack: true }), splat(), hoistRestToMeta(), printf((info) => {
    const msg = typeof info.message === 'object' && info.message !== null
        ? util_1.default.inspect(info.message, { depth: null, colors: false })
        : String(info.message ?? '');
    const metaStr = info.meta && Object.keys(info.meta).length
        ? ' ' + util_1.default.inspect(info.meta, { depth: null, colors: false })
        : '';
    const stack = info.stack ? `\n${info.stack}` : '';
    return `[${info.timestamp}] ${info.level}: ${msg}${metaStr}${stack}`;
}));
const logger = (0, winston_1.createLogger)({
    level: logLevel,
    // 🔹 Burayı sade bırak: printf YOK; hoist YOK; metadata() YOK.
    // Sadece stack ve splat gibi genel dönüştürmeler kalsın (isteğe bağlı).
    format: combine(errors({ stack: true }), splat()),
    transports: [
        new winston_1.transports.Console({
            level: logLevel,
            format: makeTransportFormat(true), // renkli konsol
        }),
        new winston_daily_rotate_file_1.default({
            filename: path_1.default.join(__dirname, '../../logs/application-%DATE%.log'),
            datePattern: 'YYYY-MM-DD',
            maxFiles: '14d',
            zippedArchive: true,
            level: 'info',
            format: makeTransportFormat(false), // dosya için düz renk
        }),
        new winston_daily_rotate_file_1.default({
            filename: path_1.default.join(__dirname, '../../logs/error-%DATE%.log'),
            datePattern: 'YYYY-MM-DD',
            level: 'error',
            maxFiles: '30d',
            zippedArchive: true,
            format: makeTransportFormat(false),
        }),
    ],
    exceptionHandlers: [
        new winston_1.transports.File({ filename: path_1.default.join(__dirname, '../../logs/exceptions.log') }),
    ],
    rejectionHandlers: [
        new winston_1.transports.File({ filename: path_1.default.join(__dirname, '../../logs/rejections.log') }),
    ],
});
exports.default = logger;
//# sourceMappingURL=logger.js.map