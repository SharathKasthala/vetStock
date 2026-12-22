import { boolean, integer, pgTable, serial, text, varchar } from 'drizzle-orm/pg-core';
import { createdById, money, timestamps } from './common';
import { customerType } from './enums';
import { users } from './setup';

export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  /** SUP-0001, SUP-0002… set automatically from the id. */
  code: varchar('code', { length: 20 }).unique(),
  name: varchar('name', { length: 160 }).notNull(),
  /** 10-digit mobile number, required and unique (one supplier per phone). */
  phone: varchar('phone', { length: 10 }).notNull().unique(),
  email: varchar('email', { length: 120 }),
  address: text('address'),
  gstin: varchar('gstin', { length: 15 }),
  stateCode: varchar('state_code', { length: 2 }),
  /** Days we get to pay; a purchase's due date = invoice date + credit days. */
  creditDays: integer('credit_days').notNull().default(30),
  /** Amount already owed to this supplier at go-live (optional). */
  openingBalance: money('opening_balance').notNull().default('0'),
  active: boolean('active').notNull().default(true),
  createdBy: createdById().references(() => users.id),
  ...timestamps,
});

export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  code: varchar('code', { length: 20 }).unique(),
  name: varchar('name', { length: 160 }).notNull(),
  type: customerType('type').notNull().default('retail'),
  /** 10-digit mobile number, required and unique (one customer per phone). */
  phone: varchar('phone', { length: 10 }).notNull().unique(),
  altContact: varchar('alt_contact', { length: 120 }),
  address: text('address'),
  gstin: varchar('gstin', { length: 15 }),
  stateCode: varchar('state_code', { length: 2 }),
  drugLicenceNo: varchar('drug_licence_no', { length: 60 }),
  /** Maximum amount the customer may owe. Null = no limit. */
  creditLimit: money('credit_limit').default('100000.00'),
  /** Amount this customer already owed at go-live (optional). */
  openingBalance: money('opening_balance').notNull().default('0'),
  active: boolean('active').notNull().default(true),
  createdBy: createdById().references(() => users.id),
  ...timestamps,
});