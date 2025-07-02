import { Request, Response } from 'express';
import { checkDb, checkFirebaseAdmin } from './health.servise';

export async function health(_req: Request, res: Response) {
  const [db, firebase] = await Promise.all([checkDb(), checkFirebaseAdmin()]);
  const status = db.ok && firebase.ok ? 'ok' : 'error';

  res.status(status === 'ok' ? 200 : 503).json({
    status,
    db: db.status,
    firebase: firebase.status,
    timestamp: new Date().toISOString(),
  });
}
