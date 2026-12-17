import { and, asc, count, eq, ne } from 'drizzle-orm';
import { db } from '../../db/client';
import { users } from '../../db/schema';
import type { UserRole } from '../../utils/auth';

/** Columns safe to send to the frontend. */
const publicColumns = {
  id: users.id,
  name: users.name,
  username: users.username,
  role: users.role,
  active: users.active,
  createdAt: users.createdAt,
};

export type PublicUser = {
  id: number;
  name: string;
  username: string;
  role: UserRole;
  active: boolean;
  createdAt: Date;
};

export function listUsers(): Promise<PublicUser[]> {
  return db.select(publicColumns).from(users).orderBy(asc(users.name));
}

export async function findUserById(id: number): Promise<PublicUser | undefined> {
  const [user] = await db.select(publicColumns).from(users).where(eq(users.id, id)).limit(1);
  return user;
}

export async function usernameExists(username: string): Promise<boolean> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);
  return Boolean(row);
}

/** Active owners other than the given user (used to stop removing the last owner). */
export async function countOtherActiveOwners(excludeUserId: number): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(users)
    .where(and(eq(users.role, 'owner'), eq(users.active, true), ne(users.id, excludeUserId)));
  return row?.total ?? 0;
}

export async function insertUser(values: {
  name: string;
  username: string;
  passwordHash: string;
  role: UserRole;
}): Promise<PublicUser> {
  const [user] = await db.insert(users).values(values).returning(publicColumns);
  return user;
}

export async function updateUser(
  id: number,
  values: Partial<{ name: string; role: UserRole; active: boolean; passwordHash: string }>,
): Promise<PublicUser | undefined> {
  const [user] = await db.update(users).set(values).where(eq(users.id, id)).returning(publicColumns);
  return user;
}