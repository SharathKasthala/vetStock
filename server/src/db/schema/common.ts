import { integer, numeric, timestamp } from 'drizzle-orm/pg-core';

/**
 * Shared column helpers.
 *
 * Money and quantities use NUMERIC (exact decimals). Drizzle returns them as strings,
 * which is intentional: never convert money to JavaScript floating-point numbers.
 */
export const money = (name: string) => numeric(name, { precision: 14, scale: 2 });

/** Quantities in base units. 3 decimals allows loose sale by kg / litre. */
export const qty = (name: string) => numeric(name, { precision: 14, scale: 3 });

/** Percentages such as GST % or discount %. */
export const percent = (name: string) => numeric(name, { precision: 5, scale: 2 });

export const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** Plain integer id column; the foreign key to users is added in each table. */
export const createdById = () => integer('created_by');
