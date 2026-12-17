import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as medicinesService from './medicines.service';
import {
  listMedicinesQuerySchema,
  medicineIdParamSchema,
  medicineSchema,
  medicineStatusSchema,
  type ListMedicinesQuery,
  type MedicineInput,
} from './medicines.validation';

export const medicinesRouter = Router();

medicinesRouter.use(requireAuth);

/** GET /api/medicines?search=&categoryId=&status=active|inactive|all&page=&pageSize= — any user. */
medicinesRouter.get('/', validate({ query: listMedicinesQuerySchema }), async (_req, res) => {
  const query = res.locals.query as ListMedicinesQuery;
  res.json({ data: await medicinesService.listMedicines(query) });
});

/** GET /api/medicines/:id — one medicine with its packaging units. Any user. */
medicinesRouter.get('/:id', validate({ params: medicineIdParamSchema }), async (req, res) => {
  res.json({ data: await medicinesService.getMedicine(Number(req.params.id)) });
});

/** POST /api/medicines — add a medicine with its units. Owner only. */
medicinesRouter.post(
  '/',
  requireRole('owner'),
  validate({ body: medicineSchema }),
  async (req, res) => {
    const medicine = await medicinesService.createMedicine(req.body as MedicineInput, req.user!.id);
    res.status(201).json({ data: medicine });
  },
);

/** PUT /api/medicines/:id — save the whole form (details + units). Owner only. */
medicinesRouter.put(
  '/:id',
  requireRole('owner'),
  validate({ params: medicineIdParamSchema, body: medicineSchema }),
  async (req, res) => {
    const medicine = await medicinesService.updateMedicine(
      Number(req.params.id),
      req.body as MedicineInput,
    );
    res.json({ data: medicine });
  },
);

/** PATCH /api/medicines/:id/status — activate or deactivate. Owner only. */
medicinesRouter.patch(
  '/:id/status',
  requireRole('owner'),
  validate({ params: medicineIdParamSchema, body: medicineStatusSchema }),
  async (req, res) => {
    const row = await medicinesService.setMedicineActive(
      Number(req.params.id),
      (req.body as { active: boolean }).active,
    );
    res.json({ data: row });
  },
);