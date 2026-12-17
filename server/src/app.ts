import express from 'express';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { isProduction } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { healthRouter } from './modules/health/health.routes';
import { authRouter } from './modules/auth/auth.routes';
import { usersRouter } from './modules/users/users.routes';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(morgan(isProduction ? 'combined' : 'dev'));

  // ---- API routes (each module adds its router here) ----
  const api = express.Router();
  api.use('/health', healthRouter);
  api.use('/auth', authRouter);
  api.use('/users', usersRouter);
  // api.use('/medicines', medicinesRouter); // Module: medicines
  app.use('/api', api);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}