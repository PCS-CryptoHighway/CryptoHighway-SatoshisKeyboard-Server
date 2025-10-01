import { createLogger, format, transports } from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import path from 'path';
import util from 'util';

const logLevel = process.env.LOG_LEVEL || 'info';
const { combine, timestamp, errors, splat, printf, colorize } = format;

/**
 * Kök dışındaki tüm alanları `meta` içine taşı ve kökten sil.
 * (metadata() kullanmıyoruz; tek kaynak burası.)
 */
const hoistRestToMeta = format((info: any) => {
  const keep = new Set(['timestamp', 'level', 'message', 'stack']);
  const meta: Record<string, unknown> = info.meta ?? {};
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
const makeTransportFormat = (useColors = false) =>
  combine(
    useColors ? colorize() : format(i => i)(), // no-op for files
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    errors({ stack: true }),
    splat(),
    hoistRestToMeta(),
    printf((info: any) => {
      const msg =
        typeof info.message === 'object' && info.message !== null
          ? util.inspect(info.message, { depth: null, colors: false })
          : String(info.message ?? '');

      const metaStr =
        info.meta && Object.keys(info.meta).length
          ? ' ' + util.inspect(info.meta, { depth: null, colors: false })
          : '';

      const stack = info.stack ? `\n${info.stack}` : '';
      return `[${info.timestamp}] ${info.level}: ${msg}${metaStr}${stack}`;
    }),
  );

const logger = createLogger({
  level: logLevel,

  // 🔹 Burayı sade bırak: printf YOK; hoist YOK; metadata() YOK.
  // Sadece stack ve splat gibi genel dönüştürmeler kalsın (isteğe bağlı).
  format: combine(errors({ stack: true }), splat()),

  transports: [
    new transports.Console({
      level: logLevel,
      format: makeTransportFormat(true), // renkli konsol
    }),
    new DailyRotateFile({
      filename: path.join(__dirname, '../../logs/application-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxFiles: '14d',
      zippedArchive: true,
      level: 'info',
      format: makeTransportFormat(false), // dosya için düz renk
    }),
    new DailyRotateFile({
      filename: path.join(__dirname, '../../logs/error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      level: 'error',
      maxFiles: '30d',
      zippedArchive: true,
      format: makeTransportFormat(false),
    }),
  ],

  exceptionHandlers: [
    new transports.File({ filename: path.join(__dirname, '../../logs/exceptions.log') }),
  ],
  rejectionHandlers: [
    new transports.File({ filename: path.join(__dirname, '../../logs/rejections.log') }),
  ],
});

export default logger;
