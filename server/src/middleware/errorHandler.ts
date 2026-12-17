import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { ApiError } from '../utils/apiError';
import { isProduction } from '../config/env';

/**
 * Every error response has the same shape:
 * { error: { code: string, message: string, details?: unknown } }
 */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
};

/** PostgreSQL error codes we can explain to the user. */
const pgErrors: Record<string, { status: number; code: string; message: string }> = {
  '23503': {
    status: 400,
    code: 'INVALID_REFERENCE',
    message: 'A selected item does not exist (it may have been removed)',
  },
  '23505': {
    status: 409,
    code: 'DUPLICATE',
    message: 'This value is already used. Please choose a different one',
  },
  '23514': {
    status: 400,
    code: 'RULE_VIOLATION',
    message: 'This change breaks a data rule (for example, stock would go below zero)',
  },
  '22003': { status: 400, code: 'VALUE_TOO_LARGE', message: 'A number is too large' },
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ApiError) {
    res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Some fields are invalid',
        // Each problem with its exact field path, e.g. { path: 'units.1.baseQty', message: '...' },
        // so the form can show the message next to the right input.
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
    return;
  }

  // Malformed JSON body (thrown by express.json()).
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({
      error: { code: 'INVALID_JSON', message: 'The request body is not valid JSON' },
    });
    return;
  }

  // Known PostgreSQL errors -> clear 4xx responses instead of a 500.
  const pgError = pgErrors[err?.code as string];
  if (pgError) {
    res.status(pgError.status).json({
      error: {
        code: pgError.code,
        message: pgError.message,
        details: isProduction ? undefined : err?.detail,
      },
    });
    return;
  }

  console.error(err);
  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on the server',
      details: isProduction ? undefined : String(err?.message ?? err),
    },
  });
};