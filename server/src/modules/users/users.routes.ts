import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import * as usersService from './users.service';
import {
  createUserSchema,
  resetPasswordSchema,
  updateUserSchema,
  userIdParamSchema,
  type CreateUserInput,
  type ResetPasswordInput,
  type UpdateUserInput,
} from './users.validation';

export const usersRouter = Router();

// Every route below: must be logged in AND be an owner.
usersRouter.use(requireAuth, requireRole('owner'));

/** GET /api/users — list all users. */
usersRouter.get('/', async (_req, res) => {
  res.json({ data: await usersService.listUsers() });
});

/** POST /api/users — add a user. */
usersRouter.post('/', validate({ body: createUserSchema }), async (req, res) => {
  const user = await usersService.createUser(req.body as CreateUserInput);
  res.status(201).json({ data: user });
});

/** PATCH /api/users/:id — change name, role or active status. */
usersRouter.patch(
  '/:id',
  validate({ params: userIdParamSchema, body: updateUserSchema }),
  async (req, res) => {
    const id = Number(req.params.id);
    const user = await usersService.updateUser(id, req.body as UpdateUserInput, req.user!);
    res.json({ data: user });
  },
);

/** POST /api/users/:id/reset-password — owner sets a new password for a user. */
usersRouter.post(
  '/:id/reset-password',
  validate({ params: userIdParamSchema, body: resetPasswordSchema }),
  async (req, res) => {
    const id = Number(req.params.id);
    res.json({ data: await usersService.resetPassword(id, req.body as ResetPasswordInput) });
  },
);