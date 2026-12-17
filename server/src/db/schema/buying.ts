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
  varchar,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { createdById, money, percent, qty, timestamps } from './common';
import { paymentMode, purchaseStatus } from './enums';
import { medicines, medicineUnits } from './products';
import { suppliers } from './parties';
import { users } from './setup';

/** One supplier invoice received (Goods Receipt Note). */
export const purchases = pgTable(
  'purchases',
  {
    id: serial('id').primaryKey(),
    grnNo: varchar('grn_no', { length: 30 }).notNull().unique(),
    supplierId: integer('supplier_id')
      .notNull()
      .references(() => suppliers.id),
    supplierInvoiceNo: varchar('supplier_invoice_no', { length: 60 }).notNull(),
    invoiceDate: date('invoice_date').notNull(),
    receivedDate: date('received_date').notNull(),
    isInterstate: boolean('is_interstate').notNull().default(false),
    status: purchaseStatus('status').notNull().default('draft'),
    gross: money('gross').notNull().default('0'),
    discount: money('discount').notNull().default('0'),
    taxable: money('taxable').notNull().default('0'),
    cgst: money('cgst').notNull().default('0'),
    sgst: money('sgst').notNull().default('0'),
    igst: money('igst').notNull().default('0'),
    roundOff: money('round_off').notNull().default('0'),
    total: money('total').notNull().default('0'),
    paid: money('paid').notNull().default('0'),
    dueDate: date('due_date'),
    notes: text('notes'),
    createdBy: createdById().references(() => users.id),
    ...timestamps,
  },
  (t) => [index('purchases_supplier_idx').on(t.supplierId)],
);

/** Lines on a purchase. Confirming the purchase creates one batch per line. */
export const purchaseItems = pgTable(
  'purchase_items',
  {
    id: serial('id').primaryKey(),
    purchaseId: integer('purchase_id')
      .notNull()
      .references(() => purchases.id, { onDelete: 'cascade' }),
    medicineId: integer('medicine_id')
      .notNull()
      .references(() => medicines.id),
    unitId: integer('unit_id')
      .notNull()
      .references(() => medicineUnits.id),
    batchNo: varchar('batch_no', { length: 40 }).notNull(),
    mfgDate: date('mfg_date'),
    expiryDate: date('expiry_date').notNull(),
    qty: qty('qty').notNull(),
    freeQty: qty('free_qty').notNull().default('0'),
    /** (qty + freeQty) converted to base units. */
    baseQty: qty('base_qty').notNull(),
    rate: money('rate').notNull(),
    /** MRP per selling unit as printed on the pack. */
    mrp: money('mrp'),
    mrpUnitId: integer('mrp_unit_id').references(() => medicineUnits.id),
    discountPct: percent('discount_pct').notNull().default('0'),
    gstRate: percent('gst_rate').notNull().default('0'),
    taxable: money('taxable').notNull(),
    tax: money('tax').notNull(),
    amount: money('amount').notNull(),
    ...timestamps,
  },
  (t) => [
    index('purchase_items_purchase_idx').on(t.purchaseId),
    check('purchase_items_qty_positive', sql`${t.qty} > 0`),
  ],
);

export const supplierPayments = pgTable(
  'supplier_payments',
  {
    id: serial('id').primaryKey(),
    supplierId: integer('supplier_id')
      .notNull()
      .references(() => suppliers.id),
    paidOn: date('paid_on').notNull(),
    mode: paymentMode('mode').notNull(),
    reference: varchar('reference', { length: 80 }),
    amount: money('amount').notNull(),
    notes: text('notes'),
    createdBy: createdById().references(() => users.id),
    ...timestamps,
  },
  (t) => [
    index('supplier_payments_supplier_idx').on(t.supplierId),
    check('supplier_payments_amount_positive', sql`${t.amount} > 0`),
  ],
);

/** Which purchases a supplier payment cleared, and how much of each. */
export const supplierPaymentLinks = pgTable(
  'supplier_payment_links',
  {
    paymentId: integer('payment_id')
      .notNull()
      .references(() => supplierPayments.id, { onDelete: 'cascade' }),
    purchaseId: integer('purchase_id')
      .notNull()
      .references(() => purchases.id),
    amount: money('amount').notNull(),
  },
  (t) => [primaryKey({ columns: [t.paymentId, t.purchaseId] })],
);
