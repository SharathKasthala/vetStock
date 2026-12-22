import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as stockView from './stock-view.service';
import {
  listStockQuerySchema,
  stockMedicineIdParamSchema,
  type ListStockQuery,
} from './inventory.validation';

export const inventoryRouter = Router();

// Any logged-in user can view stock. Cost figures are hidden from billing users.
inventoryRouter.use(requireAuth);

/** GET /api/inventory?search=&categoryId=&filter=all|low|near_expiry|expired|out&page=&pageSize= */
inventoryRouter.get('/', validate({ query: listStockQuerySchema }), async (req, res) => {
  const query = res.locals.query as ListStockQuery;
  res.json({ data: await stockView.listStock(query, req.user!) });
});

/** GET /api/inventory/summary — counts and stock value for the cards at the top. */
inventoryRouter.get('/summary', async (req, res) => {
  res.json({ data: await stockView.getSummary(req.user!) });
});

const batchesQuerySchema = z.object({
  includeEmpty: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

/** GET /api/inventory/:medicineId/batches?includeEmpty=true — batches, oldest expiry first. */
inventoryRouter.get(
  '/:medicineId/batches',
  validate({ params: stockMedicineIdParamSchema, query: batchesQuerySchema }),
  async (req, res) => {
    const { includeEmpty } = res.locals.query as { includeEmpty: boolean };
    const data = await stockView.getMedicineBatches(
      Number(req.params.medicineId),
      includeEmpty,
      req.user!,
    );
    res.json({ data });
  },
);