"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getActiveDevicesForUsers = exports.revokeDeviceToken = exports.getActiveDeviceTokensByUserId = exports.createOrRefreshDeviceToken = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const validate_1 = require("../../../utils/validate");
const device_schema_1 = require("./device.schema");
const crypto_1 = require("crypto");
const mask = (t) => (0, crypto_1.createHash)('sha256').update(t).digest('hex').slice(0, 8);
const createOrRefreshDeviceToken = async (data) => {
    try {
        const parsed = (0, validate_1.validate)(device_schema_1.createDeviceTokenCommandSchema, data);
        logger_1.default.debug('device.create.start', { userId: parsed.userId, token: mask(parsed.token) });
        const existing = await db_1.default.deviceToken.findUnique({
            where: { token: parsed.token },
            select: { id: true, userId: true },
        });
        if (existing && existing.userId && existing.userId !== parsed.userId) {
            throw new error_1.HttpError(409, 'Device token belongs to another user', undefined, error_1.ErrorCode.CONFLICT);
        }
        // Transaction: ya hepsi başarılı ya hiçbiri
        const result = await db_1.default.$transaction(async (tx) => {
            // 1) Yeni token'ı upsert et (önce bunu yap, başarısız olursa eski tokenlara dokunulmaz)
            const newToken = await tx.deviceToken.upsert({
                where: { token: parsed.token },
                create: parsed,
                update: {
                    ...parsed,
                    lastSeenAt: new Date(),
                    enabled: true,
                    revokedAt: null,
                },
            });
            // 2) Kullanıcının diğer tüm token'larını devre dışı bırak
            await tx.deviceToken.updateMany({
                where: {
                    userId: parsed.userId,
                    id: { not: newToken.id }, // Yeni token hariç
                    enabled: true,
                },
                data: {
                    enabled: false,
                    revokedAt: new Date(),
                },
            });
            return newToken;
        });
        logger_1.default.info('device.create.success', { deviceId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Device');
    }
};
exports.createOrRefreshDeviceToken = createOrRefreshDeviceToken;
const getActiveDeviceTokensByUserId = async (userId) => {
    try {
        const result = await db_1.default.deviceToken.findMany({
            where: { userId, enabled: true, revokedAt: null },
            orderBy: [{ lastSeenAt: 'desc' }, { createdAt: 'desc' }],
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'DeviceToken');
    }
};
exports.getActiveDeviceTokensByUserId = getActiveDeviceTokensByUserId;
const revokeDeviceToken = async (tokenId, reason) => {
    try {
        const res = await db_1.default.deviceToken.update({
            where: { id: tokenId },
            data: { enabled: false, revokedAt: new Date() },
        });
        logger_1.default.info('device.revoke', { tokenId, reason });
        return res;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'DeviceToken');
    }
};
exports.revokeDeviceToken = revokeDeviceToken;
const getActiveDevicesForUsers = async (userIds) => {
    try {
        const result = await db_1.default.deviceToken.findMany({
            where: { userId: { in: userIds }, enabled: true, revokedAt: null },
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'DeviceToken');
    }
};
exports.getActiveDevicesForUsers = getActiveDevicesForUsers;
//# sourceMappingURL=device.service.js.map