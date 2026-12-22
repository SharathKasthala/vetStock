import Decimal from 'decimal.js';
import { randomUUID } from 'node:crypto';
import { db } from '../../db/client';
import { ApiError } from '../../utils/apiError';
import { addDays, todayInIndia } from '../../utils/dates';
import { calcLine, calcTotals } from '../../utils/gst';
import { nextDocumentNumber } from '../../utils/numbering';
import type { AuthUser } from '../../middleware/auth';
import { addStockFromPurchase, reverseStockFromPurchase } from '../inventory/inventory.service';
import * as repo from './purchases.repository';
import type { ListPurchasesQuery, PurchaseInput } from './purchases.validation';

export function listPurchases(q: ListPurchasesQuery) {
  return repo.listPurchases(q).then(({ rows, total }) => ({
    rows,
    total,
    page: q.page,
    pageSize: q.pageSize,
  }));
}

export async function getPurchase(id: number) {
  const purchase = await repo.findPurchaseById(db, id);
  if (!purchase) throw ApiError.notFound('Purchase not found');
  return purchase;
}

export async function getMedicinePurchaseInfo(medicineId: number) {
  const info = await repo.findMedicinePurchaseInfo(medicineId);
  if (!info) throw ApiError.notFound('Medicine not found');
  return info;
}

/**
 * Checks the input against the database and works out every number:
 * line totals, base quantities, cost per base unit, bill totals, due date.
 * Nothing is saved here.
 */
async function prepare(input: PurchaseInput, excludeId?: number) {
  const supplier = await repo.findSupplier(input.supplierId);
  if (!supplier) throw ApiError.badRequest('Supplier not found');
  if (!supplier.active) throw ApiError.badRequest(`${supplier.name} is inactive`);

  if (await repo.supplierInvoiceExists(input.supplierId, input.supplierInvoiceNo, excludeId)) {
    throw ApiError.conflict(
      'DUPLICATE_SUPPLIER_INVOICE',
      `Invoice ${input.supplierInvoiceNo} from ${supplier.name} is already entered`,
    );
  }

  // Load every unit used (bought-in unit and MRP unit) in one query.
  const unitIds = [...new Set(input.lines.flatMap((l) => [l.unitId, l.mrpUnitId]))];
  const units = new Map((await repo.findUnits(unitIds)).map((u) => [u.id, u]));

  const lines = input.lines.map((line, i) => {
    const unit = units.get(line.unitId);
    const mrpUnit = units.get(line.mrpUnitId);
    const where = `Line ${i + 1}`;

    if (!unit || unit.medicineId !== line.medicineId) {
      throw ApiError.badRequest(`${where}: the unit does not belong to this medicine`);
    }
    if (!mrpUnit || mrpUnit.medicineId !== line.medicineId) {
      throw ApiError.badRequest(`${where}: the MRP unit does not belong to this medicine`);
    }
    if (!unit.medicineActive) {
      throw ApiError.badRequest(`${where}: ${unit.medicineName} is inactive`);
    }
    if (!unit.canPurchase) {
      throw ApiError.badRequest(
        `${where}: ${unit.medicineName} is not bought in "${unit.unitName}"`,
      );
    }

    const totals = calcLine({
      qty: line.qty,
      rate: line.rate,
      discountPct: line.discountPct,
      gstRate: line.gstRate,
    });

    // Paid + free quantity, converted to base units (e.g. (5 + 1) boxes × 100 = 600 bolus).
    const baseQty = new Decimal(line.qty).plus(line.freeQty).times(unit.baseQty);
    // Cost per base unit excludes GST and spreads the cost over the free goods too.
    const costPerBase = new Decimal(totals.taxable).dividedBy(baseQty);

    return {
      ...line,
      totals,
      baseQty: baseQty.toFixed(3),
      costPerBase: costPerBase.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    };
  });

  const shopState = await repo.findShopStateCode();
  const isInterstate = Boolean(supplier.stateCode && shopState && supplier.stateCode !== shopState);
  const totals = calcTotals(
    lines.map((l) => l.totals),
    isInterstate,
  );

  if (
    input.confirm &&
    input.payment &&
    new Decimal(input.payment.amount).greaterThan(totals.total)
  ) {
    throw ApiError.badRequest(
      `Amount paid can't be more than the invoice total (₹${totals.total})`,
    );
  }

  return {
    supplier,
    lines,
    totals,
    isInterstate,
    dueDate: addDays(input.invoiceDate, supplier.creditDays),
  };
}

/**
 * Creates a purchase (no id) or updates a draft (with id).
 * With confirm = true the stock is added in the same transaction:
 * batches are created, stock movements recorded, payment saved, GRN number given.
 */
