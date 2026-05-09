"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.health = health;
const health_servise_1 = require("./health.servise");
async function health(_req, res) {
    const [db, firebase, redis, activeMissionWorker, liquidationWatcher] = await Promise.all([
        (0, health_servise_1.checkDb)(),
        (0, health_servise_1.checkFirebaseAdmin)(),
        (0, health_servise_1.checkRedis)(),
        (0, health_servise_1.checkActiveMissionWorker)(),
        (0, health_servise_1.checkLiquidationWatcher)(),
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
//# sourceMappingURL=health.controller.js.map