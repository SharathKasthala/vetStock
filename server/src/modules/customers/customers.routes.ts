import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as customersService from './customers.service';
import {
  customerIdParamSchema,
  customerSchema,
  customerStatusSchema,
  listCustomersQuerySchema,
  type CustomerInput,
  type ListCustomersQuery,
} from './customers.validation';

export const customersRouter = Router();

// Owner and billing staff can view, add and edit customers.
// Credit limit and opening balance are owner-only (checked in the service).
customersRouter.use(requireAuth);

/** GET /api/customers?search=&type=&hasDues=true&status=&page=&pageSize= */
customersRouter.get('/', validate({ query: listCustomersQuerySchema }), async (_req, res) => {
  const query = res.locals.query as ListCustomersQuery;
  res.json({ data: await customersService.listCustomers(query) });
});

/** GET /api/customers/:id — details plus pending amount and summary numbers. */
customersRouter.get('/:id', validate({ params: customerIdParamSchema }), async (req, res) => {
  res.json({ data: await customersService.getCustomer(Number(req.params.id)) });
});

/** GET /api/customers/:id/history — the 3 tabs: items bought, bills, payments. */
customersRouter.get(
  '/:id/history',
  validate({ params: customerIdParamSchema }),
  async (req, res) => {
    res.json({ data: await customersService.getCustomerHistory(Number(req.params.id)) });
  },
);

/** POST /api/customers — add a customer (code is generated automatically). */
customersRouter.post('/', validate({ body: customerSchema }), async (req, res) => {
  const customer = await customersService.createCustomer(req.body as CustomerInput, req.user!);
  res.status(201).json({ data: customer });
});

/** PUT /api/customers/:id — edit a customer. */
customersRouter.put(
  '/:id',
  validate({ params: customerIdParamSchema, body: customerSchema }),
  async (req, res) => {
    const customer = await customersService.updateCustomer(
      Number(req.params.id),
      req.body as CustomerInput,
      req.user!,
    );
    res.json({ data: customer });
  },
);

/** PATCH /api/customers/:id/status — activate or deactivate. Owner only. */
customersRouter.patch(
  '/:id/status',
  requireRole('owner'),
  validate({ params: customerIdParamSchema, body: customerStatusSchema }),
  async (req, res) => {
    const row = await customersService.setCustomerActive(
      Number(req.params.id),
      (req.body as { active: boolean }).active,
    );
    res.json({ data: row });
  },
);