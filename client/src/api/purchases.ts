import { api } from './client';

export type PurchaseStatus = 'draft' | 'confirmed' | 'cancelled';
export type PaymentMode = 'cash' | 'upi' | 'card' | 'bank_transfer';

/** Money and quantities are strings (e.g. "2912.00", "600.000") to keep them exact. */
export type PurchaseListItem = {
  id: number;
  grnNo: string;
  supplierId: number;
  supplierName: string;
  supplierInvoiceNo: string;
  invoiceDate: string;
  receivedDate: string;
  dueDate: string | null;
  total: string;
  paid: string;
  status: PurchaseStatus;
  itemCount: number;
};

export type PurchaseItem = {
  id: number;
  medicineId: number;
  medicineName: string;
  medicineCode: string;
  baseUnit: string;
  unitId: number;
  unitName: string;
  batchNo: string;
  mfgDate: string | null;
  expiryDate: string;
  qty: string;
  freeQty: string;
  baseQty: string;
  rate: string;
  mrp: string | null;
  mrpUnitId: number | null;
  mrpUnitName: string | null;
  discountPct: string;
  gstRate: string;
  taxable: string;
  tax: string;
  amount: string;
};

export type PurchaseDetail = {
  id: number;
  grnNo: string;
  supplierId: number;
  supplierName: string;
  supplierCode: string | null;
  supplierGstin: string | null;
  supplierInvoiceNo: string;
  invoiceDate: string;
  receivedDate: string;
  dueDate: string | null;
  isInterstate: boolean;
  status: PurchaseStatus;
  gross: string;
  discount: string;
  taxable: string;
  cgst: string;
  sgst: string;
  igst: string;
  roundOff: string;
  total: string;
  paid: string;
  notes: string | null;
  createdAt: string;
  items: PurchaseItem[];
  payments: {
    id: number;
    paidOn: string;
    mode: PaymentMode;
    reference: string | null;
    amount: string;
  }[];
};

/** A medicine's units, GST % and what was paid / printed last time (to pre-fill a line). */
export type MedicinePurchaseInfo = {
  id: number;
  code: string;
  name: string;
  baseUnit: string;
  gstRate: string;
  active: boolean;
  units: {
    id: number;
    unitName: string;
    baseQty: string;
    canPurchase: boolean;
    canSell: boolean;
  }[];
  last: {
    unitId: number | null;
    rate: string | null;
    mrp: string | null;
    mrpUnitId: number | null;
    discountPct: string | null;
  } | null;
};

export type PurchaseLineInput = {
  medicineId: number;
  unitId: number;
  batchNo: string;
  mfgDate: string | null;
  expiryDate: string;
  qty: string;
  freeQty: string;
  rate: string;
  mrp: string;
  mrpUnitId: number;
  discountPct: string;
  gstRate: string;
};

export type PurchaseInput = {
  supplierId: number;
  supplierInvoiceNo: string;
  invoiceDate: string;
  receivedDate: string;
  notes: string | null;
  lines: PurchaseLineInput[];
  /** true = confirm receipt now (adds stock); false = save as draft. */
  confirm: boolean;
  /** Only used when confirming. */
  payment: { amount: string; mode: PaymentMode; reference: string | null } | null;
};

export type PurchaseListParams = {
  search?: string;
  supplierId?: number;
  status?: PurchaseStatus | 'all';
  page?: number;
  pageSize?: number;
};

export type PurchaseListResult = {
  rows: PurchaseListItem[];
  total: number;
  page: number;
  pageSize: number;
};

function toQueryString(params: PurchaseListParams): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') qs.set(key, String(value));
  });
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export const listPurchases = (params: PurchaseListParams = {}) =>
  api.get<PurchaseListResult>(`/purchases${toQueryString(params)}`);

export const getPurchase = (id: number) => api.get<PurchaseDetail>(`/purchases/${id}`);

export const getMedicinePurchaseInfo = (medicineId: number) =>
  api.get<MedicinePurchaseInfo>(`/purchases/medicine-info/${medicineId}`);

export const createPurchase = (input: PurchaseInput) =>
  api.post<PurchaseDetail>('/purchases', input);

export const updatePurchase = (id: number, input: PurchaseInput) =>
  api.put<PurchaseDetail>(`/purchases/${id}`, input);

export const deletePurchase = (id: number) =>
  api.delete<{ id: number; deleted: true }>(`/purchases/${id}`);

export const cancelPurchase = (id: number) =>
  api.post<PurchaseDetail>(`/purchases/${id}/cancel`);