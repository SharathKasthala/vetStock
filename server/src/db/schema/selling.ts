import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { createdById, money, percent, qty, timestamps } from './common';
import { paymentMode, saleStatus, saleType } from './enums';
import { medicines, medicineUnits } from './products';
import { customers } from './parties';
import { batches } from './stock';
import { users } from './setup';

/** One sales invoice. customerId null = walk-in customer. */
export const sales = pgTable(
  'sales',
  {
    id: serial('id').primaryKey(),
    invoiceNo: varchar('invoice_no', { length: 30 }).notNull().unique(),
    saleDate: timestamp('sale_date', { withTimezone: true }).notNull().defaultNow(),
    customerId: integer('customer_id').references(() => customers.id),
    /** Name / phone typed for a walk-in sale (optional). */
    walkInName: varchar('walk_in_name', { length: 120 }),
    walkInPhone: varchar('walk_in_phone', { length: 30 }),
    saleType: saleType('sale_type').notNull(),
    isInterstate: boolean('is_interstate').notNull().default(false),
    gross: money('gross').notNull().default('0'),
    discount: money('discount').notNull().default('0'),
    taxable: money('taxable').notNull().default('0'),
    cgst: money('cgst').notNull().default('0'),
    sgst: money('sgst').notNull().default('0'),
    igst: money('igst').notNull().default('0'),
    roundOff: money('round_off').notNull().default('0'),
    total: money('total').notNull().default('0'),
    paid: money('paid').notNull().default('0'),
    status: saleStatus('status').notNull().default('unpaid'),
    notes: text('notes'),
    createdBy: createdById().references(() => users.id),
    ...timestamps,
  },
  (t) => [index('sales_customer_idx').on(t.customerId), index('sales_date_idx').on(t.saleDate)],
);

export const saleItems = pgTable(
  'sale_items',
  {
    id: serial('id').primaryKey(),
    saleId: integer('sale_id')
      .notNull()
      .references(() => sales.id, { onDelete: 'cascade' }),
    medicineId: integer('medicine_id')
      .notNull()
      .references(() => medicines.id),
    unitId: integer('unit_id')
      .notNull()
      .references(() => medicineUnits.id),
    /** Quantity in the selling unit, e.g. 2 (strips). */
    qty: qty('qty').notNull(),
    /** Same quantity in base units, e.g. 20 (tablets). */
    baseQty: qty('base_qty').notNull(),
    rate: money('rate').notNull(),
    mrp: money('mrp'),
    discountPct: percent('discount_pct').notNull().default('0'),
    gstRate: percent('gst_rate').notNull().default('0'),
    taxable: money('taxable').notNull(),
    tax: money('tax').notNull(),
    amount: money('amount').notNull(),
  },
  (t) => [
    index('sale_items_sale_idx').on(t.saleId),
    check('sale_items_qty_positive', sql`${t.qty} > 0`),
  ],
);

/** Which batches each sale line was taken from (FEFO allocation). */
export const saleItemBatches = pgTable(
  'sale_item_batches',
  {
    id: serial('id').primaryKey(),
    saleItemId: integer('sale_item_id')
      .notNull()
      .references(() => saleItems.id, { onDelete: 'cascade' }),
    batchId: integer('batch_id')
      .notNull()
      .references(() => batches.id),
    baseQty: qty('base_qty').notNull(),
  },
  (t) => [
    index('sale_item_batches_item_idx').on(t.saleItemId),
    index('sale_item_batches_batch_idx').on(t.batchId),
  ],
);

export const customerPayments = pgTable(
  'customer_payments',
  {
    id: serial('id').primaryKey(),
    customerId: integer('customer_id').references(() => customers.id),
    paidOn: date('paid_on').notNull(),
    mode: paymentMode('mode').notNull(),
    reference: varchar('reference', { length: 80 }),
    amount: money('amount').notNull(),
    notes: text('notes'),
    createdBy: createdById().references(() => users.id),
    ...timestamps,
  },
  (t) => [
    index('customer_payments_customer_idx').on(t.customerId),
    check('customer_payments_amount_positive', sql`${t.amount} > 0`),
  ],
);

/** Which sales a customer payment cleared, and how much of each. */
export const customerPaymentLinks = pgTable(
  'customer_payment_links',
  {
    paymentId: integer('payment_id')
      .notNull()
      .references(() => customerPayments.id, { onDelete: 'cascade' }),
    saleId: integer('sale_id')
      .notNull()
      .references(() => sales.id),
    amount: money('amount').notNull(),
  },
  (t) => [primaryKey({ columns: [t.paymentId, t.saleId] })],
);
