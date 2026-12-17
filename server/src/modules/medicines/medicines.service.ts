import Decimal from 'decimal.js';
import { eq } from 'drizzle-orm';
import { db } from '../../db/client';
import { batches } from '../../db/schema';
import { ApiError } from '../../utils/apiError';
import * as repo from './medicines.repository';
import type { ListMedicinesQuery, MedicineInput } from './medicines.validation';

export async function listMedicines(q: ListMedicinesQuery) {
  const { rows, total } = await repo.listMedicines(q);
  return { rows, total, page: q.page, pageSize: q.pageSize };
}

export async function getMedicine(id: number) {
  const medicine = await repo.findMedicineById(id);
  if (!medicine) throw ApiError.notFound('Medicine not found');
  return medicine;
}

/**
 * Converts the minimum stock the user typed (e.g. 20 strips) into base units (200 tablets).
 * Uses exact decimal maths, never JavaScript floating point.
 */
function minStockInBaseUnits(input: MedicineInput): string {
  if (!input.minStock) return '0';
  const { qty, unitName } = input.minStock;
  if (unitName === input.baseUnit) return new Decimal(qty).toFixed(3);

  const unit = input.units.find((u) => u.unitName === unitName)!;
  return new Decimal(qty).times(unit.baseQty).toFixed(3);
}

function medicineValues(input: MedicineInput) {
  return {
    code: input.code,
    name: input.name,
    categoryId: input.categoryId ?? null,
    manufacturerId: input.manufacturerId ?? null,
    description: input.description || null,
    hsn: input.hsn || null,
    gstRate: input.gstRate,
    baseUnit: input.baseUnit,
    canSplit: input.canSplit,
    minStock: minStockInBaseUnits(input),
  };
}

function unitValues(u: MedicineInput['units'][number]) {
  return {
    unitName: u.unitName,
    baseQty: u.baseQty,
    canSell: u.canSell,
    canPurchase: u.canPurchase,
    retailPrice: u.retailPrice,
    wholesalePrice: u.wholesalePrice,
  };
}

export async function createMedicine(input: MedicineInput, userId: number) {
  if (await repo.codeExists(input.code)) {
    throw ApiError.conflict(
      'CODE_TAKEN',
      `Code "${input.code}" is already used by another medicine`,
    );
  }

  const id = await db.transaction(async (tx) => {
    const medicineId = await repo.insertMedicine(tx, {
      ...medicineValues(input),
      createdBy: userId,
    });
    await repo.insertUnits(
      tx,
      input.units.map((u) => ({ ...unitValues(u), medicineId })),
    );
    return medicineId;
  });

  return getMedicine(id);
}

export async function updateMedicine(id: number, input: MedicineInput) {
  const existing = await repo.findMedicineById(id);
  if (!existing) throw ApiError.notFound('Medicine not found');

  if (await repo.codeExists(input.code, id)) {
    throw ApiError.conflict(
      'CODE_TAKEN',
      `Code "${input.code}" is already used by another medicine`,
    );
  }

  // Stock is counted in the base unit, so it can't change once stock exists.
  if (input.baseUnit !== existing.baseUnit) {
    const [anyBatch] = await db
      .select({ id: batches.id })
      .from(batches)
      .where(eq(batches.medicineId, id))
      .limit(1);
    if (anyBatch) {
      throw ApiError.conflict(
        'BASE_UNIT_LOCKED',
        `The base unit can't change because this medicine already has stock recorded in "${existing.baseUnit}"`,
      );
    }
  }

  await db.transaction(async (tx) => {
    await repo.updateMedicine(tx, id, medicineValues(input));

    const existingIds = new Set(existing.units.map((u) => u.id));

    // Every unit id sent must belong to this medicine.
    for (const u of input.units) {
      if (u.id !== undefined && !existingIds.has(u.id)) {
        throw ApiError.badRequest(`Unit "${u.unitName}" does not belong to this medicine`);
      }
    }

    // Units removed in the form: delete them, unless purchases or sales already use them.
    const removedIds = existing.units
      .filter((u) => !input.units.some((i) => i.id === u.id))
      .map((u) => u.id);

    const inUse = await repo.unitsInUse(tx, removedIds);
    if (inUse.size > 0) {
      const names = existing.units.filter((u) => inUse.has(u.id)).map((u) => u.unitName);
      throw ApiError.conflict(
        'UNIT_IN_USE',
        `Can't remove ${names.join(', ')}: already used in purchases or sales. Untick "Can sell" and "Can purchase" instead.`,
      );
    }
    await repo.deleteUnits(tx, removedIds);

    
    // A unit's pack size can't change once purchases or sales use it
    // (past bills and batch MRPs depend on it).
    const resized = input.units.filter((u) => {
      const before = existing.units.find((e) => e.id === u.id);
      return before && !new Decimal(before.baseQty).equals(u.baseQty);
    });
    const resizedInUse = await repo.unitsInUse(
      tx,
      resized.map((u) => u.id!),
    );
    if (resizedInUse.size > 0) {
      const names = resized.filter((u) => resizedInUse.has(u.id!)).map((u) => u.unitName);
      throw ApiError.conflict(
        'UNIT_SIZE_LOCKED',
        `Can't change the pack size of ${names.join(', ')}: already used in purchases or sales. Add a new unit instead.`,
      );
    }

    // Update kept units, insert new ones.
    for (const u of input.units) {
      if (u.id !== undefined) {
        await repo.updateUnit(tx, u.id, unitValues(u));
      }
    }
    await repo.insertUnits(
      tx,
      input.units
        .filter((u) => u.id === undefined)
        .map((u) => ({ ...unitValues(u), medicineId: id })),
    );
  });

  return getMedicine(id);
}

export async function setMedicineActive(id: number, active: boolean) {
  const row = await repo.setMedicineActive(id, active);
  if (!row) throw ApiError.notFound('Medicine not found');
  return row;
}