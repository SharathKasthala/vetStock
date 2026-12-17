import { z } from 'zod';

/**
 * Decimal values travel as strings ("70.00", "0.5") so they stay exact.
 * Numbers are accepted too and converted to strings.
 */
const decimal = (maxDecimals: number, label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
       .refine((v) => new RegExp(`^\\d{1,10}(\\.\\d{1,${maxDecimals}})?$`).test(v), {
      message: `${label} must be a number (max 10 digits, up to ${maxDecimals} decimals)`,
    });

const qty = (label: string) => decimal(3, label);
const money = (label: string) => decimal(2, label);

const optionalMoney = (label: string) =>
  z
    .union([money(label), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v));

const unitName = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Unit name is required')
  .max(20, 'Unit name is too long');

/** One packaging level, e.g. { unitName: 'strip', baseQty: '10', retailPrice: '70' }. */
export const unitSchema = z.object({
  /** Present when editing an existing unit; absent for a new one. */
  id: z.number().int().positive().optional(),
  unitName,
    baseQty: qty('Units per pack').refine((v) => !(Number(v) <= 0), 'Units per pack must be above 0'),
  canSell: z.boolean().default(true),
  canPurchase: z.boolean().default(true),
  retailPrice: optionalMoney('Retail price'),
  wholesalePrice: optionalMoney('Wholesale price'),
});

export const medicineSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(1, 'Code is required')
      .max(30)
      .regex(/^[A-Z0-9_-]+$/, 'Use only letters, numbers, dash or underscore'),
    name: z.string().trim().min(1, 'Name is required').max(160),
    categoryId: z.number().int().positive().nullable().optional(),
    manufacturerId: z.number().int().positive().nullable().optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    hsn: z
      .string()
      .trim()
      .regex(/^(\d{4}|\d{6}|\d{8})?$/, 'HSN must be 4, 6 or 8 digits')
      .nullable()
      .optional(),
        gstRate: decimal(2, 'GST %').refine((v) => !(Number(v) > 40), 'GST % looks too high'),
        baseUnit: z
      .string()
      .trim()
      .toLowerCase()
      .min(1, 'Base unit is required')
      .max(20, 'Base unit is too long'),
    canSplit: z.boolean().default(true),
    /** Minimum stock entered in any of the medicine's units; saved in base units. */
    minStock: z
      .object({
        qty: qty('Minimum stock'),
        unitName,
      })
      .nullable()
      .optional(),
    units: z.array(unitSchema).min(1, 'Add at least one packaging unit'),
  })
  .superRefine((m, ctx) => {
    // Unit names must be unique within a medicine.
    const seen = new Set<string>();
    m.units.forEach((u, i) => {
      if (seen.has(u.unitName)) {
        ctx.addIssue({
          code: 'custom',
          path: ['units', i, 'unitName'],
          message: `"${u.unitName}" is listed twice`,
        });
      }
      seen.add(u.unitName);

      // A unit with the same name as the base unit must hold exactly 1 base unit.
      if (u.unitName === m.baseUnit && Number(u.baseQty) !== 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['units', i, 'baseQty'],
          message: `1 ${m.baseUnit} must equal 1 ${m.baseUnit}`,
        });
      }
    });

    if (!m.units.some((u) => u.canSell)) {
      ctx.addIssue({
        code: 'custom',
        path: ['units'],
        message: 'At least one unit must be sellable',
      });
    }

    if (m.minStock && m.minStock.unitName !== m.baseUnit && !seen.has(m.minStock.unitName)) {
      ctx.addIssue({
        code: 'custom',
        path: ['minStock', 'unitName'],
        message: 'Pick the base unit or one of the packaging units',
      });
    }
  });

export const medicineIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const listMedicinesQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  status: z.enum(['active', 'inactive', 'all']).default('active'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const medicineStatusSchema = z.object({
  active: z.boolean(),
});

export type MedicineInput = z.infer<typeof medicineSchema>;
export type UnitInput = z.infer<typeof unitSchema>;
export type ListMedicinesQuery = z.infer<typeof listMedicinesQuerySchema>;