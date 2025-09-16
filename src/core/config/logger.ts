import { createLogger, format, transports } from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import path from 'path';
import util from 'util';

const logLevel = process.env.LOG_LEVEL || 'info';
const { combine, timestamp, errors, splat, printf, colorize, metadata } = format;

const logFormat = combine(
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  errors({ stack: true }),
  splat(),
  // message/level/timestamp/stack dışındakileri metadata içine doldur:
  metadata({ fillExcept: ['timestamp', 'level', 'message', 'stack'] }),
  printf(info => {
    const { timestamp, level } = info as any;
    // message obje olabilir -> okunur string yap
    const msg =
      typeof info.message === 'object' && info.message !== null
        ? util.inspect(info.message, { depth: null, colors: false })
        : String(info.message ?? '');

    const meta =
      info.metadata && Object.keys(info.metadata).length
        ? ' ' + util.inspect(info.metadata, { depth: null, colors: false })
        : '';

    const stack = info.stack ? `\n${info.stack}` : '';
    return `[${timestamp}] ${level}: ${msg}${meta}${stack}`;
  }),
);

const logger = createLogger({
  level: logLevel,
  format: logFormat, // dosya transportları için
  transports: [
    new transports.Console({
      level: logLevel,
      format: combine(colorize(), logFormat), // konsolda renkli
    }),
    new DailyRotateFile({
      filename: path.join(__dirname, '../../logs/application-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxFiles: '14d',
      zippedArchive: true,
      level: 'info',
    }),
    new DailyRotateFile({
      filename: path.join(__dirname, '../../logs/error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      level: 'error',
      maxFiles: '30d',
      zippedArchive: true,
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
