import { api } from './client';

/** A simple named item used in dropdowns (a category or a manufacturer). */
export type MasterItem = { id: number; name: string };

export type MasterKind = 'categories' | 'manufacturers';

export const listMasters = (kind: MasterKind) => api.get<MasterItem[]>(`/masters/${kind}`);

export const createMaster = (kind: MasterKind, name: string) =>
  api.post<MasterItem>(`/masters/${kind}`, { name });