import { pgEnum } from 'drizzle-orm/pg-core';

export const userRole = pgEnum('user_role', ['owner', 'billing']);

export const customerType = pgEnum('customer_type', ['retail', 'wholesale']);

export const saleType = pgEnum('sale_type', ['retail', 'wholesale']);

export const batchStatus = pgEnum('batch_status', ['active', 'blocked', 'expired', 'exhausted']);

export const stockMovementType = pgEnum('stock_movement_type', [
  'opening',
  'purchase',
  'sale',
  'sale_return',
  'purchase_return',
  'damage',
  'expiry',
  'adjustment',
]);

export const purchaseStatus = pgEnum('purchase_status', ['draft', 'confirmed', 'cancelled']);

export const saleStatus = pgEnum('sale_status', ['unpaid', 'part_paid', 'paid', 'cancelled']);

export const paymentMode = pgEnum('payment_mode', ['cash', 'upi', 'card', 'bank_transfer']);

export const documentType = pgEnum('document_type', ['invoice', 'grn']);
