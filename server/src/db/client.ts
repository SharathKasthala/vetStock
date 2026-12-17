import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { env } from '../config/env';
import * as schema from './schema/index';

// Return DATE columns as plain 'YYYY-MM-DD' strings instead of JS Date objects,
// so dates are never shifted by time zones.
pg.types.setTypeParser(1082, (value) => value);

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
});

export const db = drizzle(pool, { schema });

export type DB = typeof db;
/** A database handle inside a transaction. Services accept this so they can join one. */
export type Tx = Parameters<Parameters<DB['transaction']>[0]>[0];
