"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.setCache = setCache;
exports.getCache = getCache;
exports.delCache = delCache;
const logger_1 = __importDefault(require("../config/logger"));
const redis_1 = __importDefault(require("../config/redis"));
/**
 * JSON veri için basit Redis önbellek servisi.
 */
async function setCache(key, value, ttlSeconds = 60) {
    logger_1.default.debug('cache.set.request', { key, ttlSeconds });
    const serialized = JSON.stringify(value);
    await redis_1.default.setEx(key, ttlSeconds, serialized);
    logger_1.default.info('cache.set.success', { key });
}
async function getCache(key) {
    logger_1.default.debug('cache.get.request', { key });
    const data = await redis_1.default.get(key);
    if (!data)
        return null;
    return JSON.parse(data);
}
async function delCache(key) {
    logger_1.default.debug('cache.del.request', { key });
    await redis_1.default.del(key);
    logger_1.default.info('cache.del.success', { key });
}
//# sourceMappingURL=redis.service.js.map