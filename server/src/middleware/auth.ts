import type { RequestHandler } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/client';
import { users } from '../db/schema';
import { ApiError } from '../utils/apiError';
import {
  AUTH_COOKIE,
  RENEW_AFTER_MS,
  clearAuthCookie,
  createToken,
  setAuthCookie,
  verifyToken,
  type UserRole,
} from '../utils/auth';

/** The logged-in user, available as req.user after requireAuth. */
export type AuthUser = {
  id: number;
  name: string;
  username: string;
  role: UserRole;
};

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

/**
 * Allows the request only for a logged-in, active user.
 * The role is read fresh from the database, so role changes and
 * deactivation take effect immediately.
 */
export const requireAuth: RequestHandler = async (req, res, next) => {
  const token: string | undefined = req.cookies?.[AUTH_COOKIE];
  if (!token) throw ApiError.unauthorized();

  const tokenData = verifyToken(token);
  if (!tokenData) {
    clearAuthCookie(res);
    throw ApiError.unauthorized('Your login has expired. Please log in again');
  }

  const [user] = await db
    .select({
      id: users.id,
      name: users.name,
      username: users.username,
      role: users.role,
      active: users.active,
    })
    .from(users)
    .where(eq(users.id, tokenData.userId))
    .limit(1);

  if (!user || !user.active) {
    clearAuthCookie(res);
    throw ApiError.unauthorized('Your account is not active. Please contact the owner');
  }

  // Keep active users logged in: issue a fresh 30-day token once a day.
  if (Date.now() - tokenData.issuedAt > RENEW_AFTER_MS) {
    setAuthCookie(res, createToken(user));
  }

  req.user = { id: user.id, name: user.name, username: user.username, role: user.role };
  next();
};

/**
 * Allows the request only for the given roles. Use after requireAuth.
 * Example: router.post('/', requireAuth, requireRole('owner'), handler)
 */
export const requireRole =
  (...roles: UserRole[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) throw ApiError.unauthorized();
    if (!roles.includes(req.user.role)) throw ApiError.forbidden();
    next();
  };