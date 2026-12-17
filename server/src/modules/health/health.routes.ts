import { Router } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '../../db/client';

export const healthRouter = Router();

/** GET /api/health — confirms the server is up and the database answers. */
healthRouter.get('/', async (_req, res) => {
  let database: 'ok' | 'down' = 'ok';
  let databaseError: string | undefined;

  try {
    await db.execute(sql`select 1`);
  } catch (err) {
    database = 'down';
    databaseError = err instanceof Error ? err.message : String(err);
  }

  res.json({
    data: {
      server: 'ok',
      database,
      databaseError,
      time: new Date().toISOString(),
    },
  });
});
