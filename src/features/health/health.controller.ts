import { Request, Response } from 'express';
import { checkDb, checkFirebaseAdmin, checkRedis } from './health.servise';

export async function health(_req: Request, res: Response) {
  const [db, firebase, redis] = await Promise.all([checkDb(), checkFirebaseAdmin(), checkRedis()]);
  const status = db.ok && firebase.ok && redis.ok ? 'ok' : 'error';

  res.status(status === 'ok' ? 200 : 503).json({
    status,
    db: db.status,
    firebase: firebase.status,
    redis: redis.status,
    timestamp: new Date().toISOString(),
  });
}
