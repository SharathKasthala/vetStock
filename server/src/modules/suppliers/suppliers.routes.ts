import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as suppliersService from './suppliers.service';
import {
  listSuppliersQuerySchema,
  supplierIdParamSchema,
  supplierSchema,
  supplierStatusSchema,
  type ListSuppliersQuery,
  type SupplierInput,
} from './suppliers.validation';

export const suppliersRouter = Router();

// Suppliers are owner-only: every route needs an owner login.
suppliersRouter.use(requireAuth, requireRole('owner'));

/** GET /api/suppliers?search=&hasDues=true&status=&page=&pageSize= */
suppliersRouter.get('/', validate({ query: listSuppliersQuerySchema }), async (_req, res) => {
  const query = res.locals.query as ListSuppliersQuery;
  res.json({ data: await suppliersService.listSuppliers(query) });
});

/** GET /api/suppliers/:id — details plus amount we owe and summary numbers. */
suppliersRouter.get('/:id', validate({ params: supplierIdParamSchema }), async (req, res) => {
  res.json({ data: await suppliersService.getSupplier(Number(req.params.id)) });
});

/** GET /api/suppliers/:id/history — the 3 tabs: purchases, items received, payments made. */
suppliersRouter.get(
  '/:id/history',
  validate({ params: supplierIdParamSchema }),
  async (req, res) => {
    res.json({ data: await suppliersService.getSupplierHistory(Number(req.params.id)) });
  },
);

/** POST /api/suppliers — add a supplier (code is generated automatically). */
suppliersRouter.post('/', validate({ body: supplierSchema }), async (req, res) => {
  const supplier = await suppliersService.createSupplier(req.body as SupplierInput, req.user!.id);
  res.status(201).json({ data: supplier });
});

/** PUT /api/suppliers/:id — edit a supplier. */
suppliersRouter.put(
  '/:id',
  validate({ params: supplierIdParamSchema, body: supplierSchema }),
  async (req, res) => {
    const supplier = await suppliersService.updateSupplier(
      Number(req.params.id),
      req.body as SupplierInput,
    );
    res.json({ data: supplier });
  },
);

/** PATCH /api/suppliers/:id/status — activate or deactivate. */
suppliersRouter.patch(
  '/:id/status',
  validate({ params: supplierIdParamSchema, body: supplierStatusSchema }),
  async (req, res) => {
    const row = await suppliersService.setSupplierActive(
      Number(req.params.id),
      (req.body as { active: boolean }).active,
    );
    res.json({ data: row });
  },
);