export async function savePurchase(input: PurchaseInput, user: AuthUser, id?: number) {
  const prepared = await prepare(input, id);

  const purchaseId = await db.transaction(async (tx) => {
    let pid: number;
    if (id) {
      const existing = await repo.lockPurchase(tx, id);
      if (!existing) throw ApiError.notFound('Purchase not found');
      if (existing.status !== 'draft') {
        throw ApiError.conflict('NOT_A_DRAFT', 'Only drafts can be edited');
      }
      pid = id;
    } else {
      // A draft gets a temporary number; the real GRN number is given on confirm.
      pid = await repo.insertPurchase(tx, {
        grnNo: `DRAFT-${randomUUID().slice(0, 8)}`,
        supplierId: input.supplierId,
        supplierInvoiceNo: input.supplierInvoiceNo,
        invoiceDate: input.invoiceDate,
        receivedDate: input.receivedDate,
        createdBy: user.id,
      });
    }

    const headerValues = {
      supplierId: input.supplierId,
      supplierInvoiceNo: input.supplierInvoiceNo,
      invoiceDate: input.invoiceDate,
      receivedDate: input.receivedDate,
      dueDate: prepared.dueDate,
      isInterstate: prepared.isInterstate,
      notes: input.notes,
      ...prepared.totals,
    };

    const items = await repo.replaceItems(
      tx,
      pid,
      prepared.lines.map((l) => ({
        medicineId: l.medicineId,
        unitId: l.unitId,
        batchNo: l.batchNo,
        mfgDate: l.mfgDate,
        expiryDate: l.expiryDate,
        qty: l.qty,
        freeQty: l.freeQty,
        baseQty: l.baseQty,
        rate: l.rate,
        mrp: l.mrp,
        mrpUnitId: l.mrpUnitId,
        discountPct: l.discountPct,
        gstRate: l.gstRate,
        taxable: l.totals.taxable,
        tax: l.totals.tax,
        amount: l.totals.amount,
      })),
    );

    if (!input.confirm) {
      await repo.updatePurchase(tx, pid, {
        ...headerValues,
        grnNo: `DRAFT-${pid}`,
        status: 'draft',
      });
      return pid;
    }

    // ---- Confirm receipt: add stock for every line ----
    for (const [i, item] of items.entries()) {
      await addStockFromPurchase(tx, {
        medicineId: item.medicineId,
        batchNo: item.batchNo,
        mfgDate: item.mfgDate,
        expiryDate: item.expiryDate,
        mrp: item.mrp!,
        mrpUnitId: item.mrpUnitId!,
        baseQty: item.baseQty,
        costPerBase: prepared.lines[i].costPerBase,
        purchaseItemId: item.id,
        purchaseId: pid,
        userId: user.id,
      });
    }

    let paid = '0.00';
    if (input.payment) {
      await repo.insertSupplierPayment(
        tx,
        {
          supplierId: input.supplierId,
          paidOn: todayInIndia(),
          mode: input.payment.mode,
          reference: input.payment.reference,
          amount: input.payment.amount,
          createdBy: user.id,
        },
        pid,
      );
      paid = new Decimal(input.payment.amount).toFixed(2);
    }

    await repo.updatePurchase(tx, pid, {
      ...headerValues,
      grnNo: await nextDocumentNumber(tx, 'grn', input.receivedDate),
      status: 'confirmed',
      paid,
    });
    return pid;
  });

  return getPurchase(purchaseId);
}

/** Deletes a draft. Confirmed purchases can't be deleted, only cancelled. */
export async function deleteDraft(id: number) {
  await db.transaction(async (tx) => {
    const existing = await repo.lockPurchase(tx, id);
    if (!existing) throw ApiError.notFound('Purchase not found');
    if (existing.status !== 'draft') {
      throw ApiError.conflict('NOT_A_DRAFT', 'Only drafts can be deleted. Cancel it instead');
    }
    await repo.deletePurchase(tx, id);
  });
  return { id, deleted: true };
}

/**
 * Cancels a confirmed purchase: takes its stock back out (only if none of it is sold),
 * and keeps any payment with the supplier as an advance.
 */
export async function cancelPurchase(id: number, user: AuthUser) {
  await db.transaction(async (tx) => {
    const existing = await repo.lockPurchase(tx, id);
    if (!existing) throw ApiError.notFound('Purchase not found');
    if (existing.status !== 'confirmed') {
      throw ApiError.conflict('NOT_CONFIRMED', 'Only confirmed purchases can be cancelled');
    }

    const purchase = (await repo.findPurchaseById(tx, id))!;
    for (const item of purchase.items) {
      await reverseStockFromPurchase(tx, {
        medicineId: item.medicineId,
        batchNo: item.batchNo,
        baseQty: item.baseQty,
        purchaseId: id,
        userId: user.id,
      });
    }

    await repo.unlinkPayments(tx, id);
    await repo.updatePurchase(tx, id, { status: 'cancelled', paid: '0.00' });
  });

  return getPurchase(id);
}