import { api } from './client';

export type HealthStatus = {
  server: 'ok';
  database: 'ok' | 'down';
  databaseError?: string;
  time: string;
};

export const getHealth = () => api.get<HealthStatus>('/health');
