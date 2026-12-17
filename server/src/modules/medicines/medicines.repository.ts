import { and, asc, count, eq, ilike, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import { db, type Tx } from '../../db/client';
import {
  batches,
  categories,
  manufacturers,
  medicines,
  medicineUnits,
  purchaseItems,
  saleItems,
} from '../../db/schema';
import type { ListMedicinesQuery } from './medicines.validation';

type DbOrTx = typeof db | Tx;

/** Sellable stock per medicine: sum of available quantity in active batches (base units). */
const stockByMedicine = db
  .select({
    medicineId: batches.medicineId,
    stock: sql<string>`coalesce(sum(${batches.qtyAvailable}), 0)`.as('stock'),
  })
  .from(batches)
  .where(eq(batches.status, 'active'))
  .groupBy(batches.medicineId)
  .as('stock_by_medicine');

export async function listMedicines(q: ListMedicinesQuery) {
  const filters: SQL[] = [];

  if (q.status === 'active') filters.push(eq(medicines.active, true));
  if (q.status === 'inactive') filters.push(eq(medicines.active, false));
  if (q.categoryId) filters.push(eq(medicines.categoryId, q.categoryId));
  if (q.search) {
        // Escape % and _ so they are searched literally, not as wildcards.
    const term = `%${q.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    filters.push(or(ilike(medicines.name, term), ilike(medicines.code, term))!);
  }

  const where = filters.length ? and(...filters) : undefined;

  const rows = await db
    .select({
      id: medicines.id,
      code: medicines.code,
      name: medicines.name,
      categoryId: medicines.categoryId,
      categoryName: categories.name,
      manufacturerName: manufacturers.name,
      gstRate: medicines.gstRate,
      baseUnit: medicines.baseUnit,
      minStock: medicines.minStock,
      active: medicines.active,
      stock: sql<string>`coalesce(${stockByMedicine.stock}, 0)`,
    })
    .from(medicines)
    .leftJoin(categories, eq(categories.id, medicines.categoryId))
    .leftJoin(manufacturers, eq(manufacturers.id, medicines.manufacturerId))
    .leftJoin(stockByMedicine, eq(stockByMedicine.medicineId, medicines.id))
    .where(where)
    .orderBy(asc(medicines.name))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);

  const [{ total }] = await db.select({ total: count() }).from(medicines).where(where);

  return { rows, total };
}

export async function findMedicineById(id: number) {
  const [medicine] = await db
    .select({
      id: medicines.id,
      code: medicines.code,
      name: medicines.name,
      categoryId: medicines.categoryId,
      categoryName: categories.name,
      manufacturerId: medicines.manufacturerId,
      manufacturerName: manufacturers.name,
      description: medicines.description,
      hsn: medicines.hsn,
      gstRate: medicines.gstRate,
      baseUnit: medicines.baseUnit,
      canSplit: medicines.canSplit,
      minStock: medicines.minStock,
      active: medicines.active,
      createdAt: medicines.createdAt,
      updatedAt: medicines.updatedAt,
    })
    .from(medicines)
    .leftJoin(categories, eq(categories.id, medicines.categoryId))
    .leftJoin(manufacturers, eq(manufacturers.id, medicines.manufacturerId))
    .where(eq(medicines.id, id))
    .limit(1);

  if (!medicine) return undefined;

  const units = await findUnits(db, id);
  return { ...medicine, units };
}

export function findUnits(conn: DbOrTx, medicineId: number) {
  return conn
    .select({
      id: medicineUnits.id,
      unitName: medicineUnits.unitName,
      baseQty: medicineUnits.baseQty,
      canSell: medicineUnits.canSell,
      canPurchase: medicineUnits.canPurchase,
      retailPrice: medicineUnits.retailPrice,
      wholesalePrice: medicineUnits.wholesalePrice,
    })
    .from(medicineUnits)
    .where(eq(medicineUnits.medicineId, medicineId))
    .orderBy(asc(medicineUnits.baseQty));
}

/** True if another medicine already uses this code. */
export async function codeExists(code: string, excludeId?: number): Promise<boolean> {
  const [row] = await db
    .select({ id: medicines.id })
    .from(medicines)
    .where(
      excludeId
        ? and(eq(medicines.code, code), ne(medicines.id, excludeId))
        : eq(medicines.code, code),
    )
    .limit(1);
  return Boolean(row);
}

/** Unit ids that are referenced by purchases, sales or batch MRPs (so they can't be deleted). */
export async function unitsInUse(conn: DbOrTx, unitIds: number[]): Promise<Set<number>> {
  if (unitIds.length === 0) return new Set();

  const [purchased, sold, mrp] = await Promise.all([
    conn
      .selectDistinct({ id: purchaseItems.unitId })
      .from(purchaseItems)
      .where(inArray(purchaseItems.unitId, unitIds)),
    conn
      .selectDistinct({ id: saleItems.unitId })
      .from(saleItems)
      .where(inArray(saleItems.unitId, unitIds)),
    conn
      .selectDistinct({ id: batches.mrpUnitId })
      .from(batches)
      .where(inArray(batches.mrpUnitId, unitIds)),
  ]);

  return new Set(
    [...purchased, ...sold, ...mrp].map((r) => r.id).filter((id): id is number => id !== null),
  );
}

export type MedicineRow = typeof medicines.$inferInsert;
export type UnitRow = typeof medicineUnits.$inferInsert;

export async function insertMedicine(tx: Tx, values: MedicineRow) {
  const [row] = await tx.insert(medicines).values(values).returning({ id: medicines.id });
  return row.id;
}

export async function updateMedicine(tx: Tx, id: number, values: Partial<MedicineRow>) {
  await tx.update(medicines).set(values).where(eq(medicines.id, id));
}

export async function insertUnits(tx: Tx, rows: UnitRow[]) {
  if (rows.length) await tx.insert(medicineUnits).values(rows);
}

export async function updateUnit(tx: Tx, unitId: number, values: Partial<UnitRow>) {
  await tx.update(medicineUnits).set(values).where(eq(medicineUnits.id, unitId));
}

export async function deleteUnits(tx: Tx, unitIds: number[]) {
  if (unitIds.length) await tx.delete(medicineUnits).where(inArray(medicineUnits.id, unitIds));
}

export async function setMedicineActive(id: number, active: boolean) {
  const [row] = await db
    .update(medicines)
    .set({ active })
    .where(eq(medicines.id, id))
    .returning({ id: medicines.id, active: medicines.active });
  return row;
}