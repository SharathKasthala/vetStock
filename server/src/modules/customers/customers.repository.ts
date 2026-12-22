import { and, desc, eq, ilike, ne, or, sql, type SQL } from 'drizzle-orm';
import { db, type Tx } from '../../db/client';
import {
  batches,
  customerPaymentLinks,
  customerPayments,
  customers,
  medicines,
  medicineUnits,
  saleItemBatches,
  saleItems,
  sales,
} from '../../db/schema';
import type { ListCustomersQuery } from './customers.validation';

/* ------------------------------------------------------------------ *
 * Money totals per customer, used by the list and the detail page.
 * Amount pending = opening balance + all bills − all payments received.
 * ------------------------------------------------------------------ */

/** Per customer: total billed and the date (YYYY-MM-DD) of the oldest bill not fully paid. */
const salesTotals = db
  .select({
    customerId: sales.customerId,
    billed: sql<string>`coalesce(sum(${sales.total}), 0)`.as('billed'),
    oldestUnpaid: sql<
      string | null
    >`min(case when ${sales.total} > ${sales.paid} then ${sales.saleDate} end)::date`.as(
      'oldest_unpaid',
    ),
  })
  .from(sales)
  .where(ne(sales.status, 'cancelled'))
  .groupBy(sales.customerId)
  .as('sales_totals');

/** Per customer: total money received. */
const paymentTotals = db
  .select({
    customerId: customerPayments.customerId,
    received: sql<string>`coalesce(sum(${customerPayments.amount}), 0)`.as('received'),
  })
  .from(customerPayments)
  .groupBy(customerPayments.customerId)
  .as('payment_totals');

const pendingExpr = sql<string>`(${customers.openingBalance} + coalesce(${salesTotals.billed}, 0) - coalesce(${paymentTotals.received}, 0))`;

/* ------------------------------ List ------------------------------ */

