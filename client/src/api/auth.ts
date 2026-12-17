import { api } from './client';

export type UserRole = 'owner' | 'billing';

export type CurrentUser = {
  id: number;
  name: string;
  username: string;
  role: UserRole;
};

export type LoginInput = {
  username: string;
  password: string;
};

export const login = (input: LoginInput) => api.post<CurrentUser>('/auth/login', input);

export const logout = () => api.post<{ loggedOut: true }>('/auth/logout');

export const getMe = () => api.get<CurrentUser>('/auth/me');