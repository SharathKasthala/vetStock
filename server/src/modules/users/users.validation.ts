import { z } from 'zod';

const password = z
  .string({ required_error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .max(200);

const role = z.enum(['owner', 'billing'], {
  errorMap: () => ({ message: 'Role must be owner or billing' }),
});

export const userIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Username must be at least 3 characters')
    .max(60)
    .regex(/^[a-z0-9._-]+$/, 'Use only letters, numbers, dot, dash or underscore'),
  password,
  role,
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    role: role.optional(),
    active: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });

export const resetPasswordSchema = z.object({ password });

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;