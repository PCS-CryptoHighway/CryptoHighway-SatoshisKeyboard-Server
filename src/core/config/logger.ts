import { createLogger, format, transports } from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import path from 'path';
import util from 'util';

const logLevel = process.env.LOG_LEVEL || 'info';
const { combine, timestamp, errors, splat, printf, colorize, metadata } = format;

// Kök dışındaki alanları metadata'ya taşıyıp kökten silen yardımcı format
const hoistToMetadata = format(info => {
  const keep = new Set(['timestamp', 'level', 'message', 'stack']);
  const meta: Record<string, unknown> = {};
  for (const key of Object.keys(info)) {
    if (!keep.has(key) && key !== 'metadata') {
      meta[key] = (info as any)[key];
      delete (info as any)[key];
    }
  }
  // metadata() zaten doldurmuş olabilir; birleştiriyoruz
  info.metadata = { ...(info.metadata || {}), ...meta };
  return info;
});

// Tekrarlamayı önlemek için formatı bir "factory" ile her kullanımda yeniden oluşturun
const makeFormat = (useColors = false) =>
  combine(
    useColors ? colorize() : format(i => i)(), // no-op
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    errors({ stack: true }),
    splat(),
    metadata({ fillExcept: ['timestamp', 'level', 'message', 'stack'] }),
    hoistToMetadata(), // kökte kalan alanları temizle
    printf((info: any) => {
      const msg =
        typeof info.message === 'object' && info.message !== null
          ? util.inspect(info.message, { depth: null, colors: false })
          : String(info.message ?? '');

      const meta =
        info.metadata && Object.keys(info.metadata).length
          ? ' ' + util.inspect(info.metadata, { depth: null, colors: false })
          : '';

      const stack = info.stack ? `\n${info.stack}` : '';
      return `[${info.timestamp}] ${info.level}: ${msg}${meta}${stack}`;
    }),
  );

const logger = createLogger({
  level: logLevel,
  // Kökte tek format (console'a AYRI format verilecek)
  format: makeFormat(false),
  transports: [
    new transports.Console({
      level: logLevel,
      format: makeFormat(true), // ayrı instance, colorize ile
    }),
    new DailyRotateFile({
      filename: path.join(__dirname, '../../logs/application-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxFiles: '14d',
      zippedArchive: true,
      level: 'info',
      format: makeFormat(false), // dosya için ayrı instance
    }),
    new DailyRotateFile({
      filename: path.join(__dirname, '../../logs/error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      level: 'error',
      maxFiles: '30d',
      zippedArchive: true,
      format: makeFormat(false),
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
