import path from 'node:path';
import express, { type Application } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import swaggerUi from 'swagger-ui-express';
import { env, swaggerSpec } from '@config/index';
import { morganStream } from '@shared/logger';
import { errorMiddleware } from '@middlewares/error.middleware';
import { notFoundMiddleware } from '@middlewares/notFound.middleware';
import { moduleRouter } from '@modules/index';

export function createApp(): Application {
  const app = express();

  // ---- Security & parsing middleware ----
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser());

  // ---- HTTP request logging (routed through Winston) ----
  app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev', { stream: morganStream }));

  // ---- Static file serving for local uploads ----
  app.use('/uploads', express.static(path.resolve(process.cwd(), env.UPLOAD_PATH)));

  // ---- API documentation ----
  if (env.SWAGGER_ENABLED) {
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
  }

  // ---- Health check ----
  app.get('/health', (_req, res) => {
    res.status(200).json({ success: true, status: 'ok', uptime: process.uptime() });
  });

  // ---- Feature modules ----
  app.use(env.API_PREFIX, moduleRouter);

  // ---- 404 + centralized error handling (must be last) ----
  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}
