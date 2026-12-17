import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { createMaster, listMasters, type MasterKind } from './masters.service';

export const mastersRouter = Router();

mastersRouter.use(requireAuth);

const kindParamSchema = z.object({
  kind: z.enum(['categories', 'manufacturers'], {
    errorMap: () => ({ message: 'Must be categories or manufacturers' }),
  }),
});

const createSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
});

/** GET /api/masters/categories  or  /api/masters/manufacturers — any logged-in user. */
mastersRouter.get('/:kind', validate({ params: kindParamSchema }), async (req, res) => {
  res.json({ data: await listMasters(req.params.kind as MasterKind) });
});

/** POST /api/masters/categories  or  /api/masters/manufacturers — owner only. */
mastersRouter.post(
  '/:kind',
  requireRole('owner'),
  validate({ params: kindParamSchema, body: createSchema }),
  async (req, res) => {
    const row = await createMaster(req.params.kind as MasterKind, req.body.name as string);
    res.status(201).json({ data: row });
  },
);