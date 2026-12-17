import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';

/**
 * Validates the request against Zod schemas before it reaches the controller.
 * On failure the ZodError goes to the error handler (400 VALIDATION_ERROR).
 *
 * - body and params: replaced with the parsed (cleaned) values.
 * - query: Express 5 makes req.query read-only, so the parsed copy is put in res.locals.query.
 */
export const validate =
  (schemas: { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny }): RequestHandler =>
  (req, res, next) => {
    if (schemas.body) req.body = schemas.body.parse(req.body);
    if (schemas.params) req.params = schemas.params.parse(req.params);
    if (schemas.query) res.locals.query = schemas.query.parse(req.query);
    next();
  };
