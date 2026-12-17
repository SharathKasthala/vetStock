import {
  bigserial,
  check,
  date,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { createdById, money, qty, timestamps } from './common';
import { batchStatus, stockMovementType } from './enums';
import { medicines, medicineUnits } from './products';
import { purchaseItems } from './buying';
import { users } from './setup';

/**
 * One lot of a medicine. `qtyAvailable` is a running total kept for speed;
 * it must always equal the sum of this batch's stock movements.
 */
export const batches = pgTable(
  'batches',
  {
    id: serial('id').primaryKey(),
    medicineId: integer('medicine_id')
      .notNull()
      .references(() => medicines.id),
    /** Null for opening stock entered at go-live. */
    purchaseItemId: integer('purchase_item_id').references(() => purchaseItems.id),
    batchNo: varchar('batch_no', { length: 40 }).notNull(),
    mfgDate: date('mfg_date'),
    expiryDate: date('expiry_date').notNull(),
    /** MRP per selling unit (mrpUnitId), as printed on the pack. */
    mrp: money('mrp'),
    mrpUnitId: integer('mrp_unit_id').references(() => medicineUnits.id),
    costPerBase: money('cost_per_base').notNull().default('0'),
    qtyReceived: qty('qty_received').notNull(),
    qtyAvailable: qty('qty_available').notNull(),
    status: batchStatus('status').notNull().default('active'),
    createdBy: createdById().references(() => users.id),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('batches_medicine_batch_uq').on(t.medicineId, t.batchNo),
    index('batches_fefo_idx').on(t.medicineId, t.status, t.expiryDate),
    check('batches_qty_available_not_negative', sql`${t.qtyAvailable} >= 0`),
  ],
);

/** Every change to stock. Rows are never edited or deleted; mistakes are reversed. */
export const stockMovements = pgTable(
  'stock_movements',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    batchId: integer('batch_id')
      .notNull()
      .references(() => batches.id),
    medicineId: integer('medicine_id')
      .notNull()
      .references(() => medicines.id),
    type: stockMovementType('type').notNull(),
    /** Positive adds stock, negative removes it. Base units. */
    qtyChange: qty('qty_change').notNull(),
    /** Source document, e.g. ('sale', 42) or ('purchase', 7). */
    refType: varchar('ref_type', { length: 30 }),
    refId: integer('ref_id'),
    note: text('note'),
    createdBy: createdById().references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('stock_movements_batch_idx').on(t.batchId),
    index('stock_movements_medicine_idx').on(t.medicineId),
    index('stock_movements_ref_idx').on(t.refType, t.refId),
    check('stock_movements_qty_not_zero', sql`${t.qtyChange} <> 0`),
  ],
);
