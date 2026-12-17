import { api } from './client';

/** Money and quantities are strings (e.g. "70.00", "10.000") to keep them exact. */
export type MedicineUnit = {
  id: number;
  unitName: string;
  baseQty: string;
  canSell: boolean;
  canPurchase: boolean;
  retailPrice: string | null;
  wholesalePrice: string | null;
};

export type MedicineListItem = {
  id: number;
  code: string;
  name: string;
  categoryId: number | null;
  categoryName: string | null;
  manufacturerName: string | null;
  gstRate: string;
  baseUnit: string;
  minStock: string;
  active: boolean;
  /** Sellable stock in base units. */
  stock: string;
};

export type MedicineDetail = {
  id: number;
  code: string;
  name: string;
  categoryId: number | null;
  categoryName: string | null;
  manufacturerId: number | null;
  manufacturerName: string | null;
  description: string | null;
  hsn: string | null;
  gstRate: string;
  baseUnit: string;
  canSplit: boolean;
  /** Minimum stock in base units. */
  minStock: string;
  active: boolean;
  units: MedicineUnit[];
};

export type MedicineListParams = {
  search?: string;
  categoryId?: number;
  status?: 'active' | 'inactive' | 'all';
  page?: number;
  pageSize?: number;
};

export type MedicineListResult = {
  rows: MedicineListItem[];
  total: number;
  page: number;
  pageSize: number;
};

/** What the add/edit form sends to the server. */
export type MedicineInput = {
  code: string;
  name: string;
  categoryId: number | null;
  manufacturerId: number | null;
  description: string | null;
  hsn: string | null;
  gstRate: string;
  baseUnit: string;
  canSplit: boolean;
  minStock: { qty: string; unitName: string } | null;
  units: {
    id?: number;
    unitName: string;
    baseQty: string;
    canSell: boolean;
    canPurchase: boolean;
    retailPrice: string | null;
    wholesalePrice: string | null;
  }[];
};

function toQueryString(params: MedicineListParams): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') qs.set(key, String(value));
  });
  const s = qs.toString();
  return s ? `?${s}` : '';
}

export const listMedicines = (params: MedicineListParams = {}) =>
  api.get<MedicineListResult>(`/medicines${toQueryString(params)}`);

export const getMedicine = (id: number) => api.get<MedicineDetail>(`/medicines/${id}`);

export const createMedicine = (input: MedicineInput) =>
  api.post<MedicineDetail>('/medicines', input);

export const updateMedicine = (id: number, input: MedicineInput) =>
  api.put<MedicineDetail>(`/medicines/${id}`, input);

export const setMedicineActive = (id: number, active: boolean) =>
  api.patch<{ id: number; active: boolean }>(`/medicines/${id}/status`, { active });