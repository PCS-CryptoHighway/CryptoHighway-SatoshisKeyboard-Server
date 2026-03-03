"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listConfiguration = exports.getConfiguration = exports.deleteConfiguration = exports.updateConfiguration = exports.createConfiguration = void 0;
exports.getConfigurationByKey = getConfigurationByKey;
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const validate_1 = require("../../utils/validate");
const configuration_schema_1 = require("./configuration.schema");
const permission_service_1 = require("../../core/services/permission.service");
const filter_parser_1 = require("../../utils/filter-parser");
/** Konfigürasyon oluşturma use-case'i. */
const createConfiguration = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('configuration/CREATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('configuration.create.start', { key: data.key });
        const parsed = (0, validate_1.validate)(configuration_schema_1.createConfigurationCommandSchema, data);
        const result = await db_1.default.configuration.create({
            data: {
                key: parsed.key,
                data: parsed.data,
            },
        });
        logger_1.default.info('configuration.create.success', { id: result.id, key: result.key });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Configuration');
    }
};
exports.createConfiguration = createConfiguration;
/** Konfigürasyon güncelleme use-case'i. */
const updateConfiguration = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('configuration/UPDATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('configuration.update.start', { id: data.id });
        const parsed = (0, validate_1.validate)(configuration_schema_1.updateConfigurationCommandSchema, data);
        const result = await db_1.default.configuration.update({
            where: { id: data.id },
            data: parsed,
        });
        logger_1.default.info('configuration.update.success', { id: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Configuration');
    }
};
exports.updateConfiguration = updateConfiguration;
/** Konfigürasyon silme use-case'i. */
const deleteConfiguration = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('configuration/DELETE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('configuration.delete.start', { id });
        const result = await db_1.default.configuration.delete({
            where: { id },
        });
        logger_1.default.info('configuration.delete.success', { id: result.id, key: result.key });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Configuration');
    }
};
exports.deleteConfiguration = deleteConfiguration;
/** Tekil konfigürasyon sorgusu. */
const getConfiguration = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('configuration/READ', { allowRoles: ['ADMIN', 'USER'] });
        logger_1.default.debug('configuration.get.start', { id });
        const result = await db_1.default.configuration.findUnique({
            where: { id },
        });
        if (!result)
            throw new error_1.HttpError(404, `Configuration with id: ${id} is not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Configuration');
    }
};
exports.getConfiguration = getConfiguration;
//FIXME: yeni dynamic query yapısına göre güncellenecek
/**
 * Konfigürasyon listeleme.
 * - `page` ve `size` sağlanırsa sayfalı sonuç döner, aksi halde basit liste.
 */
const listConfiguration = async (req) => {
    const { search, query, page = 1, size = 10, sort } = req.query;
    try {
        (0, permission_service_1.ensurePermission)('configuration/QUERY', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('configuration.list.start', { search, query, page, size, sort });
        const where = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['key'],
        });
        const orderBy = typeof sort === 'string' && sort.length > 0
            ? sort
                .split(',')
                .map(part => part.trim())
                .filter(Boolean)
                .map(part => {
                const [key, dir] = part.split(':');
                return { [key]: (dir?.toLowerCase() === 'asc' ? 'asc' : 'desc') };
            })
            : undefined;
        const isPaged = page !== undefined && size !== undefined;
        const [items, totalItems] = await Promise.all([
            db_1.default.configuration.findMany({
                where,
                ...(orderBy ? { orderBy } : {}),
                ...(isPaged ? { skip: (page - 1) * size, take: size } : {}),
            }),
            db_1.default.configuration.count({ where }),
        ]);
        if (isPaged) {
            const safeSize = Math.max(size, 1);
            const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
            const pageResult = {
                data: items,
                page: page,
                size: safeSize,
                totalItems,
                totalPages,
                hasNextPage: page < totalPages,
                hasPrevPage: page > 1,
            };
            return pageResult;
        }
        const listResult = {
            data: items,
            totalItems,
        };
        logger_1.default.info('configuration.list.success', { count: items.length, totalItems });
        return listResult;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Configuration');
    }
};
exports.listConfiguration = listConfiguration;
/** Anahtara göre konfigürasyon değeri. */
async function getConfigurationByKey(key) {
    try {
        (0, permission_service_1.ensurePermission)('configuration/READ', { allowRoles: ['ADMIN', 'USER'] });
        logger_1.default.debug('configuration.get_by_key.start', { key });
        const row = await db_1.default.configuration.findUnique({ where: { key } });
        if (!row)
            throw new error_1.HttpError(404, `Configuration with key: ${key} is not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        logger_1.default.info('configuration.get_by_key.success', { id: row.id, key: row.key });
        return { key: row.key, data: row.data };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Configuration');
    }
}
//# sourceMappingURL=configuration.service.js.map