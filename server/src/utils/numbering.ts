import { sql } from 'drizzle-orm';
import type { Tx } from '../db/client';
import { financialYearStart } from './dates';

type DocType = 'invoice' | 'grn';

const formats: Record<DocType, { prefix: string; digits: number }> = {
  invoice: { prefix: 'INV', digits: 5 },
  grn: { prefix: 'GRN', digits: 4 },
};

/** Financial year label for a YYYY-MM-DD date: 2026-12-22 → "26-27", 2027-02-10 → "26-27". */
export function financialYearLabel(date: string): string {
  const startYear = Number(financialYearStart(date).slice(0, 4));
  const yy = (n: number) => String(n % 100).padStart(2, '0');
  return `${yy(startYear)}-${yy(startYear + 1)}`;
}

/**
 * Takes the next number for a document type in the date's financial year,
 * e.g. GRN/26-27/0001 or INV/26-27/00001. Numbers restart every 1 April.
 *
 * Must run inside the same transaction that saves the document, so a failed save
 * doesn't use up a number. The row lock makes two users at once get different numbers.
 */
export async function nextDocumentNumber(tx: Tx, docType: DocType, date: string): Promise<string> {
  const fy = financialYearLabel(date);

  const result = await tx.execute<{ number: number }>(sql`
    insert into document_sequences (doc_type, financial_year, next_number)
    values (${docType}, ${fy}, 2)
    on conflict (doc_type, financial_year)
    do update set next_number = document_sequences.next_number + 1
    returning next_number - 1 as number
  `);

  const number = Number(result.rows[0].number);
  const { prefix, digits } = formats[docType];
  return `${prefix}/${fy}/${String(number).padStart(digits, '0')}`;
}