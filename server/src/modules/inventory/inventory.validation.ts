import { z } from 'zod';

/**
 * Stock list filters:
 * - low: stock at or below the medicine's minimum stock
 * - near_expiry: has a sellable batch expiring within the near-expiry days
 * - expired: has expired stock still on the shelf
 * - out: no sellable stock
 */
export const stockFilters = ['all', 'low', 'near_expiry', 'expired', 'out'] as const;

export const listStockQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  filter: z.enum(stockFilters).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const stockMedicineIdParamSchema = z.object({
  medicineId: z.coerce.number().int().positive(),
});

export type ListStockQuery = z.infer<typeof listStockQuerySchema>;
export type StockFilter = (typeof stockFilters)[number];