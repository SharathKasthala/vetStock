import { api } from './client';

/** Quantities and money are strings (e.g. "1000.000", "5260.00") to keep them exact. */
export type StockTag = 'ok' | 'low' | 'near_expiry' | 'expired' | 'out';
export type StockFilter = 'all' | 'low' | 'near_expiry' | 'expired' | 'out';
export type BatchStatus = 'active' | 'blocked' | 'expired' | 'exhausted';

export type StockRow = {
  id: number;
  code: string;
  name: string;
  categoryName: string | null;
  baseUnit: string;
  minStock: string;
  active: boolean;
  /** Sellable stock in base units (active, not expired). */
  stock: string;
  batchCount: number;
  nearestExpiry: string | null;
  daysToNearestExpiry: number | null;
  nearExpiryQty: string;
  expiredQty: string;
  tags: StockTag[];
  /** Largest pack (e.g. box of 100) to show stock as packs + loose. */
  packUnit: { unitName: string; baseQty: string } | null;
  /** Null for billing users. */
  stockValue: string | null;
};

export type StockListParams = {
  search?: string;
  categoryId?: number;
  filter?: StockFilter;
  page?: number;
  pageSize?: number;
};

export type StockListResult = {
  rows: StockRow[];
  total: number;
  page: number;
  pageSize: number;
  nearExpiryDays: number;
};

export type StockSummary = {
  /** Null for billing users. */
  stockValue: string | null;
  lowCount: number;
  outCount: number;
  nearExpiryCount: number;
  expiredCount: number;
  nearExpiryDays: number;
};

export type StockBatch = {
  id: number;
  batchNo: string;
  mfgDate: string | null;
  expiryDate: string;
  /** Days until expiry; 0 or less means expired. */
  daysLeft: number;
  nearExpiry: boolean;
  qtyReceived: string;
  qtyAvailable: string;
  mrp: string | null;
  mrpUnitName: string | null;
  /** Null for billing users. */
  costPerBase: string | null;
  stockValue: string | null;
  status: BatchStatus;
  source: 'purchase' | 'opening';
  purchaseId: number | null;
  grnNo: string | null;
  supplierName: string | null;
  receivedDate: string | null;
};

export type MedicineBatches = {
  medicine: {
    id: number;
    code: string;
    name: string;
    categoryName: string | null;
    baseUnit: string;
    minStock: string;
    active: boolean;
    units: { id: number; unitName: string; baseQty: string }[];
  };
  sellableStock: string;
  nearExpiryDays: number;
  batches: StockBatch[];
};

function toQueryString(params: Record<string, unknown>): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') qs.set(key, String(value));
  });
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export const listStock = (params: StockListParams = {}) =>
  api.get<StockListResult>(`/inventory${toQueryString(params)}`);

export const getStockSummary = () => api.get<StockSummary>('/inventory/summary');

export const getMedicineBatches = (medicineId: number, includeEmpty = false) =>
  api.get<MedicineBatches>(
    `/inventory/${medicineId}/batches${toQueryString({ includeEmpty: includeEmpty || undefined })}`,
  );