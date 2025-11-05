"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCurrentRotation = exports.getRotationItems = exports.deleteRotationItems = exports.addRotationItems = exports.listRotation = exports.getRotation = exports.deleteRotation = exports.updateRotation = exports.createRotation = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const validate_1 = require("../../../utils/validate");
const caravan_rotation_schema_1 = require("./caravan.rotation.schema");
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const rules_service_1 = require("../../../core/services/rules.service");
const caravan_rotation_mapper_1 = require("./caravan.rotation.mapper");
const caravan_rotation_mapper_2 = require("./caravan.rotation.mapper");
const permission_service_1 = require("../../../core/services/permission.service");
const order_by_1 = require("../../../utils/order-by");
const caravan_rotation_config_1 = require("./caravan.rotation.config");
const keyset_helpers_1 = require("../../../utils/keyset-helpers");
const keyset_where_1 = require("../../../utils/keyset-where");
const filter_parser_1 = require("../../../utils/filter-parser");
/** Rotation oluşturma use-case'i. Çakışma kuralları uygulanır. */
const createRotation = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('rotation/CREATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('caravan.rotation.create.start', {
            type: data.type,
            startsAt: data.startsAt,
            endsAt: data.endsAt,
        });
        const parsed = (0, validate_1.validate)(caravan_rotation_schema_1.createRotationCommandSchema, data);
        const entity = (0, caravan_rotation_mapper_1.toEntity)(parsed);
        const [ok, err] = await rules_service_1.rulesService.runRules('caravan.rotation.create', entity);
        if (!ok)
            throw (err ??
                new error_1.HttpError(409, 'Rotation overlaps existing rotation', undefined, error_1.ErrorCode.ENTITY_ALREADY_EXISTS));
        const result = await db_1.default.caravanRotation.create({ data: entity });
        logger_1.default.info('caravan.rotation.create.success', { id: result.id, type: result.type });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Rotation');
    }
};
exports.createRotation = createRotation;
/** Rotation güncelleme use-case'i. */
const updateRotation = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('rotation/UPDATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('caravan.rotation.update.start', { id: data.id });
        const parsed = (0, validate_1.validate)(caravan_rotation_schema_1.updateRotationCommandSchema, data);
        const existing = await db_1.default.caravanRotation.findUnique({ where: { id: data.id } });
        if (!existing)
            throw new error_1.HttpError(404, `Rotation with id: ${data.id} is not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        const entity = (0, caravan_rotation_mapper_1.toUpdate)(parsed, existing);
        const [ok, err] = await rules_service_1.rulesService.runRules('caravan.rotation.update', entity);
        if (!ok)
            throw (err ??
                new error_1.HttpError(409, 'Rotation overlaps another rotation', undefined, error_1.ErrorCode.ENTITY_ALREADY_EXISTS));
        const result = await db_1.default.caravanRotation.update({
            where: { id: data.id },
            data: parsed,
        });
        logger_1.default.info('caravan.rotation.update.success', { id: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Rotation');
    }
};
exports.updateRotation = updateRotation;
/** Rotation silme use-case'i. */
const deleteRotation = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('rotation/DELETE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('caravan.rotation.delete.start', { id });
        const result = await db_1.default.caravanRotation.delete({
            where: { id },
        });
        logger_1.default.info('caravan.rotation.delete.success', { id: result.id });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Rotation');
    }
};
exports.deleteRotation = deleteRotation;
/** Tekil rotation sorgusu. */
const getRotation = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('rotation/READ', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('caravan.rotation.get.start', { id });
        const result = await db_1.default.caravanRotation.findUnique({
            where: { id },
        });
        if (!result)
            throw new error_1.HttpError(404, `Rotation with id: ${id} is not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Rotation');
    }
};
exports.getRotation = getRotation;
/** Rotation listeleme. */
const listRotation = async (req) => {
    const { search, query, page, size, sort } = req.query;
    try {
        (0, permission_service_1.ensurePermission)('rotation/QUERY', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('caravan.rotation.list.start', { search, query, page, size, sort });
        const isPaged = page !== undefined && size !== undefined;
        const [items, totalItems] = await Promise.all([
            db_1.default.caravanRotation.findMany({
                ...(isPaged ? { skip: (page - 1) * size, take: size } : {}),
            }),
            db_1.default.caravanRotation.count(),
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
        logger_1.default.info('caravan.rotation.list.success', { count: items.length, totalItems });
        return listResult;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Rotation');
    }
};
exports.listRotation = listRotation;
/** Rotation'a item ekleme. */
const addRotationItems = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('rotation/CREATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('caravan.rotation.items.add.start', {
            rotationId: data.rotationId,
            count: data.items?.length,
        });
        const parsed = (0, validate_1.validate)(caravan_rotation_schema_1.addRotationItemsCommandSchema, data);
        const { rotationId, items } = parsed;
        const result = await db_1.default.caravanRotationItem.createMany({
            data: items.map(item => ({
                rotationId,
                ...item,
            })),
        });
        logger_1.default.info('caravan.rotation.items.add.success', { rotationId, inserted: result.count });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'caravanRotationItem');
    }
};
exports.addRotationItems = addRotationItems;
/** Rotation'dan item silme. */
const deleteRotationItems = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('rotation/DELETE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('caravan.rotation.items.delete.start', {
            rotationId: data.rotationId,
            all: data.all,
            count: data.itemIds?.length,
        });
        const parsed = (0, validate_1.validate)(caravan_rotation_schema_1.deleteRotationItemsCommandSchema, data);
        const { rotationId, itemIds, all } = parsed;
        if (all) {
            await db_1.default.caravanRotationItem.deleteMany({
                where: { rotationId },
            });
            logger_1.default.info('caravan.rotation.items.delete.all.success', { rotationId });
            return;
        }
        if (itemIds && itemIds.length > 0) {
            const result = await db_1.default.caravanRotationItem.deleteMany({
                where: {
                    rotationId,
                    itemId: { in: itemIds },
                },
            });
            logger_1.default.info('caravan.rotation.items.delete.batch.success', {
                rotationId,
                deleted: result.count,
            });
            return result;
        }
        throw new error_1.HttpError(400, 'You must provide itemIds or set all: true');
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Rotation');
    }
};
exports.deleteRotationItems = deleteRotationItems;
/** Rotation için item listeleme (paged/list) ve modele dönüştürme. */
const getRotationItems = async (req, rotationId) => {
    const { page, size, sort } = req.query;
    try {
        logger_1.default.debug('caravan.rotation.items.list.start', { rotationId, page, size, sort });
        const isPaged = page !== undefined && size !== undefined;
        const [rows, totalItems] = await Promise.all([
            db_1.default.caravanRotationItem.findMany({
                where: { rotationId },
                ...(isPaged ? { skip: (page - 1) * size, take: size } : {}),
                include: {
                    Item: { include: { category: true } },
                    StoreProduct: true,
                },
            }),
            db_1.default.caravanRotationItem.count({ where: { rotationId } }),
        ]);
        const items = (0, caravan_rotation_mapper_2.toCaravanRotationItemModelList)(rows);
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
        logger_1.default.info('caravan.rotation.items.list.success', {
            rotationId,
            count: items.length,
            totalItems,
        });
        return listResult;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'caravanRotationItem');
    }
};
exports.getRotationItems = getRotationItems;
/** Aktif rotation'ı getirir ve item'larını modeller. */
const getCurrentRotation = async (req) => {
    try {
        const { cursor, limit } = req.query;
        (0, permission_service_1.ensurePermission)('rotation/CURRENT', { allowRoles: ['ADMIN', 'USER'] });
        logger_1.default.debug('caravan.rotation.current.start', { cursor, limit });
        const baseWhere = (0, filter_parser_1.buildWhere)({
            searchFields: [],
        });
        const orderByRaw = (0, order_by_1.buildOrderBy)(undefined, caravan_rotation_config_1.CARAVAN_ROTATION_CURRENT_SORT_CFG, caravan_rotation_config_1.CARAVAN_ROTATION_CURRENT_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await listWithCursorKeyset({
            where: baseWhere,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('caravan.rotation.current.success', {
            count: result.data.length,
            nextCursor: result.cursor,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Rotation');
    }
};
exports.getCurrentRotation = getCurrentRotation;
async function listWithCursorKeyset(args) {
    const now = new Date();
    // 1) Page-based sort → cursor-friendly spec
    const orderSpec = (0, order_by_1.toCursorOrderSpec)(args.orderByRaw, caravan_rotation_config_1.CARAVAN_ROTATION_CURRENT_SORT_CFG, caravan_rotation_config_1.CARAVAN_ROTATION_CURRENT_CURSOR_DEFAULTS);
    // 2) Cursor’ı decode et ve tiplerine çevir
    const rawPayload = (0, keyset_helpers_1.decodeCursor)(args.cursor);
    const after = (0, keyset_where_1.normalizeCursorPayload)(rawPayload, caravan_rotation_config_1.CARAVAN_ROTATION_CURRENT_SORT_CFG);
    // 3) Keyset WHERE (N alanlı lexicographic)
    const keysetWhere = (0, keyset_where_1.buildKeysetWhereGeneric)(after, orderSpec);
    // 4) Prisma orderBy (dot-path)
    const orderBy = orderSpec.map(o => (0, order_by_1.dotOrder)(o.key, o.dir));
    const rows = await db_1.default.caravanRotationItem.findMany({
        where: {
            AND: [args.where, keysetWhere],
            Rotation: { startsAt: { lte: now }, endsAt: { gte: now } },
        },
        orderBy, // ← artık dotOrder ile nested
        take: args.limit,
        include: {
            Item: { include: { category: true } },
            StoreProduct: true,
        },
    });
    // 5) Next cursor (satırdan alanları topla → encode)
    const last = rows[rows.length - 1];
    const nextCursor = last ? (0, keyset_helpers_1.encodeCursor)((0, keyset_where_1.pickCursorFromRow)(last, orderSpec)) : undefined;
    const items = (0, caravan_rotation_mapper_2.toCaravanRotationItemModelList)(rows);
    return {
        data: items,
        cursor: nextCursor,
        limit: args.limit,
    };
}
//# sourceMappingURL=caravan.rotation.service.js.map