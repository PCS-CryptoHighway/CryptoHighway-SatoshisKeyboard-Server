"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkLiquidationWatcher = exports.checkActiveMissionWorker = void 0;
exports.checkDb = checkDb;
exports.checkFirebaseAdmin = checkFirebaseAdmin;
exports.checkRedis = checkRedis;
const db_1 = __importDefault(require("../../core/config/db"));
const firebase_1 = __importDefault(require("../../core/config/firebase"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const redis_1 = __importDefault(require("../../core/config/redis"));
const activeMission_worker_1 = require("../../workers/activeMission.worker");
const liquidation_watcher_1 = require("../leverage/activeMission/liquidation.watcher");
const HEARTBEAT_STALE_MS = 15_000;
async function checkHeartbeat(key) {
    try {
        const raw = await redis_1.default.get(key);
        if (!raw)
            return { ok: false, status: 'missing' };
        const ts = Number(raw);
        if (!Number.isFinite(ts))
            return { ok: false, status: 'missing' };
        const age = Date.now() - ts;
        if (age > HEARTBEAT_STALE_MS) {
            return { ok: false, status: 'stale', ageMs: age };
        }
        return { ok: true, status: 'alive', ageMs: age };
    }
    catch (error) {
        logger_1.default.error(error);
        return { ok: false, status: 'error' };
    }
}
const checkActiveMissionWorker = () => checkHeartbeat(activeMission_worker_1.ACTIVE_MISSION_WORKER_HEARTBEAT_KEY);
exports.checkActiveMissionWorker = checkActiveMissionWorker;
const checkLiquidationWatcher = () => checkHeartbeat(liquidation_watcher_1.LIQUIDATION_WATCHER_HEARTBEAT_KEY);
exports.checkLiquidationWatcher = checkLiquidationWatcher;
async function checkDb() {
    try {
        await db_1.default.$queryRaw `SELECT 1`;
        return { ok: true, status: 'ok' };
    }
    catch (error) {
        logger_1.default.error(error);
        return { ok: false, status: 'error', error };
    }
}
async function checkFirebaseAdmin() {
    try {
        await firebase_1.default.auth().listUsers(1);
        return { ok: true, status: 'ok' };
    }
    catch (error) {
        logger_1.default.error(error);
        return { ok: false, status: 'error', error };
    }
}
async function checkRedis() {
    try {
        const ok = (await redis_1.default.ping()) === 'PONG';
        return { ok, status: ok };
    }
    catch (error) {
        logger_1.default.error(error);
        return { ok: false, status: 'error', error };
    }
}
//# sourceMappingURL=health.servise.js.map