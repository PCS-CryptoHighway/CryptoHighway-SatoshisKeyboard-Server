"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.subscriber = exports.publisher = exports.redisOptions = void 0;
exports.initRedis = initRedis;
const redis_1 = require("redis");
const logger_1 = __importDefault(require("./logger"));
const isDev = process.env.NODE_ENV != 'production';
const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
exports.redisOptions = {
    url: redisUrl,
};
/**
 * Ana Redis İstemcisi.
 * Bu, CACHING (GET/SET) ve PUBLISHING (PUBLISH) için kullanılacak.
 */
const redisClient = (0, redis_1.createClient)({
    url: redisUrl,
    socket: {
        reconnectStrategy: isDev ? false : 1000,
    },
});
redisClient.on('error', err => {
    logger_1.default.error(`❌ Redis Client (Main/Cache) Error: ${err}`);
});
/**
 * Ayrı Subscriber İstemcisi.
 * Bu SADECE 'subscribe' komutları için kullanılacak (Worker tarafında).
 */
const subscriber = redisClient.duplicate();
exports.subscriber = subscriber;
subscriber.on('error', err => {
    logger_1.default.error(`❌ Redis Subscriber Error: ${err}`);
});
/**
 * Her iki istemciyi de bağlar.
 * Bu fonksiyon, 'server.ts' ve 'run-worker.ts' içinde çağrılmalı.
 */
async function initRedis() {
    try {
        if (!redisClient.isOpen) {
            await redisClient.connect();
            logger_1.default.info('✅ Redis (Main/Cache/Publisher) connected.');
        }
        if (!subscriber.isOpen) {
            await subscriber.connect();
            logger_1.default.info('✅ Redis Subscriber connected.');
        }
    }
    catch (err) {
        logger_1.default.error('❌ Failed to connect to Redis', { error: err });
        process.exit(1); // Bağlantı yoksa başlama
    }
}
/**
 * Publisher, ana istemci ile aynıdır.
 */
exports.publisher = redisClient;
/**
 * Default export, mevcut cache kodunun bozulmaması için.
 */
exports.default = redisClient;
//# sourceMappingURL=redis.js.map