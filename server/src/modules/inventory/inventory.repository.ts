import { and, asc, eq, gt, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '../../db/client';
import {
  batches,
  businessSettings,
  categories,
  medicines,
  medicineUnits,
  purchaseItems,
  purchases,
  suppliers,
} from '../../db/schema';
import type { ListStockQuery } from './inventory.validation';

/** Near-expiry window in days: the largest expiry alert day in settings (default 90). */
export async function findNearExpiryDays(): Promise<number> {
  const [row] = await db
    .select({ days: businessSettings.expiryAlertDays })
    .from(businessSettings)
    .limit(1);
  const days = row?.days?.length ? Math.max(...row.days) : 90;
  return days > 0 ? days : 90;
}

/**
 * Per-medicine stock figures from its batches (base units).
 * "Sellable" = active batches not past expiry. "Expired" = stock left in expired batches.
 */
function stockPerMedicine(today: string, nearDate: string) {
  const sellable = sql`${batches.status} = 'active' and ${batches.expiryDate} > ${today}::date`;
  const expired = sql`(${batches.status} = 'expired' or ${batches.expiryDate} <= ${today}::date)`;

  return db
    .select({
      medicineId: batches.medicineId,
      stock: sql<string>`coalesce(sum(${batches.qtyAvailable}) filter (where ${sellable}), 0)`.as(
        'stock',
      ),
      batchCount: sql<number>`count(*) filter (where ${sellable} and ${batches.qtyAvailable} > 0)`
        .mapWith(Number)
        .as('batch_count'),
      nearestExpiry: sql<
        string | null
      >`min(${batches.expiryDate}) filter (where ${sellable} and ${batches.qtyAvailable} > 0)`.as(
        'nearest_expiry',
      ),
      nearExpiryQty:
        sql<string>`coalesce(sum(${batches.qtyAvailable}) filter (where ${sellable} and ${batches.expiryDate} <= ${nearDate}::date), 0)`.as(
          'near_expiry_qty',
        ),
      expiredQty:
        sql<string>`coalesce(sum(${batches.qtyAvailable}) filter (where ${expired} and ${batches.status} <> 'blocked'), 0)`.as(
          'expired_qty',
        ),
      stockValue:
        sql<string>`coalesce(sum(${batches.qtyAvailable} * ${batches.costPerBase}) filter (where ${sellable}), 0)`.as(
          'stock_value',
        ),
    })
    .from(batches)
    .groupBy(batches.medicineId)
    .as('s');
}

export async function listStock(q: ListStockQuery, today: string, nearDate: string) {
  const s = stockPerMedicine(today, nearDate);

  const stock = sql`coalesce(${s.stock}, 0)`;
  const expiredQty = sql`coalesce(${s.expiredQty}, 0)`;
  const nearQty = sql`coalesce(${s.nearExpiryQty}, 0)`;

  // Show active medicines, plus inactive ones that still hold stock.
  const filters: SQL[] = [
    or(eq(medicines.active, true), sql`${stock} > 0`, sql`${expiredQty} > 0`)!,
  ];
  if (q.categoryId) filters.push(eq(medicines.categoryId, q.categoryId));
  if (q.search) {
    const term = `%${q.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    filters.push(sql`(${medicines.name} ilike ${term} or ${medicines.code} ilike ${term})`);
  }
  if (q.filter === 'low') filters.push(sql`${stock} > 0 and ${stock} <= ${medicines.minStock}`);
  if (q.filter === 'out') filters.push(sql`${stock} = 0`);
  if (q.filter === 'near_expiry') filters.push(sql`${nearQty} > 0`);
  if (q.filter === 'expired') filters.push(sql`${expiredQty} > 0`);

  const rows = await db
    .select({
      id: medicines.id,
      code: medicines.code,
      name: medicines.name,
      categoryName: categories.name,
      baseUnit: medicines.baseUnit,
      minStock: medicines.minStock,
      active: medicines.active,
      stock: sql<string>`${stock}`,
      batchCount: sql<number>`coalesce(${s.batchCount}, 0)`.mapWith(Number),
      nearestExpiry: s.nearestExpiry,
      nearExpiryQty: sql<string>`${nearQty}`,
      expiredQty: sql<string>`${expiredQty}`,
      stockValue: sql<string>`round(coalesce(${s.stockValue}, 0), 2)`,
      totalRows: sql<number>`count(*) over()`.mapWith(Number),
    })
    .from(medicines)
    .leftJoin(categories, eq(categories.id, medicines.categoryId))
    .leftJoin(s, eq(s.medicineId, medicines.id))
    .where(and(...filters))
    .orderBy(asc(medicines.name))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);

  return {
    rows: rows.map(({ totalRows: _t, ...r }) => r),
    total: rows[0]?.totalRows ?? 0,
  };
}

/** The largest pack of each medicine (e.g. box of 100), to show stock as packs + loose. */
export function findPackUnits(medicineIds: number[]) {
  if (medicineIds.length === 0) return Promise.resolve([]);
  return db
    .selectDistinctOn([medicineUnits.medicineId], {
      medicineId: medicineUnits.medicineId,
      unitName: medicineUnits.unitName,
      baseQty: medicineUnits.baseQty,
    })
    .from(medicineUnits)
    .where(and(inArray(medicineUnits.medicineId, medicineIds), gt(medicineUnits.baseQty, '1')))
    .orderBy(medicineUnits.medicineId, sql`${medicineUnits.baseQty} desc`);
}

/** Totals for the summary cards (all medicines, ignoring the list filters). */
export async function stockSummary(today: string, nearDate: string) {
  const s = stockPerMedicine(today, nearDate);
  const stock = sql`coalesce(${s.stock}, 0)`;

  const [row] = await db
    .select({
      stockValue: sql<string>`round(coalesce(sum(${s.stockValue}), 0), 2)`,
      lowCount:
        sql<number>`count(*) filter (where ${stock} > 0 and ${stock} <= ${medicines.minStock})`.mapWith(
          Number,
        ),
      outCount: sql<number>`count(*) filter (where ${medicines.active} and ${stock} = 0)`.mapWith(
        Number,
      ),
      nearExpiryCount:
        sql<number>`count(*) filter (where coalesce(${s.nearExpiryQty}, 0) > 0)`.mapWith(Number),
      expiredCount: sql<number>`count(*) filter (where coalesce(${s.expiredQty}, 0) > 0)`.mapWith(
        Number,
      ),
    })
    .from(medicines)
    .leftJoin(s, eq(s.medicineId, medicines.id));

  return row;
}

export async function findMedicine(medicineId: number) {
  const [row] = await db
    .select({
      id: medicines.id,
      code: medicines.code,
      name: medicines.name,
      categoryName: categories.name,
      baseUnit: medicines.baseUnit,
      minStock: medicines.minStock,
      active: medicines.active,
    })
    .from(medicines)
    .leftJoin(categories, eq(categories.id, medicines.categoryId))
    .where(eq(medicines.id, medicineId))
    .limit(1);
  if (!row) return undefined;

  const units = await db
    .select({
      id: medicineUnits.id,
      unitName: medicineUnits.unitName,
      baseQty: medicineUnits.baseQty,
    })
    .from(medicineUnits)
    .where(eq(medicineUnits.medicineId, medicineId))
    .orderBy(medicineUnits.baseQty);

  return { ...row, units };
}

const mrpUnit = alias(medicineUnits, 'mrp_unit');

/**
 * A medicine's batches with stock left (plus used-up ones when includeEmpty),
 * oldest expiry first — the order Billing sells them in (FEFO).
 */
export function findBatches(medicineId: number, includeEmpty: boolean) {
  return db
    .select({
      id: batches.id,
      batchNo: batches.batchNo,
      mfgDate: batches.mfgDate,
      expiryDate: batches.expiryDate,
      qtyReceived: batches.qtyReceived,
      qtyAvailable: batches.qtyAvailable,
      mrp: batches.mrp,
      mrpUnitName: mrpUnit.unitName,
      costPerBase: batches.costPerBase,
      status: batches.status,
      purchaseId: purchases.id,
      grnNo: purchases.grnNo,
      supplierName: suppliers.name,
      receivedDate: purchases.receivedDate,
    })
    .from(batches)
    .leftJoin(mrpUnit, eq(mrpUnit.id, batches.mrpUnitId))
    .leftJoin(purchaseItems, eq(purchaseItems.id, batches.purchaseItemId))
    .leftJoin(purchases, eq(purchases.id, purchaseItems.purchaseId))
    .leftJoin(suppliers, eq(suppliers.id, purchases.supplierId))
    .where(
      and(
        eq(batches.medicineId, medicineId),
        includeEmpty ? undefined : gt(batches.qtyAvailable, '0'),
      ),
    )
    .orderBy(asc(batches.expiryDate), asc(batches.id));
}

/** Marks every active batch whose expiry date has come as expired. Returns how many changed. */
export async function markExpiredBatches(today: string): Promise<number> {
  const changed = await db
    .update(batches)
    .set({ status: 'expired' })
    .where(and(eq(batches.status, 'active'), lte(batches.expiryDate, today)))
    .returning({ id: batches.id });
  return changed.length;
}