export async function listCustomers(q: ListCustomersQuery) {
  const filters: SQL[] = [];

  if (q.status === 'active') filters.push(eq(customers.active, true));
  if (q.status === 'inactive') filters.push(eq(customers.active, false));
  if (q.type !== 'all') filters.push(eq(customers.type, q.type));
  if (q.hasDues) filters.push(sql`${pendingExpr} > 0`);
  if (q.search) {
    // Escape % and _ so they are searched literally, not as wildcards.
    const term = `%${q.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    filters.push(
      or(
        ilike(customers.name, term),
        ilike(customers.phone, term),
        ilike(customers.code, term),
        ilike(customers.address, term),
      )!,
    );
  }

  const rows = await db
    .select({
      id: customers.id,
      code: customers.code,
      name: customers.name,
      type: customers.type,
      phone: customers.phone,
      address: customers.address,
      creditLimit: customers.creditLimit,
      active: customers.active,
      pending: pendingExpr,
      oldestUnpaid: salesTotals.oldestUnpaid,
      /** Total matching rows (same filters, ignoring the page). */
      total: sql<number>`count(*) over()`.mapWith(Number),
    })
    .from(customers)
    .leftJoin(salesTotals, eq(salesTotals.customerId, customers.id))
    .leftJoin(paymentTotals, eq(paymentTotals.customerId, customers.id))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(customers.name)
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);

  const total = rows[0]?.total ?? 0;
  return { rows: rows.map(({ total: _t, ...r }) => r), total };
}

/* ----------------------------- Detail ----------------------------- */

export async function findCustomerById(id: number, financialYearStart: string) {
  const [customer] = await db
    .select({
      id: customers.id,
      code: customers.code,
      name: customers.name,
      type: customers.type,
      phone: customers.phone,
      altContact: customers.altContact,
      address: customers.address,
      gstin: customers.gstin,
      stateCode: customers.stateCode,
      drugLicenceNo: customers.drugLicenceNo,
      creditLimit: customers.creditLimit,
      openingBalance: customers.openingBalance,
      active: customers.active,
      createdAt: customers.createdAt,
      pending: pendingExpr,
      oldestUnpaid: salesTotals.oldestUnpaid,
    })
    .from(customers)
    .leftJoin(salesTotals, eq(salesTotals.customerId, customers.id))
    .leftJoin(paymentTotals, eq(paymentTotals.customerId, customers.id))
    .where(eq(customers.id, id))
    .limit(1);

  if (!customer) return undefined;

  // Bought this financial year (from 1 April).
  const [ytd] = await db
    .select({ total: sql<string>`coalesce(sum(${sales.total}), 0)` })
    .from(sales)
    .where(
      and(
        eq(sales.customerId, id),
        ne(sales.status, 'cancelled'),
        sql`${sales.saleDate} >= ${financialYearStart}::date`,
      ),
    );

  return { ...customer, boughtThisYear: ytd?.total ?? '0' };
}

/** Tab 1: every medicine line the customer bought, newest first. */
export function findItemsBought(customerId: number, limit = 200) {
  return db
    .select({
      saleId: sales.id,
      saleDate: sales.saleDate,
      invoiceNo: sales.invoiceNo,
      medicineName: medicines.name,
      unitName: medicineUnits.unitName,
      qty: saleItems.qty,
      rate: saleItems.rate,
      amount: saleItems.amount,
      batchNos: sql<string>`coalesce(string_agg(distinct ${batches.batchNo}, ', '), '')`,
    })
    .from(saleItems)
    .innerJoin(sales, eq(sales.id, saleItems.saleId))
    .innerJoin(medicines, eq(medicines.id, saleItems.medicineId))
    .innerJoin(medicineUnits, eq(medicineUnits.id, saleItems.unitId))
    .leftJoin(saleItemBatches, eq(saleItemBatches.saleItemId, saleItems.id))
    .leftJoin(batches, eq(batches.id, saleItemBatches.batchId))
    .where(and(eq(sales.customerId, customerId), ne(sales.status, 'cancelled')))
    .groupBy(saleItems.id, sales.id, medicines.name, medicineUnits.unitName)
    .orderBy(desc(sales.saleDate), saleItems.id)
    .limit(limit);
}

/** Tab 2: every bill with how much is paid and still pending, newest first. */
export function findBills(customerId: number, limit = 200) {
  return db
    .select({
      id: sales.id,
      invoiceNo: sales.invoiceNo,
      saleDate: sales.saleDate,
      saleType: sales.saleType,
      total: sales.total,
      paid: sales.paid,
      pending: sql<string>`(${sales.total} - ${sales.paid})`,
      status: sales.status,
    })
    .from(sales)
    .where(eq(sales.customerId, customerId))
    .orderBy(desc(sales.saleDate))
    .limit(limit);
}

/** Tab 3: every payment received, with the invoices it cleared, newest first. */
export function findPayments(customerId: number, limit = 200) {
  return db
    .select({
      id: customerPayments.id,
      paidOn: customerPayments.paidOn,
      mode: customerPayments.mode,
      reference: customerPayments.reference,
      amount: customerPayments.amount,
      invoiceNos: sql<string>`coalesce(string_agg(${sales.invoiceNo}, ', '), '')`,
    })
    .from(customerPayments)
    .leftJoin(customerPaymentLinks, eq(customerPaymentLinks.paymentId, customerPayments.id))
    .leftJoin(sales, eq(sales.id, customerPaymentLinks.saleId))
    .where(eq(customerPayments.customerId, customerId))
    .groupBy(customerPayments.id)
    .orderBy(desc(customerPayments.paidOn), desc(customerPayments.id))
    .limit(limit);
}

/* ----------------------------- Writes ----------------------------- */

/** True if another customer already has this phone number. */
export async function phoneExists(phone: string, excludeId?: number): Promise<boolean> {
  const [row] = await db
    .select({ id: customers.id })
    .from(customers)
    .where(
      excludeId
        ? and(eq(customers.phone, phone), ne(customers.id, excludeId))
        : eq(customers.phone, phone),
    )
    .limit(1);
  return Boolean(row);
}

export type CustomerRow = typeof customers.$inferInsert;

/** Inserts the customer, then sets its code from its id: CUST-0001, CUST-0002… */
export async function insertCustomer(tx: Tx, values: CustomerRow): Promise<number> {
  const [row] = await tx.insert(customers).values(values).returning({ id: customers.id });
  await tx
    .update(customers)
    .set({ code: sql`'CUST-' || lpad(${row.id}::text, 4, '0')` })
    .where(eq(customers.id, row.id));
  return row.id;
}

export async function updateCustomer(id: number, values: Partial<CustomerRow>) {
  const [row] = await db
    .update(customers)
    .set(values)
    .where(eq(customers.id, id))
    .returning({ id: customers.id });
  return row;
}

export async function setCustomerActive(id: number, active: boolean) {
  const [row] = await db
    .update(customers)
    .set({ active })
    .where(eq(customers.id, id))
    .returning({ id: customers.id, active: customers.active });
  return row;
}