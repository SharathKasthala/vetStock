import { and, desc, eq, ilike, ne, or, sql, type SQL } from 'drizzle-orm';
import { db, type Tx } from '../../db/client';
import {
  medicines,
  medicineUnits,
  purchaseItems,
  purchases,
  supplierPaymentLinks,
  supplierPayments,
  suppliers,
} from '../../db/schema';
import type { ListSuppliersQuery } from './suppliers.validation';

/* ------------------------------------------------------------------ *
 * Money totals per supplier.
 * Amount we owe = opening balance + confirmed purchases − payments made.
 * Drafts and cancelled purchases are not counted.
 * ------------------------------------------------------------------ */

const purchaseTotals = db
  .select({
    supplierId: purchases.supplierId,
    billed: sql<string>`coalesce(sum(${purchases.total}), 0)`.as('billed'),
    /** Invoice date (YYYY-MM-DD) of the oldest purchase not fully paid. */
    oldestUnpaid: sql<
      string | null
    >`min(case when ${purchases.total} > ${purchases.paid} then ${purchases.invoiceDate} end)`.as(
      'oldest_unpaid',
    ),
    /** Unpaid amount whose due date has already passed. */
    overdue:
      sql<string>`coalesce(sum(case when ${purchases.total} > ${purchases.paid} and ${purchases.dueDate} < current_date then ${purchases.total} - ${purchases.paid} else 0 end), 0)`.as(
        'overdue',
      ),
  })
  .from(purchases)
  .where(eq(purchases.status, 'confirmed'))
  .groupBy(purchases.supplierId)
  .as('purchase_totals');

const paymentTotals = db
  .select({
    supplierId: supplierPayments.supplierId,
    paidOut: sql<string>`coalesce(sum(${supplierPayments.amount}), 0)`.as('paid_out'),
  })
  .from(supplierPayments)
  .groupBy(supplierPayments.supplierId)
  .as('supplier_payment_totals');

const owedExpr = sql<string>`(${suppliers.openingBalance} + coalesce(${purchaseTotals.billed}, 0) - coalesce(${paymentTotals.paidOut}, 0))`;
const overdueExpr = sql<string>`coalesce(${purchaseTotals.overdue}, 0)`;

/* ------------------------------ List ------------------------------ */

