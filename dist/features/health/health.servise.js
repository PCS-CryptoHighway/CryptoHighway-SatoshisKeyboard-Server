"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkDb = checkDb;
exports.checkFirebaseAdmin = checkFirebaseAdmin;
exports.checkRedis = checkRedis;
const db_1 = __importDefault(require("../../core/config/db"));
const firebase_1 = __importDefault(require("../../core/config/firebase"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const redis_1 = __importDefault(require("../../core/config/redis"));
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