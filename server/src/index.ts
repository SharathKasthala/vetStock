import { env } from './config/env';
import { pool } from './db/client';
import { createApp } from './app';
import { startExpiryJob } from './modules/inventory/expiry.job';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`VetStock API running on http://localhost:${env.PORT}/api`);
});

// Marks expired batches now and every hour, so they can't be sold.
const stopExpiryJob = startExpiryJob();

async function shutdown(signal: string) {
  console.log(`${signal} received, shutting down...`);
  stopExpiryJob();
  server.close();
  await pool.end();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));