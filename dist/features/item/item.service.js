"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeItemFromUser = exports.addItemToUserWithQuantity = exports.addItemToUser = exports.listItem = exports.getItem = exports.deleteItem = exports.updateItem = exports.createItem = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const validate_1 = require("../../utils/validate");
const item_schema_1 = require("./item.schema");
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const permission_service_1 = require("../../core/services/permission.service");
const rules_service_1 = require("../../core/services/rules.service");
/** Item oluşturma use-case'i. */
const createItem = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('item/CREATE', { allowRoles: ['ADMIN'] });
        const parsed = (0, validate_1.validate)(item_schema_1.createItemCommandSchema, data);
        logger_1.default.debug('item.create.start', { name: parsed.name });
        const result = await db_1.default.item.create({
            data: {
                ...parsed,
            },
        });
        logger_1.default.info('item.create.success', { itemId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Item');
    }
};
exports.createItem = createItem;
/** Item güncelleme use-case'i. */
const updateItem = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('item/UPDATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('item.update.start', { id: data.id });
        (0, validate_1.validate)(item_schema_1.updateItemCommandSchema, data);
        const result = await db_1.default.item.update({
            where: { id: data.id },
            data,
        });
        logger_1.default.info('item.update.success', { itemId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Item');
    }
};
exports.updateItem = updateItem;
/** Item silme use-case'i. */
const deleteItem = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('item/DELETE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('item.delete.start', { id });
        const result = await db_1.default.item.delete({ where: { id } });
        logger_1.default.info('item.delete.success', { itemId: result.id });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Item');
    }
};
exports.deleteItem = deleteItem;
/** Tekil item sorgusu. */
const getItem = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('item/READ', { allowRoles: ['ADMIN', 'USER'] });
        logger_1.default.debug('item.get.start', { id });
        const result = await db_1.default.item.findUnique({
            where: { id },
            include: {
                category: { select: { name: true } },
                game: { select: { name: true } },
            },
        });
        if (!result)
            throw new error_1.HttpError(404, `item with id: ${id} is not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        const { category, game, categoryId, gameId, ...rest } = result;
        return {
            ...rest,
            category: category?.name ?? null,
            game: game?.name ?? null,
        };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Item');
    }
};
exports.getItem = getItem;
//FIXME: yeni dynamic query yapısına göre güncellenecek
/**
 * Item listeleme.
 * - `page` ve `size` sağlanırsa sayfalı sonuç döner, aksi halde basit liste.
 */
const listItem = async (req) => {
    const { search, query, page, size, sort } = req.query;
    try {
        (0, permission_service_1.ensurePermission)('item/QUERY', { allowRoles: ['ADMIN', 'USER'] });
        logger_1.default.debug('item.list.start', { search, query, page, size, sort });
        const isPaged = page !== undefined && size !== undefined;
        const [items, totalItems] = await Promise.all([
            db_1.default.item.findMany({
                ...(isPaged ? { skip: (page - 1) * size, take: size } : {}),
            }),
            db_1.default.item.count(),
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
        logger_1.default.info('item.list.success', { count: items.length, totalItems });
        return listResult;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Item');
    }
};
exports.listItem = listItem;
const addItemToUser = async (db = db_1.default, userId, itemId, level = 0) => {
    try {
        logger_1.default.debug('item.add.to.user.start', { userId, itemId, level });
        const userItem = await db.userItem.upsert({
            where: { user_item_unique_user_item: { userId, itemId, level } },
            update: { quantity: { increment: 1 } },
            create: { userId, itemId, level, quantity: 1 },
        });
        logger_1.default.info('item.add.to.user.success', { userId, itemId, level });
        return userItem;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Item');
    }
};
exports.addItemToUser = addItemToUser;
const addItemToUserWithQuantity = async (db = db_1.default, userId, itemId, quantity, level = 0) => {
    try {
        logger_1.default.debug('item.add.to.user.with.quantity.start', { userId, itemId, quantity, level });
        const userItem = await db.userItem.upsert({
            where: { user_item_unique_user_item: { userId, itemId, level } },
            update: { quantity: { increment: quantity } },
            create: { userId, itemId, level, quantity },
        });
        logger_1.default.info('item.add.to.user.with.quantity.success', { userId, itemId, quantity, level });
        return userItem;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Item');
    }
};
exports.addItemToUserWithQuantity = addItemToUserWithQuantity;
const removeItemFromUser = async (db = db_1.default, id) => {
    try {
        logger_1.default.debug('item.remove.from.user.start', { id });
        const existing = await db.userItem.findUnique({
            where: { id },
            select: { id: true },
        });
        if (!existing)
            throw new error_1.HttpError(404, 'UserItem not found');
        const [ok, err] = await rules_service_1.rulesService.runRules('userItem.remove', {
            userItemId: id,
            userItem: existing,
        });
        if (!ok)
            throw err;
        // burası FK yüzünden fail ederse zaten prismaProblems map’ler
        const deleted = await db.userItem.delete({ where: { id } });
        logger_1.default.info('item.remove.from.user.success', { id });
        return deleted;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Item');
    }
};
exports.removeItemFromUser = removeItemFromUser;
//# sourceMappingURL=item.service.js.map