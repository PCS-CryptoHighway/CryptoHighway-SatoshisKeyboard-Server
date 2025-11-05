"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRoleUsers = exports.getRolePermissions = exports.deleteRolePermissions = exports.addRolePermissions = exports.listRole = exports.getRole = exports.deleteRole = exports.updateRole = exports.createRole = void 0;
exports.assignRole = assignRole;
const db_1 = __importDefault(require("../../core/config/db"));
const validate_1 = require("../../utils/validate");
const role_schema_1 = require("./role.schema");
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const logger_1 = __importDefault(require("../../core/config/logger"));
const permission_service_1 = require("../../core/services/permission.service");
/** Rol oluşturma use-case'i. */
const createRole = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('role/CREATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('role.create.start', { name: data?.name });
        (0, validate_1.validate)(role_schema_1.createRoleCommandSchema, data);
        const result = await db_1.default.role.create({
            data,
        });
        logger_1.default.info('role.create.success', { roleId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Role');
    }
};
exports.createRole = createRole;
/** Rol güncelleme use-case'i. */
const updateRole = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('role/UPDATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('role.update.start', { id: data?.id });
        (0, validate_1.validate)(role_schema_1.updateRoleCommandSchema, data);
        const result = await db_1.default.role.update({
            where: { id: data.id },
            data: data,
        });
        logger_1.default.info('role.update.success', { roleId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Role');
    }
};
exports.updateRole = updateRole;
/** Rol silme use-case'i. */
const deleteRole = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('role/DELETE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('role.delete.start', { id });
        const result = await db_1.default.role.delete({
            where: { id },
        });
        logger_1.default.info('role.delete.success', { roleId: result.id });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Role');
    }
};
exports.deleteRole = deleteRole;
/** Tekil rol sorgusu. */
const getRole = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('role/READ', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('role.get.start', { id });
        const result = await db_1.default.role.findUnique({
            where: { id },
        });
        if (!result)
            throw new error_1.HttpError(404, `role with id: ${id} is not found`);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Role');
    }
};
exports.getRole = getRole;
// FIXME: yeni dynamic querye göre güncellenecek
/** Rol listeleme. */
const listRole = async (req) => {
    const { search, query, page, size, sort } = req.query;
    try {
        (0, permission_service_1.ensurePermission)('role/QUERY', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('role.list.start', { search, query, page, size, sort });
        const isPaged = page !== undefined && size !== undefined;
        const [items, totalItems] = await Promise.all([
            db_1.default.role.findMany({
                ...(isPaged ? { skip: (page - 1) * size, take: size } : {}),
            }),
            db_1.default.role.count(),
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
        logger_1.default.info('role.list.success', { count: items.length, totalItems });
        return listResult;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Role');
    }
};
exports.listRole = listRole;
/** Role permission ekleme. */
const addRolePermissions = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('role/CREATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('rolePermission.add.start', {
            roleId: data?.roleId,
            count: data?.permissionIds?.length,
        });
        (0, validate_1.validate)(role_schema_1.addRolePermissionsCommandSchema, data);
        const { roleId, permissionIds } = data;
        const result = await db_1.default.rolePermission.createMany({
            data: permissionIds.map(permissionId => ({
                roleId,
                permissionId,
            })),
            skipDuplicates: true,
        });
        logger_1.default.info('rolePermission.add.success', { roleId, inserted: result.count });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'RolePermission');
    }
};
exports.addRolePermissions = addRolePermissions;
/** Role permission silme. */
const deleteRolePermissions = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('role/DELETE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('rolePermission.delete.start', {
            roleId: data?.roleId,
            all: data?.all,
            count: data?.permissionIds?.length,
        });
        (0, validate_1.validate)(role_schema_1.deleteRolePermissionsCommandSchema, data);
        const { roleId, permissionIds, all } = data;
        if (all) {
            await db_1.default.rolePermission.deleteMany({
                where: { roleId },
            });
            logger_1.default.info('rolePermission.delete.all.success', { roleId });
            return;
        }
        if (permissionIds && permissionIds.length > 0) {
            const result = await db_1.default.rolePermission.deleteMany({
                where: {
                    roleId,
                    permissionId: { in: permissionIds },
                },
            });
            logger_1.default.info('rolePermission.delete.batch.success', { roleId, deleted: result.count });
            return result;
        }
        throw new error_1.HttpError(400, 'You must provide permissionIds or set all: true');
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Role');
    }
};
exports.deleteRolePermissions = deleteRolePermissions;
const getRolePermissions = async (roleId) => {
    try {
        (0, permission_service_1.ensurePermission)('role/READ', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('rolePermission.get.start', { roleId });
        const rolePermissions = await db_1.default.rolePermission.findMany({
            where: { roleId },
            include: { permission: true },
        });
        logger_1.default.info('rolePermission.get.success', { roleId, count: rolePermissions.length });
        return rolePermissions.map(rp => rp.permission);
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'RolePermission');
    }
};
exports.getRolePermissions = getRolePermissions;
const getRoleUsers = async (roleId) => {
    try {
        (0, permission_service_1.ensurePermission)('role/READ', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('roleUser.get.start', { roleId });
        const users = await db_1.default.userRole.findMany({
            where: { roleId },
            include: { user: true },
        });
        logger_1.default.info('roleUser.get.success', { roleId, count: users.length });
        return users.map(u => u.user);
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'RolePermission');
    }
};
exports.getRoleUsers = getRoleUsers;
async function getRoleByName(db = db_1.default, name) {
    try {
        logger_1.default.debug('role.get.name.start', { name });
        const role = await db.role.findUnique({ where: { name } });
        if (!role)
            throw new error_1.HttpError(404, `role with name: ${name} is not found`);
        logger_1.default.info('role.get.name.success', { name, roleId: role.id });
        return role;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Role');
    }
}
async function assignRole(data, db = db_1.default) {
    try {
        logger_1.default.debug('role.assign.start');
        const { roleName, assignedBy, userId } = (0, validate_1.validate)(role_schema_1.assignRoleCommandSchema, data);
        if (!(roleName === 'USER' && assignedBy === userId)) {
            (0, permission_service_1.ensurePermission)('role/ASSIGN');
        }
        const role = await getRoleByName(db, roleName);
        const userRole = await db.userRole.upsert({
            where: { userId_roleId: { userId, roleId: role.id } }, // DİKKAT: role.id
            update: {},
            create: { userId, roleId: role.id, assignedBy, status: 'ACTIVE' },
            include: { role: true },
        });
        logger_1.default.info('role.assigned', { userId, roleName, roleId: role.id, assignedBy });
        return userRole;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Role');
    }
}
//# sourceMappingURL=role.service.js.map