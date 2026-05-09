import { Request, Response } from 'express';
import {
  checkActiveMissionWorker,
  checkDb,
  checkFirebaseAdmin,
  checkLiquidationWatcher,
  checkRedis,
} from './health.servise';

export async function health(_req: Request, res: Response) {
  const [db, firebase, redis, activeMissionWorker, liquidationWatcher] =
    await Promise.all([
      checkDb(),
      checkFirebaseAdmin(),
      checkRedis(),
      checkActiveMissionWorker(),
      checkLiquidationWatcher(),
    ]);

  // Core dependencies must all be ok. Worker liveness is reported but at
  // least ONE liquidation path (worker OR watcher) must be alive — otherwise
  // margin-exhausted positions would not auto-close.
  const coreOk = db.ok && firebase.ok && redis.ok;
  const liquidationOk = activeMissionWorker.ok || liquidationWatcher.ok;
  const allOk = coreOk && liquidationOk;
  const status = allOk ? 'ok' : coreOk ? 'degraded' : 'error';

  res.status(allOk ? 200 : 503).json({
    status,
    db: db.status,
    firebase: firebase.status,
    redis: redis.status,
    workers: {
      activeMission: activeMissionWorker.status,
      liquidationWatcher: liquidationWatcher.status,
    },
    timestamp: new Date().toISOString(),
  });
}
