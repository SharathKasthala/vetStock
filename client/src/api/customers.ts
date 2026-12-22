import { api } from './client';

export type CustomerType = 'retail' | 'wholesale';

/** Money values are strings (e.g. "39300.00") to keep them exact. */
export type CustomerListItem = {
  id: number;
  code: string | null;
  name: string;
  type: CustomerType;
  phone: string;
  address: string | null;
  creditLimit: string | null;
  active: boolean;
  /** Opening balance + bills − payments. */
  pending: string;
  /** Date (YYYY-MM-DD) of the oldest bill not fully paid. */
  oldestUnpaid: string | null;
  oldestUnpaidDays: number | null;
};

export type CustomerDetail = {
  id: number;
  code: string | null;
  name: string;
  type: CustomerType;
  phone: string;
  altContact: string | null;
  address: string | null;
  gstin: string | null;
  stateCode: string | null;
  drugLicenceNo: string | null;
  creditLimit: string | null;
  openingBalance: string;
  active: boolean;
  createdAt: string;
  pending: string;
  oldestUnpaid: string | null;
  oldestUnpaidDays: number | null;
  boughtThisYear: string;
  overLimit: boolean;
};

export type CustomerHistory = {
  items: {
    saleId: number;
    saleDate: string;
    invoiceNo: string;
    medicineName: string;
    unitName: string;
    qty: string;
    rate: string;
    amount: string;
    batchNos: string;
  }[];
  bills: {
    id: number;
    invoiceNo: string;
    saleDate: string;
    saleType: CustomerType;
    total: string;
    paid: string;
    pending: string;
    status: 'unpaid' | 'part_paid' | 'paid' | 'cancelled';
  }[];
  payments: {
    id: number;
    paidOn: string;
    mode: 'cash' | 'upi' | 'card' | 'bank_transfer';
    reference: string | null;
    amount: string;
    invoiceNos: string;
  }[];
};

export type CustomerListParams = {
  search?: string;
  type?: CustomerType | 'all';
  hasDues?: boolean;
  status?: 'active' | 'inactive' | 'all';
  page?: number;
  pageSize?: number;
};

export type CustomerListResult = {
  rows: CustomerListItem[];
  total: number;
  page: number;
  pageSize: number;
};

/** What the add/edit form sends. creditLimit / openingBalance are only sent by the owner. */
export type CustomerInput = {
  name: string;
  type: CustomerType;
  phone: string;
  altContact: string | null;
  address: string | null;
  gstin: string | null;
  drugLicenceNo: string | null;
  creditLimit?: string | null;
  openingBalance?: string;
};

function toQueryString(params: CustomerListParams): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '' && value !== false) qs.set(key, String(value));
  });
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export const listCustomers = (params: CustomerListParams = {}) =>
  api.get<CustomerListResult>(`/customers${toQueryString(params)}`);

export const getCustomer = (id: number) => api.get<CustomerDetail>(`/customers/${id}`);

export const getCustomerHistory = (id: number) =>
  api.get<CustomerHistory>(`/customers/${id}/history`);

export const createCustomer = (input: CustomerInput) =>
  api.post<CustomerDetail>('/customers', input);

export const updateCustomer = (id: number, input: CustomerInput) =>
  api.put<CustomerDetail>(`/customers/${id}`, input);

export const setCustomerActive = (id: number, active: boolean) =>
  api.patch<{ id: number; active: boolean }>(`/customers/${id}/status`, { active });