import { z } from 'zod';

/** Empty strings from the form become null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

/**
 * Indian mobile number. Spaces, dashes and a leading +91 / 91 / 0 are removed,
 * so "+91 98450-12345" and "9845012345" are the same number.
 */
export const phoneSchema = z
  .string({ required_error: 'Phone is required' })
  .transform((v) => {
    let digits = v.replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    return digits;
  })
  .refine((v) => /^[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit mobile number');

const money = (label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine(
      (v) => /^\d{1,10}(\.\d{1,2})?$/.test(v),
      `${label} must be an amount like 5000 or 5000.50`,
    );

export const customerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(160),
  type: z.enum(['retail', 'wholesale'], {
    errorMap: () => ({ message: 'Type must be retail or wholesale' }),
  }),
  phone: phoneSchema,
  altContact: optionalText(120),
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
  drugLicenceNo: optionalText(60),
  /** Owner only. Empty = no limit. Left out = keep the default / current value. */
  creditLimit: z
    .union([money('Credit limit'), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v === '' ? null : v)),
  /** Owner only. Amount already owed at go-live. */
  openingBalance: money('Opening balance').optional(),
});

export const customerIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const listCustomersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  type: z.enum(['retail', 'wholesale', 'all']).default('all'),
  /** "true" = only customers who owe money. */
  hasDues: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  status: z.enum(['active', 'inactive', 'all']).default('active'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const customerStatusSchema = z.object({
  active: z.boolean(),
});

export type CustomerInput = z.infer<typeof customerSchema>;
export type ListCustomersQuery = z.infer<typeof listCustomersQuerySchema>;