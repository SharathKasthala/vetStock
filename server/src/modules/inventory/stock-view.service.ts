import Decimal from 'decimal.js';
import { ApiError } from '../../utils/apiError';
import { addDays, todayInIndia } from '../../utils/dates';
import type { AuthUser } from '../../middleware/auth';
import * as repo from './inventory.repository';
import type { ListStockQuery } from './inventory.validation';

/**
 * Read-only stock views (the Inventory page).
 * Stock changes live in inventory.service.ts, not here.
 * Billing users see stock and expiry but not cost or stock value.
 */

type Tag = 'ok' | 'low' | 'near_expiry' | 'expired' | 'out';

/** Today, the near-expiry cut-off date and the number of days behind it. */
async function dates() {
  const today = todayInIndia();
  const nearExpiryDays = await repo.findNearExpiryDays();
  return { today, nearExpiryDays, nearDate: addDays(today, nearExpiryDays) };
}

/** Whole days from today until a YYYY-MM-DD date (negative once past). */
function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
}

export async function listStock(q: ListStockQuery, user: AuthUser) {
  const { today, nearDate, nearExpiryDays } = await dates();
  const { rows, total } = await repo.listStock(q, today, nearDate);

  const packs = new Map(
    (await repo.findPackUnits(rows.map((r) => r.id))).map((p) => [p.medicineId, p]),
  );
  const showCost = user.role === 'owner';

  return {
    rows: rows.map((r) => {
      const stock = new Decimal(r.stock);
      const tags: Tag[] = [];
      if (stock.isZero()) tags.push('out');
      else if (stock.lessThanOrEqualTo(r.minStock)) tags.push('low');
      if (new Decimal(r.nearExpiryQty).greaterThan(0)) tags.push('near_expiry');
      if (new Decimal(r.expiredQty).greaterThan(0)) tags.push('expired');
      if (tags.length === 0) tags.push('ok');

      const pack = packs.get(r.id);
      const { stockValue, ...rest } = r;
      return {
        ...rest,
        tags,
        daysToNearestExpiry: r.nearestExpiry ? daysUntil(r.nearestExpiry, today) : null,
        // e.g. { unitName: 'box', baseQty: '100' } → client shows "6 box + 20 bolus"
        packUnit: pack ? { unitName: pack.unitName, baseQty: pack.baseQty } : null,
        stockValue: showCost ? stockValue : null,
      };
    }),
    total,
    page: q.page,
    pageSize: q.pageSize,
    nearExpiryDays,
  };
}

export async function getSummary(user: AuthUser) {
  const { today, nearDate, nearExpiryDays } = await dates();
  const s = await repo.stockSummary(today, nearDate);
  return {
    ...s,
    stockValue: user.role === 'owner' ? s.stockValue : null,
    nearExpiryDays,
  };
}

export async function getMedicineBatches(
  medicineId: number,
  includeEmpty: boolean,
  user: AuthUser,
) {
  const medicine = await repo.findMedicine(medicineId);
  if (!medicine) throw ApiError.notFound('Medicine not found');

  const { today, nearExpiryDays } = await dates();
  const rows = await repo.findBatches(medicineId, includeEmpty);
  const showCost = user.role === 'owner';

  const batchList = rows.map((b) => {
    const daysLeft = daysUntil(b.expiryDate, today);
    // Show a batch past its date as expired even if the hourly check hasn't run yet.
    const status = b.status === 'active' && daysLeft <= 0 ? 'expired' : b.status;
    return {
      ...b,
      status,
      daysLeft,
      nearExpiry: status === 'active' && daysLeft <= nearExpiryDays,
      source: b.grnNo ? 'purchase' : 'opening',
      costPerBase: showCost ? b.costPerBase : null,
      stockValue: showCost
        ? new Decimal(b.qtyAvailable).times(b.costPerBase).toDecimalPlaces(2).toFixed(2)
        : null,
    };
  });

  const sellable = batchList
    .filter((b) => b.status === 'active')
    .reduce((acc, b) => acc.plus(b.qtyAvailable), new Decimal(0));

  return {
    medicine,
    sellableStock: sellable.toFixed(3),
    nearExpiryDays,
    batches: batchList,
  };
}