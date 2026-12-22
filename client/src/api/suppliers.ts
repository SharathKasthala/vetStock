import { api } from './client';

/** Money values are strings (e.g. "50500.00") to keep them exact. */
export type SupplierListItem = {
  id: number;
  code: string | null;
  name: string;
  phone: string;
  gstin: string | null;
  creditDays: number;
  active: boolean;
  /** Opening balance + confirmed purchases − payments made. */
  owed: string;
  /** Unpaid amount past its due date. */
  overdue: string;
  /** Invoice date (YYYY-MM-DD) of the oldest purchase not fully paid. */
  oldestUnpaid: string | null;
  oldestUnpaidDays: number | null;
};

export type SupplierDetail = {
  id: number;
  code: string | null;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  gstin: string | null;
  stateCode: string | null;
  creditDays: number;
  openingBalance: string;
  active: boolean;
  createdAt: string;
  owed: string;
  overdue: string;
  oldestUnpaid: string | null;
  oldestUnpaidDays: number | null;
  boughtThisYear: string;
};

export type SupplierHistory = {
  purchases: {
    id: number;
    grnNo: string;
    supplierInvoiceNo: string;
    invoiceDate: string;
    receivedDate: string;
    dueDate: string | null;
    total: string;
    paid: string;
    pending: string;
    status: 'draft' | 'confirmed' | 'cancelled';
  }[];
  items: {
    purchaseId: number;
    grnNo: string;
    receivedDate: string;
    medicineName: string;
    batchNo: string;
    expiryDate: string;
    unitName: string;
    qty: string;
    freeQty: string;
    rate: string;
    amount: string;
  }[];
  payments: {
    id: number;
    paidOn: string;
    mode: 'cash' | 'upi' | 'card' | 'bank_transfer';
    reference: string | null;
    amount: string;
    grnNos: string;
  }[];
};

export type SupplierListParams = {
  search?: string;
  hasDues?: boolean;
  status?: 'active' | 'inactive' | 'all';
  page?: number;
  pageSize?: number;
};

export type SupplierListResult = {
  rows: SupplierListItem[];
  total: number;
  page: number;
  pageSize: number;
};

/** What the add/edit form sends. */
export type SupplierInput = {
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  gstin: string | null;
  /** Whole number of days, sent as typed (e.g. "30"). */
  creditDays: string;
  openingBalance: string;
};

function toQueryString(params: SupplierListParams): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '' && value !== false) qs.set(key, String(value));
  });
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export const listSuppliers = (params: SupplierListParams = {}) =>
  api.get<SupplierListResult>(`/suppliers${toQueryString(params)}`);

export const getSupplier = (id: number) => api.get<SupplierDetail>(`/suppliers/${id}`);

export const getSupplierHistory = (id: number) =>
  api.get<SupplierHistory>(`/suppliers/${id}/history`);

export const createSupplier = (input: SupplierInput) =>
  api.post<SupplierDetail>('/suppliers', input);

export const updateSupplier = (id: number, input: SupplierInput) =>
  api.put<SupplierDetail>(`/suppliers/${id}`, input);

export const setSupplierActive = (id: number, active: boolean) =>
  api.patch<{ id: number; active: boolean }>(`/suppliers/${id}/status`, { active });