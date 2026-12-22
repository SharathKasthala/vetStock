import Decimal from 'decimal.js';

/**
 * GST and line-total maths, shared by Purchases and Billing.
 * All maths uses exact decimals (decimal.js); results are strings with 2 decimals.
 */

export type LineInput = {
  /** Quantity in the unit being bought/sold (e.g. 5 boxes). */
  qty: string;
  /** Price per unit. Excludes GST unless priceIncludesTax is true. */
  rate: string;
  discountPct: string;
  gstRate: string;
  /** true when the rate already includes GST (e.g. retail MRP pricing). */
  priceIncludesTax?: boolean;
};

export type LineTotals = {
  /** qty × rate */
  gross: string;
  discount: string;
  /** Value before GST. */
  taxable: string;
  /** GST amount for the line. */
  tax: string;
  /** taxable + tax */
  amount: string;
};

const money = (d: Decimal) => d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

/** Works out one line: gross, discount, taxable value, GST and total. */
export function calcLine(line: LineInput): LineTotals {
  const gross = money(new Decimal(line.qty).times(line.rate));
  const discount = money(gross.times(line.discountPct).dividedBy(100));
  const afterDiscount = gross.minus(discount);
  const gstFactor = new Decimal(line.gstRate).dividedBy(100);

  let taxable: Decimal;
  let tax: Decimal;
  if (line.priceIncludesTax) {
    // GST is inside the price: taxable = price ÷ (1 + rate).
    taxable = money(afterDiscount.dividedBy(gstFactor.plus(1)));
    tax = afterDiscount.minus(taxable);
  } else {
    taxable = afterDiscount;
    tax = money(taxable.times(gstFactor));
  }

  return {
    gross: gross.toFixed(2),
    discount: discount.toFixed(2),
    taxable: taxable.toFixed(2),
    tax: tax.toFixed(2),
    amount: taxable.plus(tax).toFixed(2),
  };
}

export type DocumentTotals = {
  gross: string;
  discount: string;
  taxable: string;
  cgst: string;
  sgst: string;
  igst: string;
  /** Difference added to reach a whole rupee (can be negative). */
  roundOff: string;
  /** Grand total, rounded to the nearest rupee. */
  total: string;
};

/**
 * Adds up all lines of a bill and splits the GST:
 * same state → half CGST + half SGST; different state → all IGST.
 */
export function calcTotals(lines: LineTotals[], isInterstate: boolean): DocumentTotals {
  const sum = (key: keyof LineTotals) => lines.reduce((acc, l) => acc.plus(l[key]), new Decimal(0));

  const gross = sum('gross');
  const discount = sum('discount');
  const taxable = sum('taxable');
  const tax = sum('tax');

  let cgst = new Decimal(0);
  let sgst = new Decimal(0);
  let igst = new Decimal(0);
  if (isInterstate) {
    igst = tax;
  } else {
    cgst = money(tax.dividedBy(2));
    sgst = tax.minus(cgst); // any odd paisa goes to SGST so the two always add up
  }

  const exact = taxable.plus(tax);
  const total = exact.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

  return {
    gross: gross.toFixed(2),
    discount: discount.toFixed(2),
    taxable: taxable.toFixed(2),
    cgst: cgst.toFixed(2),
    sgst: sgst.toFixed(2),
    igst: igst.toFixed(2),
    roundOff: total.minus(exact).toFixed(2),
    total: total.toFixed(2),
  };
}