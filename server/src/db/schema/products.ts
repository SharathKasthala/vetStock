import {
  boolean,
  check,
  integer,
  pgTable,
  serial,
  text,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { createdById, money, percent, qty, timestamps } from './common';
import { users } from './setup';

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 80 }).notNull().unique(),
  ...timestamps,
});

export const manufacturers = pgTable('manufacturers', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 120 }).notNull().unique(),
  ...timestamps,
});

/** Product master. Stock is always counted in `baseUnit` (tablet, ml, g, vial...). */
export const medicines = pgTable('medicines', {
  id: serial('id').primaryKey(),
  code: varchar('code', { length: 30 }).notNull().unique(),
  name: varchar('name', { length: 160 }).notNull(),
  categoryId: integer('category_id').references(() => categories.id),
  manufacturerId: integer('manufacturer_id').references(() => manufacturers.id),
  description: text('description'),
  hsn: varchar('hsn', { length: 10 }),
  gstRate: percent('gst_rate').notNull().default('0'),
  baseUnit: varchar('base_unit', { length: 20 }).notNull(),
  canSplit: boolean('can_split').notNull().default(true),
  /** Minimum stock in base units; below this the medicine shows as "Low". */
  minStock: qty('min_stock').notNull().default('0'),
  active: boolean('active').notNull().default(true),
  createdBy: createdById().references(() => users.id),
  ...timestamps,
});

/**
 * Packaging levels for a medicine, e.g. Strip = 10 tablets, Box = 100 tablets.
 * Prices are per this unit.
 */
export const medicineUnits = pgTable(
  'medicine_units',
  {
    id: serial('id').primaryKey(),
    medicineId: integer('medicine_id')
      .notNull()
      .references(() => medicines.id, { onDelete: 'cascade' }),
    unitName: varchar('unit_name', { length: 20 }).notNull(),
    /** How many base units one of this unit holds. */
    baseQty: qty('base_qty').notNull(),
    canSell: boolean('can_sell').notNull().default(true),
    canPurchase: boolean('can_purchase').notNull().default(true),
    retailPrice: money('retail_price'),
    wholesalePrice: money('wholesale_price'),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('medicine_units_medicine_unit_uq').on(t.medicineId, t.unitName),
    check('medicine_units_base_qty_positive', sql`${t.baseQty} > 0`),
  ],
);
