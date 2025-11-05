"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.health = health;
const health_servise_1 = require("./health.servise");
async function health(_req, res) {
    const [db, firebase, redis] = await Promise.all([(0, health_servise_1.checkDb)(), (0, health_servise_1.checkFirebaseAdmin)(), (0, health_servise_1.checkRedis)()]);
    const status = db.ok && firebase.ok && redis.ok ? 'ok' : 'error';
    res.status(status === 'ok' ? 200 : 503).json({
        status,
        db: db.status,
        firebase: firebase.status,
        redis: redis.status,
        timestamp: new Date().toISOString(),
    });
}
//# sourceMappingURL=health.controller.js.map