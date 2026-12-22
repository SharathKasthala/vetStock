/**
 * Loads sample data for development and demos.
 * Run: npm run db:seed   (safe to run once; it stops if data already exists)
 *
 * All names, numbers and prices below are SAMPLE data only.
 */
import bcrypt from 'bcryptjs';
import { env } from '../../config/env';
import { db, pool } from '../client';
import {
  batches,
  businessSettings,
  categories,
  customers,
  documentSequences,
  manufacturers,
  medicines,
  medicineUnits,
  stockMovements,
  suppliers,
  users,
} from '../schema/index';

const existing = await db.select({ id: users.id }).from(users).limit(1);
if (existing.length > 0) {
  console.log('Seed skipped: data already exists. Use "npm run db:reset" for a clean start.');
  await pool.end();
  process.exit(0);
}

const ownerPassword = env.SEED_OWNER_PASSWORD ?? 'ChangeMe@123';

await db.transaction(async (tx) => {
  // ---- Users ----
  const [owner] = await tx
    .insert(users)
    .values([
      {
        name: 'Owner',
        username: 'owner',
        passwordHash: await bcrypt.hash(ownerPassword, 10),
        role: 'owner',
      },
      {
        name: 'Billing Staff',
        username: 'billing',
        passwordHash: await bcrypt.hash(ownerPassword, 10),
        role: 'billing',
      },
    ])
    .returning();

  // ---- Business settings & numbering ----
  await tx.insert(businessSettings).values({
    businessName: '[BUSINESS NAME]',
    address: '[ADDRESS]',
    phone: '[PHONE]',
    gstin: null,
    stateCode: '33',
    drugLicenceRetail: '[RETAIL DL NO.]',
    drugLicenceWholesale: '[WHOLESALE DL NO.]',
  });

  await tx.insert(documentSequences).values([
    { docType: 'invoice', financialYear: '26-27', nextNumber: 1 },
    { docType: 'grn', financialYear: '26-27', nextNumber: 1 },
  ]);

  // ---- Categories & manufacturers ----
  const cats = await tx
    .insert(categories)
    .values([
      { name: 'Veterinary Injectables' },
      { name: 'Tablets & Boluses' },
      { name: 'Growth Syrups & Liquids' },
      { name: 'Nutritional Supplements' },
      { name: 'Powders' },
      { name: 'Mineral Mixtures' },
      { name: 'Vaccines & Biologicals' },
      { name: 'Other Veterinary Medicines' },
    ])
    .returning();
  const cat = Object.fromEntries(cats.map((c) => [c.name, c.id]));

  const mfrs = await tx
    .insert(manufacturers)
    .values([{ name: 'Sample Pharma Ltd' }, { name: 'Sample Animal Health Co' }])
    .returning();

  // ---- Medicines with packaging units ----
  type UnitSeed = { unitName: string; baseQty: string; retail: string; wholesale: string };
  type MedSeed = {
    code: string;
    name: string;
    category: string;
    hsn: string;
    gstRate: string;
    baseUnit: string;
    canSplit: boolean;
    minStock: string;
    units: UnitSeed[];
    opening: {
      batchNo: string;
      expiry: string;
      baseQty: string;
      mrp: string;
      mrpUnit: string;
      costPerBase: string;
    }[];
  };

  const meds: MedSeed[] = [
    {
      code: 'ABZ',
      name: 'Albendazole Bolus 3g',
      category: 'Tablets & Boluses',
      hsn: '3004',
      gstRate: '12',
      baseUnit: 'bolus',
      canSplit: true,
      minStock: '200',
      units: [
        { unitName: 'strip', baseQty: '10', retail: '70.00', wholesale: '58.00' },
        { unitName: 'box', baseQty: '100', retail: '680.00', wholesale: '560.00' },
      ],
      opening: [
        {
          batchNo: 'ABZ-1104',
          expiry: '2027-02-27',
          baseQty: '400',
          mrp: '70.00',
          mrpUnit: 'strip',
          costPerBase: '5.20',
        },
        {
          batchNo: 'ABZ-1187',
          expiry: '2027-09-30',
          baseQty: '600',
          mrp: '70.00',
          mrpUnit: 'strip',
          costPerBase: '5.30',
        },
      ],
    },
    {
      code: 'CAL',
      name: 'Calcium Liquid 1L',
      category: 'Growth Syrups & Liquids',
      hsn: '2309',
      gstRate: '5',
      baseUnit: 'bottle',
      canSplit: false,
      minStock: '24',
      units: [{ unitName: 'bottle', baseQty: '1', retail: '210.00', wholesale: '180.00' }],
      opening: [
        {
          batchNo: 'CAL-0921',
          expiry: '2026-12-28',
          baseQty: '22',
          mrp: '210.00',
          mrpUnit: 'bottle',
          costPerBase: '150.00',
        },
        {
          batchNo: 'CAL-1044',
          expiry: '2027-10-31',
          baseQty: '48',
          mrp: '215.00',
          mrpUnit: 'bottle',
          costPerBase: '152.00',
        },
      ],
    },
    {
      code: 'MLX',
      name: 'Meloxicam Inj 30ml',
      category: 'Veterinary Injectables',
      hsn: '3004',
      gstRate: '12',
      baseUnit: 'vial',
      canSplit: true,
      minStock: '15',
      units: [
        { unitName: 'vial', baseQty: '1', retail: '95.00', wholesale: '78.00' },
        { unitName: 'box', baseQty: '5', retail: '470.00', wholesale: '385.00' },
      ],
      opening: [
        {
          batchNo: 'MLX-551',
          expiry: '2027-01-19',
          baseQty: '30',
          mrp: '95.00',
          mrpUnit: 'vial',
          costPerBase: '68.00',
        },
        {
          batchNo: 'MLX-602',
          expiry: '2027-06-30',
          baseQty: '40',
          mrp: '95.00',
          mrpUnit: 'vial',
          costPerBase: '69.00',
        },
      ],
    },
    {
      code: 'MMX',
      name: 'Mineral Mixture 1kg',
      category: 'Mineral Mixtures',
      hsn: '2309',
      gstRate: '5',
      baseUnit: 'kg',
      canSplit: false,
      minStock: '20',
      units: [{ unitName: 'bag', baseQty: '1', retail: '120.00', wholesale: '100.00' }],
      opening: [
        {
          batchNo: 'MMX-310',
          expiry: '2027-08-31',
          baseQty: '6',
          mrp: '120.00',
          mrpUnit: 'bag',
          costPerBase: '82.00',
        },
      ],
    },
    {
      code: 'IVM',
      name: 'Ivermectin Inj 50ml',
      category: 'Veterinary Injectables',
      hsn: '3004',
      gstRate: '12',
      baseUnit: 'vial',
      canSplit: true,
      minStock: '10',
      units: [
        { unitName: 'vial', baseQty: '1', retail: '240.00', wholesale: '205.00' },
        { unitName: 'box', baseQty: '10', retail: '2350.00', wholesale: '2000.00' },
      ],
      opening: [],
    },
  ];

  for (const [i, m] of meds.entries()) {
    const [medicine] = await tx
      .insert(medicines)
      .values({
        code: m.code,
        name: m.name,
        categoryId: cat[m.category],
        manufacturerId: mfrs[i % mfrs.length].id,
        hsn: m.hsn,
        gstRate: m.gstRate,
        baseUnit: m.baseUnit,
        canSplit: m.canSplit,
        minStock: m.minStock,
        createdBy: owner.id,
      })
      .returning();

    const units = await tx
      .insert(medicineUnits)
      .values(
        m.units.map((u) => ({
          medicineId: medicine.id,
          unitName: u.unitName,
          baseQty: u.baseQty,
          retailPrice: u.retail,
          wholesalePrice: u.wholesale,
        })),
      )
      .returning();
    const unitId = Object.fromEntries(units.map((u) => [u.unitName, u.id]));

    // Opening stock: one batch + one 'opening' stock movement each.
    for (const o of m.opening) {
      const [batch] = await tx
        .insert(batches)
        .values({
          medicineId: medicine.id,
          batchNo: o.batchNo,
          expiryDate: o.expiry,
          mrp: o.mrp,
          mrpUnitId: unitId[o.mrpUnit],
          costPerBase: o.costPerBase,
          qtyReceived: o.baseQty,
          qtyAvailable: o.baseQty,
          createdBy: owner.id,
        })
        .returning();

      await tx.insert(stockMovements).values({
        batchId: batch.id,
        medicineId: medicine.id,
        type: 'opening',
        qtyChange: o.baseQty,
        refType: 'opening_stock',
        note: 'Opening stock (sample data)',
        createdBy: owner.id,
      });
    }
  }

    // ---- Suppliers (phones are sample numbers; each must be unique) ----
  await tx.insert(suppliers).values([
    {
      code: 'SUP-0001',
      name: 'Sample Vet Distributors',
      phone: '9100000001',
      address: '[ADDRESS]',
      stateCode: '33',
      creditDays: 30,
      createdBy: owner.id,
    },
    {
      code: 'SUP-0002',
      name: 'Sample Agro Minerals',
      phone: '9100000002',
      address: '[ADDRESS]',
      stateCode: '33',
      creditDays: 15,
      createdBy: owner.id,
    },
  ]);

    // ---- Customers (phones are sample numbers; each must be unique) ----
  await tx.insert(customers).values([
    {
      code: 'CUST-0001',
      name: 'Sample Wholesale Agency',
      type: 'wholesale',
      phone: '9000000001',
      address: '[ADDRESS]',
      stateCode: '33',
      drugLicenceNo: '[DL NO.]',
      creditLimit: '100000.00',
      createdBy: owner.id,
    },
    {
      code: 'CUST-0002',
      name: 'Sample Dairy Farm',
      type: 'wholesale',
      phone: '9000000002',
      address: '[ADDRESS]',
      stateCode: '33',
      creditLimit: '50000.00',
      createdBy: owner.id,
    },
    {
      code: 'CUST-0003',
      name: 'Sample Retail Customer',
      type: 'retail',
      phone: '9000000003',
      address: '[VILLAGE]',
      stateCode: '33',
      createdBy: owner.id,
    },
  ]);
});

console.log('Seed complete.');
console.log(`  Owner login:   owner / ${ownerPassword}`);
console.log(`  Billing login: billing / ${ownerPassword}`);
await pool.end();
