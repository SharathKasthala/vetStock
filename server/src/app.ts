import express from 'express';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { isProduction } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { healthRouter } from './modules/health/health.routes';
import { authRouter } from './modules/auth/auth.routes';
import { usersRouter } from './modules/users/users.routes';
import { mastersRouter } from './modules/masters/masters.routes';
import { medicinesRouter } from './modules/medicines/medicines.routes';
import { customersRouter } from './modules/customers/customers.routes';
import { suppliersRouter } from './modules/suppliers/suppliers.routes';
import { purchasesRouter } from './modules/purchases/purchases.routes';
import { inventoryRouter } from './modules/inventory/inventory.routes';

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
  api.use('/masters', mastersRouter);
  api.use('/medicines', medicinesRouter);
  api.use('/customers', customersRouter);
  api.use('/suppliers', suppliersRouter);
  api.use('/purchases', purchasesRouter);
  api.use('/inventory', inventoryRouter);
  app.use('/api', api);

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}