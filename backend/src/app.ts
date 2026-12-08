import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import authRoutes from './routes/auth.routes';
import adminRoutes from './routes/admin.routes';
import activationRoutes from './routes/activation.routes';
import operationsRoutes from './routes/operations.routes';
import { errorHandler } from './middleware/error.middleware';

export function createApp() {
  const app = express();

  const allowedOrigins = new Set(
    [env.FRONTEND_URL, ...env.CORS_ORIGINS.split(',')]
      .map((s) => s.trim().replace(/\/$/, ''))
      .filter(Boolean)
  );
  const allowVercelPreviews = env.CORS_ALLOW_VERCEL_PREVIEWS.toLowerCase() === 'true';

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/$/, '');
        if (
          allowedOrigins.has(normalized) ||
          (allowVercelPreviews && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized))
        ) {
          return callback(null, true);
        }
        return callback(new Error(`CORS blocked origin: ${origin}`));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/v1/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'po-pulse-backend',
      version: '0.1.0',
      timestamp_utc: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/activation-codes', activationRoutes);
  app.use('/api/v1', operationsRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Requested endpoint does not exist.',
      },
    });
  });

  app.use(errorHandler);

  return app;
}

