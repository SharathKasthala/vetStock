import { z } from 'zod';

/** Decimal values travel as strings so they stay exact. Numbers are accepted too. */
const decimal = (maxDecimals: number, label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => new RegExp(`^\\d{1,10}(\\.\\d{1,${maxDecimals}})?$`).test(v), {
      message: `${label} must be a number (up to ${maxDecimals} decimals)`,
    });

const isoDate = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} must be a date`)
    .refine((v) => !Number.isNaN(Date.parse(v)), `${label} is not a valid date`);

const optionalDate = (label: string) =>
  z
    .union([isoDate(label), z.literal(''), z.null()])
    .optional()
    .transform((v) => (v ? v : null));

/** One line of the supplier's bill. */
export const purchaseLineSchema = z
  .object({
    medicineId: z.number({ required_error: 'Pick a medicine' }).int().positive(),
    /** Unit bought in (box, strip…). Must belong to the medicine. */
    unitId: z.number({ required_error: 'Pick a unit' }).int().positive(),
    batchNo: z
      .string({ required_error: 'Batch no. is required' })
      .trim()
      .toUpperCase()
      .min(1, 'Batch no. is required')
      .max(40),
    mfgDate: optionalDate('Mfg date'),
    expiryDate: isoDate('Expiry date'),
    qty: decimal(3, 'Quantity').refine((v) => !(Number(v) <= 0), 'Quantity must be above 0'),
    freeQty: decimal(3, 'Free quantity').default('0'),
    /** Purchase rate per unit, WITHOUT GST. */
    rate: decimal(2, 'Rate'),
    /** MRP printed on the pack, and the unit it is printed for (e.g. ₹70 per strip). */
    mrp: decimal(2, 'MRP').refine((v) => !(Number(v) <= 0), 'MRP is required'),
    mrpUnitId: z.number({ required_error: 'Pick the MRP unit' }).int().positive(),
    discountPct: decimal(2, 'Discount %')
      .default('0')
      .refine((v) => !(Number(v) > 100), 'Discount % cannot be more than 100'),
    gstRate: decimal(2, 'GST %').refine((v) => !(Number(v) > 40), 'GST % looks too high'),
  })
  .superRefine((l, ctx) => {
    if (l.mfgDate && l.mfgDate >= l.expiryDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['mfgDate'],
        message: 'Mfg date must be before expiry',
      });
    }
  });

export const purchaseSchema = z
  .object({
    supplierId: z.number({ required_error: 'Pick a supplier' }).int().positive(),
    supplierInvoiceNo: z
      .string({ required_error: 'Supplier invoice no. is required' })
      .trim()
      .min(1, 'Supplier invoice no. is required')
      .max(60),
    invoiceDate: isoDate('Invoice date'),
    receivedDate: isoDate('Received date'),
    notes: z
      .string()
      .trim()
      .max(500)
      .nullable()
      .optional()
      .transform((v) => (v ? v : null)),
    lines: z.array(purchaseLineSchema).min(1, 'Add at least one medicine'),
    /** true = confirm receipt now (adds stock); false = save as draft. */
    confirm: z.boolean().default(false),
    /** Money paid to the supplier at receipt. Only used when confirming. */
    payment: z
      .object({
        amount: decimal(2, 'Amount paid').refine(
          (v) => !(Number(v) <= 0),
          'Amount must be above 0',
        ),
        mode: z.enum(['cash', 'upi', 'card', 'bank_transfer'], {
          errorMap: () => ({ message: 'Pick a payment method' }),
        }),
        reference: z
          .string()
          .trim()
          .max(80)
          .nullable()
          .optional()
          .transform((v) => (v ? v : null)),
      })
      .nullable()
      .optional(),
  })
  .superRefine((p, ctx) => {
    if (p.receivedDate < p.invoiceDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['receivedDate'],
        message: 'Received date cannot be before the invoice date',
      });
    }

    // The same batch of the same medicine must not be listed twice on one bill.
    const seen = new Set<string>();
    p.lines.forEach((l, i) => {
      const key = `${l.medicineId}|${l.batchNo}`;
      if (seen.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: ['lines', i, 'batchNo'],
          message: 'This batch is already listed above. Combine the quantities into one line',
        });
      }
      seen.add(key);

      // Can't receive stock that is already expired.
      if (l.expiryDate <= p.receivedDate) {
        ctx.addIssue({
          code: 'custom',
          path: ['lines', i, 'expiryDate'],
          message: 'This batch is already expired',
        });
      }
    });
  });

export const purchaseIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const listPurchasesQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  supplierId: z.coerce.number().int().positive().optional(),
  status: z.enum(['draft', 'confirmed', 'cancelled', 'all']).default('all'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const medicineIdParamSchema = z.object({
  medicineId: z.coerce.number().int().positive(),
});

export type PurchaseInput = z.infer<typeof purchaseSchema>;
export type PurchaseLineInput = z.infer<typeof purchaseLineSchema>;
export type ListPurchasesQuery = z.infer<typeof listPurchasesQuerySchema>;