import type { Server } from 'node:http';
import { createApp } from './app';
import { env } from '@config/env';
import { connectDB, disconnectDB } from '@config/db';
import { logger } from '@shared/logger';

let server: Server;

async function bootstrap(): Promise<void> {
  await connectDB();

  const app = createApp();

  server = app.listen(env.PORT, () => {
    logger.info(`🚀 API listening on ${env.APP_URL} (${env.NODE_ENV})`);
    if (env.SWAGGER_ENABLED) {
      logger.info(`📚 API docs available at ${env.APP_URL}/api-docs`);
    }
  });
}

async function closeServer(): Promise<void> {
  if (!server) return;

  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

async function shutdown(signal: string): Promise<void> {
  logger.info(`${signal} received. Shutting down gracefully...`);

  await closeServer();
  await disconnectDB();
  logger.info('Shutdown complete.');
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection', { reason });
  throw reason instanceof Error ? reason : new Error(String(reason));
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception', { error });
  process.exit(1);
});

bootstrap().catch((error: unknown) => {
  logger.error('Failed to start the server', { error });
  process.exit(1);
});
