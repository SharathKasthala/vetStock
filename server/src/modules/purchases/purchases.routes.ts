import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as purchasesService from './purchases.service';
import {
  listPurchasesQuerySchema,
  medicineIdParamSchema,
  purchaseIdParamSchema,
  purchaseSchema,
  type ListPurchasesQuery,
  type PurchaseInput,
} from './purchases.validation';

export const purchasesRouter = Router();

// Purchases are owner-only.
purchasesRouter.use(requireAuth, requireRole('owner'));

/** GET /api/purchases?search=&supplierId=&status=&page=&pageSize= */
purchasesRouter.get('/', validate({ query: listPurchasesQuerySchema }), async (_req, res) => {
  const query = res.locals.query as ListPurchasesQuery;
  res.json({ data: await purchasesService.listPurchases(query) });
});

/** GET /api/purchases/medicine-info/:medicineId — units, GST %, last rate and MRP. */
purchasesRouter.get(
  '/medicine-info/:medicineId',
  validate({ params: medicineIdParamSchema }),
  async (req, res) => {
    const info = await purchasesService.getMedicinePurchaseInfo(Number(req.params.medicineId));
    res.json({ data: info });
  },
);

/** GET /api/purchases/:id — one purchase with its lines and payments. */
purchasesRouter.get('/:id', validate({ params: purchaseIdParamSchema }), async (req, res) => {
  res.json({ data: await purchasesService.getPurchase(Number(req.params.id)) });
});

/** POST /api/purchases — save a new purchase as draft, or confirm it straight away. */
purchasesRouter.post('/', validate({ body: purchaseSchema }), async (req, res) => {
  const purchase = await purchasesService.savePurchase(req.body as PurchaseInput, req.user!);
  res.status(201).json({ data: purchase });
});

/** PUT /api/purchases/:id — edit a draft (and optionally confirm it). */
purchasesRouter.put(
  '/:id',
  validate({ params: purchaseIdParamSchema, body: purchaseSchema }),
  async (req, res) => {
    const purchase = await purchasesService.savePurchase(
      req.body as PurchaseInput,
      req.user!,
      Number(req.params.id),
    );
    res.json({ data: purchase });
  },
);

/** DELETE /api/purchases/:id — delete a draft. */
purchasesRouter.delete('/:id', validate({ params: purchaseIdParamSchema }), async (req, res) => {
  res.json({ data: await purchasesService.deleteDraft(Number(req.params.id)) });
});

/** POST /api/purchases/:id/cancel — cancel a confirmed purchase (stock is taken back out). */
purchasesRouter.post(
  '/:id/cancel',
  validate({ params: purchaseIdParamSchema }),
  async (req, res) => {
    res.json({ data: await purchasesService.cancelPurchase(Number(req.params.id), req.user!) });
  },
);