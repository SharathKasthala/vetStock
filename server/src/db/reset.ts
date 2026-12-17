/**
 * Wipes every table so migrations and seed data can be applied fresh.
 * Development only — refuses to run in production.
 */
import { sql } from 'drizzle-orm';
import { env } from '../config/env';
import { db, pool } from './client';

if (env.NODE_ENV === 'production') {
  console.error('Refusing to reset the database in production.');
  process.exit(1);
}

await db.execute(sql`drop schema if exists public cascade`);
await db.execute(sql`drop schema if exists drizzle cascade`);
await db.execute(sql`create schema public`);
console.log('Database wiped.');
await pool.end();
