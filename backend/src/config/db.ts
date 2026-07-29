import mongoose from 'mongoose';
import { env } from '@config/env';
import { logger } from '@shared/logger';

mongoose.set('strictQuery', true);

const MAX_CONNECT_RETRIES = 5;
const RETRY_DELAY_MS = 5000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Centralized connection-lifecycle logging — one listener per event, fired
// regardless of whether the transition happened during the initial boot,
// a background reconnect, or a graceful shutdown, so `connectDB`/
// `disconnectDB` below don't also need their own success/failure logging.
mongoose.connection.on('connected', () => {
  logger.info(`MongoDB Connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
});

mongoose.connection.on('disconnected', () => {
  logger.warn('MongoDB Disconnected');
});

mongoose.connection.on('reconnected', () => {
  logger.info('MongoDB Reconnected');
});

mongoose.connection.on('error', (error: Error) => {
  logger.error('MongoDB Connection Error', { error });
});

/**
 * Opens the MongoDB connection (Atlas via MONGODB_URI — see .env.example).
 * Retries a fixed number of times with a delay between attempts before
 * giving up, so a transient DNS/network blip on boot doesn't take the
 * whole process down the way a genuinely bad connection string should.
 */
export async function connectDB(): Promise<typeof mongoose> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_CONNECT_RETRIES; attempt += 1) {
    try {
      return await mongoose.connect(env.MONGODB_URI);
    } catch (error) {
      lastError = error;

      if (attempt < MAX_CONNECT_RETRIES) {
        logger.warn(
          `MongoDB connection attempt ${attempt}/${MAX_CONNECT_RETRIES} failed, retrying in ${RETRY_DELAY_MS}ms...`,
        );
        await sleep(RETRY_DELAY_MS);
      }
    }
  }

  throw lastError;
}

/** Closed cleanly on graceful shutdown — see server.ts's SIGINT/SIGTERM handler. */
export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
