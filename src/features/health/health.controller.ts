import { Request, Response } from 'express';
import {
  checkActiveMissionWorker,
  checkDb,
  checkFirebaseAdmin,
  checkLiquidationWatcher,
  checkRedis,
} from './health.servise';
import { getStorefrontAudit } from '../purchase/storefront-guard';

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
  // PARA YOLU KALKANI (T0-4): vitrin ihlali durumu 'degraded'e düşürür ama
  // HTTP 200 KALIR — bozuk bir paket API'yi "down" gösteremez (deploy health
  // kapısı ve LB probe'ları 200'e bakar); ihlal ayrıntısı gövdededir.
  const storefrontViolations = getStorefrontAudit()?.violations.length ?? 0;
  const status = allOk
    ? (storefrontViolations > 0 ? 'degraded' : 'ok')
    : coreOk ? 'degraded' : 'error';

  res.status(allOk ? 200 : 503).json({
    status,
    db: db.status,
    firebase: firebase.status,
    redis: redis.status,
    workers: {
      activeMission: activeMissionWorker.status,
      liquidationWatcher: liquidationWatcher.status,
    },
    storefront: storefrontViolations > 0
      ? { status: 'violations', count: storefrontViolations }
      : { status: 'clean' },
    timestamp: new Date().toISOString(),
  });
}
