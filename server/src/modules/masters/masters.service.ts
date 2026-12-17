import { asc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/client';
import { categories, manufacturers } from '../../db/schema';
import { ApiError } from '../../utils/apiError';

/**
 * Categories and manufacturers are simple name lists used in dropdowns.
 * Both tables have the same shape, so one set of helpers serves both.
 */
const tables = { categories, manufacturers } as const;
export type MasterKind = keyof typeof tables;

const labels: Record<MasterKind, string> = {
  categories: 'Category',
  manufacturers: 'Manufacturer',
};

export function listMasters(kind: MasterKind) {
  const table = tables[kind];
  return db.select({ id: table.id, name: table.name }).from(table).orderBy(asc(table.name));
}

export async function createMaster(kind: MasterKind, name: string) {
  const table = tables[kind];

  // Case-insensitive duplicate check: "Injectables" and "injectables" are the same.
  const [existing] = await db
    .select({ id: table.id })
    .from(table)
    .where(eq(sql`lower(${table.name})`, name.toLowerCase()))
    .limit(1);

  if (existing) {
    throw ApiError.conflict('DUPLICATE_NAME', `${labels[kind]} "${name}" already exists`);
  }

  const [row] = await db
    .insert(table)
    .values({ name })
    .returning({ id: table.id, name: table.name });
  return row;
}