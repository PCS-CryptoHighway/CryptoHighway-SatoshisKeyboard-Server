"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bullmqConnection = void 0;
exports.bullmqConnection = {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD,
};
//# sourceMappingURL=bullmq.js.map