import Decimal from 'decimal.js';
import { and, eq, sql } from 'drizzle-orm';
import type { Tx } from '../../db/client';
import { batches, stockMovements } from '../../db/schema';
import { ApiError } from '../../utils/apiError';

/**
 * THE STOCK SERVICE.
 * This is the only place allowed to change batch quantities. Every change here
 * also writes a stock_movements row, so stock can always be traced.
 * All functions take a transaction (tx) so they save together with the
 * purchase / sale that caused them.
 */

export type AddStockInput = {
  medicineId: number;
  batchNo: string;
  mfgDate: string | null;
  expiryDate: string;
  mrp: string;
  mrpUnitId: number;
  /** Quantity in base units (e.g. 600 bolus). */
  baseQty: string;
  /** Purchase cost per base unit, excluding GST. */
  costPerBase: string;
  /** The purchase line that brought this stock. */
  purchaseItemId: number;
  purchaseId: number;
  userId: number;
};

/**
 * Adds purchased stock.
 * - New batch number → creates the batch.
 * - Same batch number already exists → adds to it, but only if the expiry and MRP match.
 *   The batch cost becomes the average of old and new stock.
 * Returns the batch id.
 */
export async function addStockFromPurchase(tx: Tx, input: AddStockInput): Promise<number> {
  // Lock the batch row (if it exists) so two saves can't change it at the same time.
  const [existing] = await tx
    .select()
    .from(batches)
    .where(and(eq(batches.medicineId, input.medicineId), eq(batches.batchNo, input.batchNo)))
    .for('update');

  let batchId: number;

  if (!existing) {
    const [created] = await tx
      .insert(batches)
      .values({
        medicineId: input.medicineId,
        purchaseItemId: input.purchaseItemId,
        batchNo: input.batchNo,
        mfgDate: input.mfgDate,
        expiryDate: input.expiryDate,
        mrp: input.mrp,
        mrpUnitId: input.mrpUnitId,
        costPerBase: input.costPerBase,
        qtyReceived: input.baseQty,
        qtyAvailable: input.baseQty,
        status: 'active',
        createdBy: input.userId,
      })
      .returning({ id: batches.id });
    batchId = created.id;
  } else {
    const sameExpiry = existing.expiryDate === input.expiryDate;
    const sameMrp =
      existing.mrpUnitId === input.mrpUnitId && new Decimal(existing.mrp ?? 0).equals(input.mrp);

    if (!sameExpiry || !sameMrp) {
      throw ApiError.conflict(
        'BATCH_MISMATCH',
        `Batch ${input.batchNo} already exists with a different ${!sameExpiry ? 'expiry date' : 'MRP'}. Check the batch number on the pack.`,
      );
    }

    // Average cost of what's on the shelf plus what just arrived.
    const oldQty = new Decimal(existing.qtyAvailable);
    const newQty = new Decimal(input.baseQty);
    const avgCost = oldQty.isZero()
      ? new Decimal(input.costPerBase)
      : oldQty
          .times(existing.costPerBase)
          .plus(newQty.times(input.costPerBase))
          .dividedBy(oldQty.plus(newQty));

    await tx
      .update(batches)
      .set({
        qtyReceived: sql`${batches.qtyReceived} + ${input.baseQty}`,
        qtyAvailable: sql`${batches.qtyAvailable} + ${input.baseQty}`,
        costPerBase: avgCost.toDecimalPlaces(2).toFixed(2),
        // A used-up batch becomes sellable again; blocked/expired batches stay as they are.
        status: existing.status === 'exhausted' ? 'active' : existing.status,
      })
      .where(eq(batches.id, existing.id));
    batchId = existing.id;
  }

  await tx.insert(stockMovements).values({
    batchId,
    medicineId: input.medicineId,
    type: 'purchase',
    qtyChange: input.baseQty,
    refType: 'purchase',
    refId: input.purchaseId,
    createdBy: input.userId,
  });

  return batchId;
}

export type ReverseStockInput = {
  medicineId: number;
  batchNo: string;
  baseQty: string;
  purchaseId: number;
  userId: number;
};

/**
 * Takes purchased stock back out when a purchase is cancelled.
 * Only allowed while the full quantity is still on the shelf (nothing sold from it).
 */
export async function reverseStockFromPurchase(tx: Tx, input: ReverseStockInput): Promise<void> {
  const [batch] = await tx
    .select()
    .from(batches)
    .where(and(eq(batches.medicineId, input.medicineId), eq(batches.batchNo, input.batchNo)))
    .for('update');

  if (!batch || new Decimal(batch.qtyAvailable).lessThan(input.baseQty)) {
    throw ApiError.conflict(
      'STOCK_ALREADY_USED',
      `Can't cancel: some stock of batch ${input.batchNo} has already been sold or used.`,
    );
  }

  const remaining = new Decimal(batch.qtyAvailable).minus(input.baseQty);

  await tx
    .update(batches)
    .set({
      qtyReceived: sql`${batches.qtyReceived} - ${input.baseQty}`,
      qtyAvailable: sql`${batches.qtyAvailable} - ${input.baseQty}`,
      status: remaining.isZero() && batch.status === 'active' ? 'exhausted' : batch.status,
    })
    .where(eq(batches.id, batch.id));

  await tx.insert(stockMovements).values({
    batchId: batch.id,
    medicineId: input.medicineId,
    type: 'purchase',
    qtyChange: new Decimal(input.baseQty).negated().toFixed(3),
    refType: 'purchase',
    refId: input.purchaseId,
    note: 'Purchase cancelled',
    createdBy: input.userId,
  });
}