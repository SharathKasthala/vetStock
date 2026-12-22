import { z } from 'zod';
import { phoneSchema } from '../customers/customers.validation';

/** Empty strings from the form become null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

const money = (label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine(
      (v) => /^\d{1,10}(\.\d{1,2})?$/.test(v),
      `${label} must be an amount like 5000 or 5000.50`,
    );

export const supplierSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(160),
  /** Same rules as customers: 10-digit mobile, +91 / spaces removed. */
  phone: phoneSchema,
  email: z
    .string()
    .trim()
    .email('Enter a valid email')
    .max(120)
    .or(z.literal(''))
    .nullable()
    .optional()
    .transform((v) => (v ? v.toLowerCase() : null)),
  address: optionalText(500),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/,
      'GSTIN should look like 33ABCDE1234F1Z5',
    )
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  /** 2-digit GST state code. Taken from the GSTIN when one is given. */
  stateCode: z
    .string()
    .trim()
    .regex(/^(\d{2})?$/, 'State code must be 2 digits')
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  /** Days we get to pay each purchase. Left out = 30. */
  creditDays: z.coerce
    .number({ invalid_type_error: 'Credit days must be a number' })
    .int('Credit days must be a whole number')
    .min(0, 'Credit days cannot be negative')
    .max(365, 'Credit days cannot be more than 365')
    .optional(),
  /** Amount already owed to this supplier at go-live. Left out = 0 (or unchanged on edit). */
  openingBalance: money('Opening balance').optional(),
});

export const supplierIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const listSuppliersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  /** "true" = only suppliers we still owe money to. */
  hasDues: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  status: z.enum(['active', 'inactive', 'all']).default('active'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const supplierStatusSchema = z.object({
  active: z.boolean(),
});

export type SupplierInput = z.infer<typeof supplierSchema>;
export type ListSuppliersQuery = z.infer<typeof listSuppliersQuerySchema>;