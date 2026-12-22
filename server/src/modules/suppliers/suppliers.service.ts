import { db } from '../../db/client';
import { businessSettings } from '../../db/schema';
import { ApiError } from '../../utils/apiError';
import { daysSince, financialYearStart } from '../../utils/dates';
import * as repo from './suppliers.repository';
import type { ListSuppliersQuery, SupplierInput } from './suppliers.validation';

/** GST state code: from the GSTIN if given, else what was entered, else the shop's own state. */
async function resolveStateCode(input: SupplierInput): Promise<string | null> {
  if (input.gstin) return input.gstin.slice(0, 2);
  if (input.stateCode) return input.stateCode;
  const [settings] = await db
    .select({ stateCode: businessSettings.stateCode })
    .from(businessSettings)
    .limit(1);
  return settings?.stateCode ?? null;
}

async function ensurePhoneIsFree(phone: string, excludeId?: number) {
  if (await repo.phoneExists(phone, excludeId)) {
    throw ApiError.conflict('PHONE_TAKEN', `Another supplier already has phone ${phone}`);
  }
}

export async function listSuppliers(q: ListSuppliersQuery) {
  const { rows, total } = await repo.listSuppliers(q);
  return {
    rows: rows.map((r) => ({ ...r, oldestUnpaidDays: daysSince(r.oldestUnpaid) })),
    total,
    page: q.page,
    pageSize: q.pageSize,
  };
}

export async function getSupplier(id: number) {
  const supplier = await repo.findSupplierById(id, financialYearStart());
  if (!supplier) throw ApiError.notFound('Supplier not found');
  return { ...supplier, oldestUnpaidDays: daysSince(supplier.oldestUnpaid) };
}

/** The 3 tabs: purchases, items received, payments made (latest 200 of each). */
export async function getSupplierHistory(id: number) {
  await getSupplier(id); // 404 if the supplier doesn't exist
  const [purchases, items, payments] = await Promise.all([
    repo.findPurchases(id),
    repo.findItemsReceived(id),
    repo.findPaymentsMade(id),
  ]);
  return { purchases, items, payments };
}

export async function createSupplier(input: SupplierInput, userId: number) {
  await ensurePhoneIsFree(input.phone);
  const stateCode = await resolveStateCode(input);

  const id = await db.transaction((tx) =>
    repo.insertSupplier(tx, {
      name: input.name,
      phone: input.phone,
      email: input.email,
      address: input.address,
      gstin: input.gstin,
      stateCode,
      // Left out = the table defaults (30 credit days, ₹0 opening balance).
      ...(input.creditDays !== undefined ? { creditDays: input.creditDays } : {}),
      ...(input.openingBalance !== undefined ? { openingBalance: input.openingBalance } : {}),
      createdBy: userId,
    }),
  );

  return getSupplier(id);
}

export async function updateSupplier(id: number, input: SupplierInput) {
  await getSupplier(id); // 404 if missing
  await ensurePhoneIsFree(input.phone, id);
  const stateCode = await resolveStateCode(input);

  await repo.updateSupplier(id, {
    name: input.name,
    phone: input.phone,
    email: input.email,
    address: input.address,
    gstin: input.gstin,
    stateCode,
    // Left out = keep the current value.
    ...(input.creditDays !== undefined ? { creditDays: input.creditDays } : {}),
    ...(input.openingBalance !== undefined ? { openingBalance: input.openingBalance } : {}),
  });

  return getSupplier(id);
}

export async function setSupplierActive(id: number, active: boolean) {
  const row = await repo.setSupplierActive(id, active);
  if (!row) throw ApiError.notFound('Supplier not found');
  return row;
}