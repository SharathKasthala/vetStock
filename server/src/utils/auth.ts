import jwt from 'jsonwebtoken';
import type { Response } from 'express';
import { env, isProduction } from '../config/env';
import { userRole } from '../db/schema';

export type UserRole = (typeof userRole.enumValues)[number];

/** Name of the cookie that holds the login token. */
export const AUTH_COOKIE = 'vetstock_token';

const TOKEN_LIFETIME_DAYS = 30;
const TOKEN_LIFETIME_MS = TOKEN_LIFETIME_DAYS * 24 * 60 * 60 * 1000;

/** A token older than this gets a fresh one on the next request (keeps active users logged in). */
export const RENEW_AFTER_MS = 24 * 60 * 60 * 1000;

export type TokenData = {
  userId: number;
  role: UserRole;
  /** When the token was issued, in milliseconds. */
  issuedAt: number;
};

/** Signs a token holding the user's id and role. */
export function createToken(user: { id: number; role: UserRole }): string {
  return jwt.sign({ role: user.role }, env.JWT_SECRET, {
    subject: String(user.id),
    expiresIn: `${TOKEN_LIFETIME_DAYS}d`,
    algorithm: 'HS256',
  });
}

/** Returns the token's data if the signature is valid and not expired, otherwise null. */
export function verifyToken(token: string): TokenData | null {
  try {
    const payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof payload === 'string') return null;

    const userId = Number(payload.sub);
    const role = payload.role as UserRole;
    if (!Number.isInteger(userId) || !userRole.enumValues.includes(role)) return null;

    return { userId, role, issuedAt: (payload.iat ?? 0) * 1000 };
  } catch {
    return null;
  }
}

/** Puts the token in a cookie the browser sends automatically but JavaScript cannot read. */
export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: TOKEN_LIFETIME_MS,
  });
}

/** Removes the login cookie (logout). */
export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
  });
}