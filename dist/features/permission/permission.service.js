"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listPermission = exports.getPermission = exports.deletePermission = exports.updatePermission = exports.createPermission = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const permission_schema_1 = require("./permission.schema");
const permission_service_1 = require("../../core/services/permission.service");
const filter_parser_1 = require("../../utils/filter-parser");
/** Permission oluşturma use-case'i. */
const createPermission = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('permission/CREATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('permission.create.start', {
            resourceName: data.resourceName,
            action: data.action,
        });
        permission_schema_1.createPermissionCommandSchema.parse(data);
        const permission = await db_1.default.permission.create({ data });
        logger_1.default.info('permission.create.success', { id: permission.id });
        return permission;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Permission');
    }
};
exports.createPermission = createPermission;
/** Permission güncelleme use-case'i. */
const updatePermission = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('permission/UPDATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('permission.update.start', { id: data.id });
        permission_schema_1.updatePermissionCommandSchema.parse(data);
        const { id, ...updateData } = data;
        const permission = await db_1.default.permission.update({
            where: { id },
            data: updateData,
        });
        logger_1.default.info('permission.update.success', { id: permission.id });
        return permission;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Permission');
    }
};
exports.updatePermission = updatePermission;
/** Permission silme use-case'i. */
const deletePermission = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('permission/DELETE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('permission.delete.start', { id });
        await db_1.default.permission.delete({ where: { id } });
        logger_1.default.info('permission.delete.success', { id });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Permission');
    }
};
exports.deletePermission = deletePermission;
/** Tekil permission sorgusu. */
const getPermission = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('permission/READ', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('permission.get.start', { id });
        const permission = await db_1.default.permission.findUnique({ where: { id } });
        if (!permission)
            throw new error_1.HttpError(404, `Permission id:${id} not found`);
        return permission;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Permission');
    }
};
exports.getPermission = getPermission;
// FIXME: yeni dynamic query yapısına göre güncellenecek
/** Permission listeleme. */
const listPermission = async (req) => {
    try {
        (0, permission_service_1.ensurePermission)('permission/QUERY', { allowRoles: ['ADMIN'] });
        const { search, query, page, size, sort } = req.query;
        logger_1.default.debug('permission.list.start', { search, query, page, size, sort });
        const where = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['resourceName', 'action'],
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
            db_1.default.permission.findMany({
                where,
                ...(orderBy ? { orderBy } : {}),
                ...(isPaged ? { skip: (page - 1) * size, take: size } : {}),
            }),
            db_1.default.permission.count({ where }),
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
        logger_1.default.info('permission.list.success', { count: items.length, totalItems });
        return listResult;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Permission');
    }
};
exports.listPermission = listPermission;
//# sourceMappingURL=permission.service.js.map