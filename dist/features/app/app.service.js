"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAppInfoByPlatform = exports.updateAppInfo = exports.createAppInfo = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const validate_1 = require("../../utils/validate");
const app_schema_1 = require("./app.schema");
const permission_service_1 = require("../../core/services/permission.service");
/** AppInfo oluşturma use-case'i. */
const createAppInfo = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('appInfo/CREATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('appInfo.create.start', { platform: data.platform });
        const parsed = (0, validate_1.validate)(app_schema_1.createAppInfoCommandSchema, data);
        // Aynı platform için zaten kayıt var mı kontrol et
        const existing = await db_1.default.appInfo.findFirst({
            where: { platform: parsed.platform },
        });
        if (existing) {
            throw new error_1.HttpError(409, `AppInfo for platform ${parsed.platform} already exists`, undefined, error_1.ErrorCode.ENTITY_ALREADY_EXISTS);
        }
        const result = await db_1.default.appInfo.create({
            data: {
                platform: parsed.platform,
                minVersion: parsed.minVersion,
                currentVersion: parsed.currentVersion,
            },
        });
        logger_1.default.info('appInfo.create.success', { id: result.id, platform: result.platform });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'AppInfo');
    }
};
exports.createAppInfo = createAppInfo;
/** AppInfo güncelleme use-case'i. */
const updateAppInfo = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('appInfo/UPDATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('appInfo.update.start', { platform: data.platform });
        const parsed = (0, validate_1.validate)(app_schema_1.updateAppInfoCommandSchema, data);
        // Platforma göre kayıt bul
        const existing = await db_1.default.appInfo.findFirst({
            where: { platform: parsed.platform },
        });
        if (!existing) {
            throw new error_1.HttpError(404, `AppInfo for platform ${parsed.platform} not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        }
        const result = await db_1.default.appInfo.update({
            where: { id: existing.id },
            data: {
                ...(parsed.minVersion !== undefined && { minVersion: parsed.minVersion }),
                ...(parsed.currentVersion !== undefined && { currentVersion: parsed.currentVersion }),
            },
        });
        logger_1.default.info('appInfo.update.success', { id: result.id, platform: result.platform });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'AppInfo');
    }
};
exports.updateAppInfo = updateAppInfo;
/** Platforma göre AppInfo getirme use-case'i. */
const getAppInfoByPlatform = async (platform) => {
    try {
        logger_1.default.debug('appInfo.getByPlatform.start', { platform });
        const result = await db_1.default.appInfo.findFirst({
            where: { platform },
        });
        if (!result) {
            throw new error_1.HttpError(404, `AppInfo for platform ${platform} not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        }
        logger_1.default.info('appInfo.getByPlatform.success', { id: result.id, platform: result.platform });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'AppInfo');
    }
};
exports.getAppInfoByPlatform = getAppInfoByPlatform;
//# sourceMappingURL=app.service.js.map