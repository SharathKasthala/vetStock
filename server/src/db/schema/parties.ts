import { boolean, pgTable, serial, text, varchar } from 'drizzle-orm/pg-core';
import { createdById, money, timestamps } from './common';
import { customerType } from './enums';
import { users } from './setup';

export const suppliers = pgTable('suppliers', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 160 }).notNull(),
  phone: varchar('phone', { length: 30 }),
  email: varchar('email', { length: 120 }),
  address: text('address'),
  gstin: varchar('gstin', { length: 15 }),
  stateCode: varchar('state_code', { length: 2 }),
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
  phone: varchar('phone', { length: 30 }),
  altContact: varchar('alt_contact', { length: 120 }),
  address: text('address'),
  gstin: varchar('gstin', { length: 15 }),
  stateCode: varchar('state_code', { length: 2 }),
  drugLicenceNo: varchar('drug_licence_no', { length: 60 }),
  /** Null = no limit set. */
  creditLimit: money('credit_limit'),
  /** Amount this customer already owed at go-live (optional). */
  openingBalance: money('opening_balance').notNull().default('0'),
  active: boolean('active').notNull().default(true),
  createdBy: createdById().references(() => users.id),
  ...timestamps,
});
