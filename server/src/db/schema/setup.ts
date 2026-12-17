import { boolean, integer, pgTable, serial, text, uniqueIndex, varchar } from 'drizzle-orm/pg-core';
import { timestamps } from './common';
import { documentType, userRole } from './enums';

/** People who can log in. */
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 120 }).notNull(),
  username: varchar('username', { length: 60 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRole('role').notNull(),
  active: boolean('active').notNull().default(true),
  ...timestamps,
});

/** Single row: business details printed on invoices and app-wide settings. */
export const businessSettings = pgTable('business_settings', {
  id: serial('id').primaryKey(),
  businessName: varchar('business_name', { length: 160 }).notNull(),
  address: text('address').notNull().default(''),
  phone: varchar('phone', { length: 30 }).notNull().default(''),
  gstin: varchar('gstin', { length: 15 }),
  stateCode: varchar('state_code', { length: 2 }).notNull(),
  drugLicenceRetail: varchar('drug_licence_retail', { length: 60 }),
  drugLicenceWholesale: varchar('drug_licence_wholesale', { length: 60 }),
  /** Days before expiry that trigger alerts, e.g. [90, 60, 30]. */
  expiryAlertDays: integer('expiry_alert_days').array().notNull().default([90, 60, 30]),
  ...timestamps,
});

/** Running document numbers per financial year, e.g. INV/26-27/01483. */
export const documentSequences = pgTable(
  'document_sequences',
  {
    id: serial('id').primaryKey(),
    docType: documentType('doc_type').notNull(),
    financialYear: varchar('financial_year', { length: 5 }).notNull(),
    nextNumber: integer('next_number').notNull().default(1),
  },
  (t) => [uniqueIndex('document_sequences_type_fy_uq').on(t.docType, t.financialYear)],
);
