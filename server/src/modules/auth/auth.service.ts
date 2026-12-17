import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { users } from '../../db/schema';
import { ApiError } from '../../utils/apiError';
import type { AuthUser } from '../../middleware/auth';
import type { LoginInput } from './auth.validation';

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

/**
 * Failed attempts per username, kept in memory.
 * Resets if the server restarts, which is acceptable for the prototype.
 */
const failedAttempts = new Map<string, { count: number; lockedUntil: number }>();

/** Used when the username doesn't exist, so the response takes the same time either way. */
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

function checkLocked(username: string) {
  const entry = failedAttempts.get(username);
  if (entry && entry.lockedUntil > Date.now()) {
    const minutesLeft = Math.ceil((entry.lockedUntil - Date.now()) / 60_000);
    throw new ApiError(
      429,
      'LOGIN_LOCKED',
      `Too many wrong attempts. Try again in ${minutesLeft} minute${minutesLeft === 1 ? '' : 's'}`,
    );
  }
}

function recordFailure(username: string) {
  const entry = failedAttempts.get(username) ?? { count: 0, lockedUntil: 0 };
  entry.count += 1;
  if (entry.count >= MAX_ATTEMPTS) {
    entry.count = 0;
    entry.lockedUntil = Date.now() + LOCK_MINUTES * 60_000;
  }
  failedAttempts.set(username, entry);
}

/** Returns the user if the username and password are correct and the account is active. */
export async function login(input: LoginInput): Promise<AuthUser> {
  checkLocked(input.username);

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.username, input.username))
    .limit(1);

  const passwordOk = await bcrypt.compare(input.password, user?.passwordHash ?? DUMMY_HASH);

  if (!user || !passwordOk) {
    recordFailure(input.username);
    // Same message for a wrong username or a wrong password, so usernames can't be guessed.
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect username or password');
  }

  if (!user.active) {
    throw new ApiError(403, 'ACCOUNT_INACTIVE', 'Your account is not active. Please contact the owner');
  }

  failedAttempts.delete(input.username);
  return { id: user.id, name: user.name, username: user.username, role: user.role };
}