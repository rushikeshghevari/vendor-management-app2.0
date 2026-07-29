import winston from 'winston';
import { env } from '@config/env';

const { combine, timestamp, printf, colorize, errors, json } = winston.format;

const consoleFormat = combine(
  colorize(),
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  errors({ stack: true }),
  printf(({ level, message, timestamp: ts, stack, ...meta }) => {
    const metaString = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
    return `[${String(ts)}] ${level}: ${String(stack ?? message)}${metaString}`;
  }),
);

/**
 * Application-wide structured logger. Use this everywhere instead of
 * `console.*` so log output stays consistent and machine-parseable in
 * production (JSON) while remaining human-readable in development.
 */
export const logger = winston.createLogger({
  level: env.LOG_LEVEL,
  format:
    env.NODE_ENV === 'production'
      ? combine(timestamp(), errors({ stack: true }), json())
      : consoleFormat,
  defaultMeta: { service: 'vendor-management-api' },
  transports: [new winston.transports.Console()],
  exitOnError: false,
});

/**
 * Stream adapter so Morgan's HTTP access logs flow through the same
 * Winston pipeline instead of writing directly to stdout.
 */
export const morganStream = {
  write: (message: string) => logger.http(message.trim()),
};
