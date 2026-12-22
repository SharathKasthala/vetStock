import { db } from '../../db/client';
import { businessSettings } from '../../db/schema';
import { ApiError } from '../../utils/apiError';
import { daysSince, financialYearStart } from '../../utils/dates';
import type { AuthUser } from '../../middleware/auth';
import * as repo from './customers.repository';
import type { CustomerInput, ListCustomersQuery } from './customers.validation';



/** Credit limit and opening balance can only be set by the owner. */
function checkOwnerOnlyFields(input: CustomerInput, user: AuthUser) {
  if (user.role === 'owner') return;
  if (input.creditLimit !== undefined || input.openingBalance !== undefined) {
    throw ApiError.forbidden('Only the owner can set the credit limit or opening balance');
  }
}

/** GST state code: from the GSTIN if given, else what was entered, else the shop's own state. */
async function resolveStateCode(input: CustomerInput): Promise<string | null> {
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
    throw ApiError.conflict('PHONE_TAKEN', `Another customer already has phone ${phone}`);
  }
}

export async function listCustomers(q: ListCustomersQuery) {
  const { rows, total } = await repo.listCustomers(q);
  return {
    rows: rows.map((r) => ({ ...r, oldestUnpaidDays: daysSince(r.oldestUnpaid) })),
    total,
    page: q.page,
    pageSize: q.pageSize,
  };
}

export async function getCustomer(id: number) {
  const customer = await repo.findCustomerById(id, financialYearStart());
  if (!customer) throw ApiError.notFound('Customer not found');

  const overLimit =
    customer.creditLimit !== null && Number(customer.pending) > Number(customer.creditLimit);

  return { ...customer, oldestUnpaidDays: daysSince(customer.oldestUnpaid), overLimit };
}

/** The 3 tabs: items bought, bills, payments received (latest 200 of each). */
export async function getCustomerHistory(id: number) {
  await getCustomer(id); // 404 if the customer doesn't exist
  const [items, bills, payments] = await Promise.all([
    repo.findItemsBought(id),
    repo.findBills(id),
    repo.findPayments(id),
  ]);
  return { items, bills, payments };
}

export async function createCustomer(input: CustomerInput, user: AuthUser) {
  checkOwnerOnlyFields(input, user);
  await ensurePhoneIsFree(input.phone);
  const stateCode = await resolveStateCode(input);

  const id = await db.transaction((tx) =>
    repo.insertCustomer(tx, {
      name: input.name,
      type: input.type,
      phone: input.phone,
      altContact: input.altContact,
      address: input.address,
      gstin: input.gstin,
      stateCode,
      drugLicenceNo: input.drugLicenceNo,
      // Left out = the table defaults (₹1,00,000 limit, ₹0 opening balance).
      ...(input.creditLimit !== undefined ? { creditLimit: input.creditLimit } : {}),
      ...(input.openingBalance !== undefined ? { openingBalance: input.openingBalance } : {}),
      createdBy: user.id,
    }),
  );

  return getCustomer(id);
}

export async function updateCustomer(id: number, input: CustomerInput, user: AuthUser) {
  checkOwnerOnlyFields(input, user);
  await getCustomer(id); // 404 if missing
  await ensurePhoneIsFree(input.phone, id);
  const stateCode = await resolveStateCode(input);

  await repo.updateCustomer(id, {
    name: input.name,
    type: input.type,
    phone: input.phone,
    altContact: input.altContact,
    address: input.address,
    gstin: input.gstin,
    stateCode,
    drugLicenceNo: input.drugLicenceNo,
    // Left out = keep the current value.
    ...(input.creditLimit !== undefined ? { creditLimit: input.creditLimit } : {}),
    ...(input.openingBalance !== undefined ? { openingBalance: input.openingBalance } : {}),
  });

  return getCustomer(id);
}

export async function setCustomerActive(id: number, active: boolean) {
  const row = await repo.setCustomerActive(id, active);
  if (!row) throw ApiError.notFound('Customer not found');
  return row;
}