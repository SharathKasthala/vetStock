import bcrypt from 'bcryptjs';
import { ApiError } from '../../utils/apiError';
import type { AuthUser } from '../../middleware/auth';
import * as repo from './users.repository';
import type { CreateUserInput, ResetPasswordInput, UpdateUserInput } from './users.validation';

export function listUsers() {
  return repo.listUsers();
}

export async function createUser(input: CreateUserInput) {
  if (await repo.usernameExists(input.username)) {
    throw ApiError.conflict('USERNAME_TAKEN', `Username "${input.username}" is already in use`);
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  return repo.insertUser({
    name: input.name,
    username: input.username,
    passwordHash,
    role: input.role,
  });
}

export async function updateUser(id: number, input: UpdateUserInput, currentUser: AuthUser) {
  const existing = await repo.findUserById(id);
  if (!existing) throw ApiError.notFound('User not found');

  const isSelf = id === currentUser.id;
  const removingOwnerAccess =
    existing.role === 'owner' &&
    existing.active &&
    (input.active === false || (input.role !== undefined && input.role !== 'owner'));

  // You can't lock yourself out.
  if (isSelf && (input.active === false || (input.role && input.role !== currentUser.role))) {
    throw ApiError.badRequest('You cannot deactivate yourself or change your own role');
  }

  // There must always be at least one active owner.
  if (removingOwnerAccess && (await repo.countOtherActiveOwners(id)) === 0) {
    throw ApiError.badRequest('There must be at least one active owner');
  }

  return repo.updateUser(id, input);
}

export async function resetPassword(id: number, input: ResetPasswordInput) {
  const existing = await repo.findUserById(id);
  if (!existing) throw ApiError.notFound('User not found');

  const passwordHash = await bcrypt.hash(input.password, 10);
  await repo.updateUser(id, { passwordHash });
  return { id, passwordReset: true };
}