export async function listSuppliers(q: ListSuppliersQuery) {
  const filters: SQL[] = [];

  if (q.status === 'active') filters.push(eq(suppliers.active, true));
  if (q.status === 'inactive') filters.push(eq(suppliers.active, false));
  if (q.hasDues) filters.push(sql`${owedExpr} > 0`);
  if (q.search) {
    // Escape % and _ so they are searched literally, not as wildcards.
    const term = `%${q.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    filters.push(
      or(
        ilike(suppliers.name, term),
        ilike(suppliers.phone, term),
        ilike(suppliers.code, term),
        ilike(suppliers.gstin, term),
      )!,
    );
  }

  const rows = await db
    .select({
      id: suppliers.id,
      code: suppliers.code,
      name: suppliers.name,
      phone: suppliers.phone,
      gstin: suppliers.gstin,
      creditDays: suppliers.creditDays,
      active: suppliers.active,
      owed: owedExpr,
      overdue: overdueExpr,
      oldestUnpaid: purchaseTotals.oldestUnpaid,
      total: sql<number>`count(*) over()`.mapWith(Number),
    })
    .from(suppliers)
    .leftJoin(purchaseTotals, eq(purchaseTotals.supplierId, suppliers.id))
    .leftJoin(paymentTotals, eq(paymentTotals.supplierId, suppliers.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(suppliers.name)
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);

  const total = rows[0]?.total ?? 0;
  return { rows: rows.map(({ total: _t, ...r }) => r), total };
}

/* ----------------------------- Detail ----------------------------- */

export async function findSupplierById(id: number, financialYearStart: string) {
  const [supplier] = await db
    .select({
      id: suppliers.id,
      code: suppliers.code,
      name: suppliers.name,
      phone: suppliers.phone,
      email: suppliers.email,
      address: suppliers.address,
      gstin: suppliers.gstin,
      stateCode: suppliers.stateCode,
      creditDays: suppliers.creditDays,
      openingBalance: suppliers.openingBalance,
      active: suppliers.active,
      createdAt: suppliers.createdAt,
      owed: owedExpr,
      overdue: overdueExpr,
      oldestUnpaid: purchaseTotals.oldestUnpaid,
    })
    .from(suppliers)
    .leftJoin(purchaseTotals, eq(purchaseTotals.supplierId, suppliers.id))
    .leftJoin(paymentTotals, eq(paymentTotals.supplierId, suppliers.id))
    .where(eq(suppliers.id, id))
    .limit(1);

  if (!supplier) return undefined;

  // Bought this financial year (from 1 April), confirmed purchases only.
  const [ytd] = await db
    .select({ total: sql<string>`coalesce(sum(${purchases.total}), 0)` })
    .from(purchases)
    .where(
      and(
        eq(purchases.supplierId, id),
        eq(purchases.status, 'confirmed'),
        sql`${purchases.invoiceDate} >= ${financialYearStart}::date`,
      ),
    );

  return { ...supplier, boughtThisYear: ytd?.total ?? '0' };
}

/** Tab 1: every purchase (GRN), newest first. Drafts are included so they can be found. */
export function findPurchases(supplierId: number, limit = 200) {
  return db
    .select({
      id: purchases.id,
      grnNo: purchases.grnNo,
      supplierInvoiceNo: purchases.supplierInvoiceNo,
      invoiceDate: purchases.invoiceDate,
      receivedDate: purchases.receivedDate,
      dueDate: purchases.dueDate,
      total: purchases.total,
      paid: purchases.paid,
      pending: sql<string>`(${purchases.total} - ${purchases.paid})`,
      status: purchases.status,
    })
    .from(purchases)
    .where(eq(purchases.supplierId, supplierId))
    .orderBy(desc(purchases.invoiceDate), desc(purchases.id))
    .limit(limit);
}

/** Tab 2: every medicine line received from this supplier (confirmed purchases), newest first. */
export function findItemsReceived(supplierId: number, limit = 200) {
  return db
    .select({
      purchaseId: purchases.id,
      grnNo: purchases.grnNo,
      receivedDate: purchases.receivedDate,
      medicineName: medicines.name,
      batchNo: purchaseItems.batchNo,
      expiryDate: purchaseItems.expiryDate,
      unitName: medicineUnits.unitName,
      qty: purchaseItems.qty,
      freeQty: purchaseItems.freeQty,
      rate: purchaseItems.rate,
      amount: purchaseItems.amount,
    })
    .from(purchaseItems)
    .innerJoin(purchases, eq(purchases.id, purchaseItems.purchaseId))
    .innerJoin(medicines, eq(medicines.id, purchaseItems.medicineId))
    .innerJoin(medicineUnits, eq(medicineUnits.id, purchaseItems.unitId))
    .where(and(eq(purchases.supplierId, supplierId), eq(purchases.status, 'confirmed')))
    .orderBy(desc(purchases.receivedDate), purchaseItems.id)
    .limit(limit);
}

/** Tab 3: every payment made, with the GRNs it cleared, newest first. */
export function findPaymentsMade(supplierId: number, limit = 200) {
  return db
    .select({
      id: supplierPayments.id,
      paidOn: supplierPayments.paidOn,
      mode: supplierPayments.mode,
      reference: supplierPayments.reference,
      amount: supplierPayments.amount,
      grnNos: sql<string>`coalesce(string_agg(${purchases.grnNo}, ', '), '')`,
    })
    .from(supplierPayments)
    .leftJoin(supplierPaymentLinks, eq(supplierPaymentLinks.paymentId, supplierPayments.id))
    .leftJoin(purchases, eq(purchases.id, supplierPaymentLinks.purchaseId))
    .where(eq(supplierPayments.supplierId, supplierId))
    .groupBy(supplierPayments.id)
    .orderBy(desc(supplierPayments.paidOn), desc(supplierPayments.id))
    .limit(limit);
}

/* ----------------------------- Writes ----------------------------- */

/** True if another supplier already has this phone number. */
export async function phoneExists(phone: string, excludeId?: number): Promise<boolean> {
  const [row] = await db
    .select({ id: suppliers.id })
    .from(suppliers)
    .where(
      excludeId
        ? and(eq(suppliers.phone, phone), ne(suppliers.id, excludeId))
        : eq(suppliers.phone, phone),
    )
    .limit(1);
  return Boolean(row);
}

export type SupplierRow = typeof suppliers.$inferInsert;

/** Inserts the supplier, then sets its code from its id: SUP-0001, SUP-0002… */
export async function insertSupplier(tx: Tx, values: SupplierRow): Promise<number> {
  const [row] = await tx.insert(suppliers).values(values).returning({ id: suppliers.id });
  await tx
    .update(suppliers)
    .set({ code: sql`'SUP-' || lpad(${row.id}::text, 4, '0')` })
    .where(eq(suppliers.id, row.id));
  return row.id;
}

export async function updateSupplier(id: number, values: Partial<SupplierRow>) {
  const [row] = await db
    .update(suppliers)
    .set(values)
    .where(eq(suppliers.id, id))
    .returning({ id: suppliers.id });
  return row;
}

export async function setSupplierActive(id: number, active: boolean) {
  const [row] = await db
    .update(suppliers)
    .set({ active })
    .where(eq(suppliers.id, id))
    .returning({ id: suppliers.id, active: suppliers.active });
  return row;
}