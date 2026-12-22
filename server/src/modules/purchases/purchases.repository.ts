import { and, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db, type Tx } from '../../db/client';
import {
  batches,
  businessSettings,
  medicines,
  medicineUnits,
  purchaseItems,
  purchases,
  supplierPaymentLinks,
  supplierPayments,
  suppliers,
} from '../../db/schema';
import type { ListPurchasesQuery } from './purchases.validation';

type DbOrTx = typeof db | Tx;

/* ------------------------------ List ------------------------------ */

export async function listPurchases(q: ListPurchasesQuery) {
  const filters: SQL[] = [];

  if (q.status !== 'all') filters.push(eq(purchases.status, q.status));
  if (q.supplierId) filters.push(eq(purchases.supplierId, q.supplierId));
  if (q.search) {
    // Escape % and _ so they are searched literally, not as wildcards.
    const term = `%${q.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    filters.push(
      or(
        ilike(purchases.grnNo, term),
        ilike(purchases.supplierInvoiceNo, term),
        ilike(suppliers.name, term),
      )!,
    );
  }

  const rows = await db
    .select({
      id: purchases.id,
      grnNo: purchases.grnNo,
      supplierId: purchases.supplierId,
      supplierName: suppliers.name,
      supplierInvoiceNo: purchases.supplierInvoiceNo,
      invoiceDate: purchases.invoiceDate,
      receivedDate: purchases.receivedDate,
      dueDate: purchases.dueDate,
      total: purchases.total,
      paid: purchases.paid,
      status: purchases.status,
      itemCount:
        sql<number>`(select count(*) from ${purchaseItems} where ${purchaseItems.purchaseId} = ${purchases.id})`.mapWith(
          Number,
        ),
      total_rows: sql<number>`count(*) over()`.mapWith(Number),
    })
    .from(purchases)
    .innerJoin(suppliers, eq(suppliers.id, purchases.supplierId))
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(desc(purchases.receivedDate), desc(purchases.id))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);

  const total = rows[0]?.total_rows ?? 0;
  return { rows: rows.map(({ total_rows: _t, ...r }) => r), total };
}

/* ----------------------------- Detail ----------------------------- */

const mrpUnit = alias(medicineUnits, 'mrp_unit');

export async function findPurchaseById(conn: DbOrTx, id: number) {
  const [purchase] = await conn
    .select({
      id: purchases.id,
      grnNo: purchases.grnNo,
      supplierId: purchases.supplierId,
      supplierName: suppliers.name,
      supplierCode: suppliers.code,
      supplierGstin: suppliers.gstin,
      supplierInvoiceNo: purchases.supplierInvoiceNo,
      invoiceDate: purchases.invoiceDate,
      receivedDate: purchases.receivedDate,
      dueDate: purchases.dueDate,
      isInterstate: purchases.isInterstate,
      status: purchases.status,
      gross: purchases.gross,
      discount: purchases.discount,
      taxable: purchases.taxable,
      cgst: purchases.cgst,
      sgst: purchases.sgst,
      igst: purchases.igst,
      roundOff: purchases.roundOff,
      total: purchases.total,
      paid: purchases.paid,
      notes: purchases.notes,
      createdAt: purchases.createdAt,
    })
    .from(purchases)
    .innerJoin(suppliers, eq(suppliers.id, purchases.supplierId))
    .where(eq(purchases.id, id))
    .limit(1);

  if (!purchase) return undefined;

  const items = await conn
    .select({
      id: purchaseItems.id,
      medicineId: purchaseItems.medicineId,
      medicineName: medicines.name,
      medicineCode: medicines.code,
      baseUnit: medicines.baseUnit,
      unitId: purchaseItems.unitId,
      unitName: medicineUnits.unitName,
      batchNo: purchaseItems.batchNo,
      mfgDate: purchaseItems.mfgDate,
      expiryDate: purchaseItems.expiryDate,
      qty: purchaseItems.qty,
      freeQty: purchaseItems.freeQty,
      baseQty: purchaseItems.baseQty,
      rate: purchaseItems.rate,
      mrp: purchaseItems.mrp,
      mrpUnitId: purchaseItems.mrpUnitId,
      mrpUnitName: mrpUnit.unitName,
      discountPct: purchaseItems.discountPct,
      gstRate: purchaseItems.gstRate,
      taxable: purchaseItems.taxable,
      tax: purchaseItems.tax,
      amount: purchaseItems.amount,
    })
    .from(purchaseItems)
    .innerJoin(medicines, eq(medicines.id, purchaseItems.medicineId))
    .innerJoin(medicineUnits, eq(medicineUnits.id, purchaseItems.unitId))
    .leftJoin(mrpUnit, eq(mrpUnit.id, purchaseItems.mrpUnitId))
    .where(eq(purchaseItems.purchaseId, id))
    .orderBy(purchaseItems.id);

  const payments = await conn
    .select({
      id: supplierPayments.id,
      paidOn: supplierPayments.paidOn,
      mode: supplierPayments.mode,
      reference: supplierPayments.reference,
      amount: supplierPaymentLinks.amount,
    })
    .from(supplierPaymentLinks)
    .innerJoin(supplierPayments, eq(supplierPayments.id, supplierPaymentLinks.paymentId))
    .where(eq(supplierPaymentLinks.purchaseId, id))
    .orderBy(supplierPayments.paidOn);

  return { ...purchase, items, payments };
}

/* ------------------------- Lookups for saving ------------------------- */

export async function findSupplier(supplierId: number) {
  const [row] = await db
    .select({
      id: suppliers.id,
      name: suppliers.name,
      stateCode: suppliers.stateCode,
      creditDays: suppliers.creditDays,
      active: suppliers.active,
    })
    .from(suppliers)
    .where(eq(suppliers.id, supplierId))
    .limit(1);
  return row;
}

export async function findShopStateCode(): Promise<string | null> {
  const [row] = await db
    .select({ stateCode: businessSettings.stateCode })
    .from(businessSettings)
    .limit(1);
  return row?.stateCode ?? null;
}

/** Units (with pack size) for the given ids, plus whether their medicine is active. */
export function findUnits(unitIds: number[]) {
  if (unitIds.length === 0) return Promise.resolve([]);
  return db
    .select({
      id: medicineUnits.id,
      medicineId: medicineUnits.medicineId,
      unitName: medicineUnits.unitName,
      baseQty: medicineUnits.baseQty,
      canPurchase: medicineUnits.canPurchase,
      medicineName: medicines.name,
      medicineActive: medicines.active,
    })
    .from(medicineUnits)
    .innerJoin(medicines, eq(medicines.id, medicineUnits.medicineId))
    .where(inArray(medicineUnits.id, unitIds));
}

/** True if this supplier invoice no. is already used by another (not cancelled) purchase. */
export async function supplierInvoiceExists(
  supplierId: number,
  invoiceNo: string,
  excludeId?: number,
): Promise<boolean> {
  const [row] = await db
    .select({ id: purchases.id })
    .from(purchases)
    .where(
      and(
        eq(purchases.supplierId, supplierId),
        sql`lower(${purchases.supplierInvoiceNo}) = lower(${invoiceNo})`,
        sql`${purchases.status} <> 'cancelled'`,
        excludeId ? sql`${purchases.id} <> ${excludeId}` : undefined,
      ),
    )
    .limit(1);
  return Boolean(row);
}

/**
 * For the purchase screen: a medicine's units, GST %, and what was paid / printed
 * last time it was bought (to pre-fill the rate and warn about MRP changes).
 */
export async function findMedicinePurchaseInfo(medicineId: number) {
  const [medicine] = await db
    .select({
      id: medicines.id,
      code: medicines.code,
      name: medicines.name,
      baseUnit: medicines.baseUnit,
      gstRate: medicines.gstRate,
      active: medicines.active,
    })
    .from(medicines)
    .where(eq(medicines.id, medicineId))
    .limit(1);
  if (!medicine) return undefined;

  const units = await db
    .select({
      id: medicineUnits.id,
      unitName: medicineUnits.unitName,
      baseQty: medicineUnits.baseQty,
      canPurchase: medicineUnits.canPurchase,
      canSell: medicineUnits.canSell,
    })
    .from(medicineUnits)
    .where(eq(medicineUnits.medicineId, medicineId))
    .orderBy(medicineUnits.baseQty);

  const [last] = await db
    .select({
      unitId: purchaseItems.unitId,
      rate: purchaseItems.rate,
      mrp: purchaseItems.mrp,
      mrpUnitId: purchaseItems.mrpUnitId,
      discountPct: purchaseItems.discountPct,
    })
    .from(purchaseItems)
    .innerJoin(purchases, eq(purchases.id, purchaseItems.purchaseId))
    .where(and(eq(purchaseItems.medicineId, medicineId), eq(purchases.status, 'confirmed')))
    .orderBy(desc(purchases.receivedDate), desc(purchaseItems.id))
    .limit(1);

  // If never purchased, fall back to the newest batch's MRP (e.g. opening stock).
  const [lastBatch] = last
    ? []
    : await db
        .select({ mrp: batches.mrp, mrpUnitId: batches.mrpUnitId })
        .from(batches)
        .where(eq(batches.medicineId, medicineId))
        .orderBy(desc(batches.createdAt))
        .limit(1);

  return {
    ...medicine,
    units,
    last:
      last ?? (lastBatch ? { ...lastBatch, unitId: null, rate: null, discountPct: null } : null),
  };
}

/* ----------------------------- Writes ----------------------------- */

export type PurchaseRow = typeof purchases.$inferInsert;
export type PurchaseItemRow = typeof purchaseItems.$inferInsert;

export async function insertPurchase(tx: Tx, values: PurchaseRow) {
  const [row] = await tx.insert(purchases).values(values).returning({ id: purchases.id });
  return row.id;
}

export async function updatePurchase(tx: Tx, id: number, values: Partial<PurchaseRow>) {
  await tx.update(purchases).set(values).where(eq(purchases.id, id));
}

/** Replaces all lines of a (draft) purchase. */
export async function replaceItems(
  tx: Tx,
  purchaseId: number,
  rows: Omit<PurchaseItemRow, 'purchaseId'>[],
) {
  await tx.delete(purchaseItems).where(eq(purchaseItems.purchaseId, purchaseId));
  if (rows.length === 0) return [];
  return tx
    .insert(purchaseItems)
    .values(rows.map((r) => ({ ...r, purchaseId })))
    .returning();
}

export async function deletePurchase(tx: Tx, id: number) {
  await tx.delete(purchases).where(eq(purchases.id, id));
}

/** Locks the purchase row for the rest of the transaction and returns its status. */
export async function lockPurchase(tx: Tx, id: number) {
  const [row] = await tx
    .select({ id: purchases.id, status: purchases.status })
    .from(purchases)
    .where(eq(purchases.id, id))
    .for('update');
  return row;
}

export async function insertSupplierPayment(
  tx: Tx,
  values: typeof supplierPayments.$inferInsert,
  purchaseId: number,
) {
  const [payment] = await tx
    .insert(supplierPayments)
    .values(values)
    .returning({ id: supplierPayments.id });
  await tx
    .insert(supplierPaymentLinks)
    .values({ paymentId: payment.id, purchaseId, amount: values.amount });
  return payment.id;
}

/** On cancel: payments stay with the supplier as an advance, but no longer point at this purchase. */
export async function unlinkPayments(tx: Tx, purchaseId: number) {
  await tx.delete(supplierPaymentLinks).where(eq(supplierPaymentLinks.purchaseId, purchaseId));
}