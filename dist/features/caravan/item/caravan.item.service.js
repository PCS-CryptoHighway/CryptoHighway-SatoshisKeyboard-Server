"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllCaravanItems = exports.getActiveCaravanItems = exports.getCaravanItem = exports.deleteCaravanItem = exports.updateCaravanItem = exports.createCaravanItem = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const validate_1 = require("../../../utils/validate");
const caravan_item_schema_1 = require("./caravan.item.schema");
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const rules_service_1 = require("../../../core/services/rules.service");
const client_1 = require("@prisma/client");
const permission_service_1 = require("../../../core/services/permission.service");
const caravan_item_config_1 = require("./caravan.item.config");
const deployment_by_1 = require("../../../utils/deployment-by");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const filter_parser_1 = require("../../../utils/filter-parser");
const caravan_item_status_1 = require("./caravan.item.status");
const buildActiveWhere = (now) => ({
    status: client_1.CaravanItemStatus.ACTIVE,
    startsAt: { lte: now },
    endsAt: { gt: now },
});
const createCaravanItem = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('caravanItem/CREATE', { allowRoles: ['ADMIN'] });
        const parsed = (0, validate_1.validate)(caravan_item_schema_1.createCaravanItemCommandSchema, data);
        const finalStatus = (0, caravan_item_status_1.resolveCaravanItemStatus)({
            startsAt: parsed.startsAt,
            endsAt: parsed.endsAt,
        });
        const command = {
            ...parsed,
            status: finalStatus,
        };
        const { storeProductId, itemId, startsAt, endsAt, status } = command;
        logger_1.default.debug('caravan.item.create.start', {
            storeProductId,
            itemId,
            status,
            startsAt,
            endsAt,
        });
        const [ok, err] = await rules_service_1.rulesService.runRules('caravan.item.create', command);
        if (!ok)
            throw err;
        const result = await db_1.default.caravanItem.create({ data: command });
        logger_1.default.info('caravan.item.create.success', {
            id: result.id,
            storeProductId,
            itemId,
            status: result.status,
            startsAt,
            endsAt,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'CaravanItem');
    }
};
exports.createCaravanItem = createCaravanItem;
const updateCaravanItem = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('caravanItem/UPDATE', { allowRoles: ['ADMIN'] });
        const parsed = (0, validate_1.validate)(caravan_item_schema_1.updateCaravanItemCommandSchema, data);
        const { id, status, startsAt, endsAt } = parsed;
        const existingItem = await db_1.default.caravanItem.findUnique({
            where: { id },
        });
        if (!existingItem) {
            throw new error_1.HttpError(404, 'This item does not exist', undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        }
        const finalStartsAt = startsAt ?? existingItem.startsAt;
        const finalEndsAt = endsAt ?? existingItem.endsAt;
        const finalStatus = (0, caravan_item_status_1.resolveCaravanItemStatus)({
            startsAt: finalStartsAt,
            endsAt: finalEndsAt,
            forcedStatus: status,
        });
        const finalData = {
            id: id,
            status: finalStatus,
            startsAt: finalStartsAt,
            endsAt: finalEndsAt,
            storeProductId: existingItem.storeProductId,
            itemId: existingItem.itemId,
        };
        logger_1.default.debug('caravan.item.update.start', finalData);
        const [ok, err] = await rules_service_1.rulesService.runRules('caravan.item.update', finalData);
        if (!ok)
            throw err;
        const result = await db_1.default.caravanItem.update({
            where: { id: finalData.id },
            data: {
                status: finalData.status,
                startsAt: finalData.startsAt,
                endsAt: finalData.endsAt,
            },
        });
        logger_1.default.info('caravan.item.update.success', {
            id: result.id,
            storeProductId: finalData.storeProductId,
            status: finalData.status,
            startsAt: finalData.startsAt,
            endsAt: finalData.endsAt,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'CaravanItem');
    }
};
exports.updateCaravanItem = updateCaravanItem;
const deleteCaravanItem = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('caravanItem/DELETE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('caravan.item.delete.start', { id });
        await db_1.default.caravanItem.delete({ where: { id } });
        logger_1.default.info('caravan.item.delete.success', { id });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'CaravanItem');
    }
};
exports.deleteCaravanItem = deleteCaravanItem;
const getCaravanItem = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('caravanItem/GET', { allowRoles: ['ADMIN', 'USER'] });
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        const now = new Date();
        logger_1.default.debug('caravan.item.get.start', { id });
        const result = await db_1.default.caravanItem.findFirst({
            where: {
                id,
                ...(isAdmin ? {} : buildActiveWhere(now)),
            },
            select: {
                id: true,
                itemId: true,
                storeProductId: true,
                status: true,
                startsAt: true,
                endsAt: true,
                createdAt: true,
                updatedAt: true,
                item: {
                    select: {
                        id: true,
                        name: true,
                        imageUrl: true,
                    },
                },
                storeProduct: {
                    select: {
                        defaultPrice: true,
                        defaultPriceCurrency: true,
                        googleProductId: true,
                        appleProductId: true,
                    },
                },
            },
        });
        if (!result) {
            throw new error_1.HttpError(404, 'This item does not exist', undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        }
        logger_1.default.info('caravan.item.get.success', { id: result.id });
        return {
            id: result.id,
            itemId: result.item.id,
            storeProductId: result.storeProductId,
            status: result.status,
            name: result.item.name,
            imageUrl: result.item.imageUrl,
            startsAt: result.startsAt,
            endsAt: result.endsAt,
            createdAt: result.createdAt,
            updatedAt: result.updatedAt,
            defaultPrice: result.storeProduct.defaultPrice,
            defaultPriceCurrency: result.storeProduct.defaultPriceCurrency,
            googleProductId: result.storeProduct.googleProductId,
            appleProductId: result.storeProduct.appleProductId,
        };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'CaravanItem');
    }
};
exports.getCaravanItem = getCaravanItem;
const getActiveCaravanItems = async (req) => {
    try {
        (0, permission_service_1.ensurePermission)('caravanItem/GET', { allowRoles: ['ADMIN', 'USER'] });
        const { cursor, limit, sort } = req.query;
        const now = new Date();
        logger_1.default.debug('caravan.item.getActive.start');
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, caravan_item_config_1.CARAVAN_ITEM_SORT_CFG, caravan_item_config_1.CARAVAN_ITEM_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.caravanItem.findMany({
                ...args,
                include: { item: true, storeProduct: true },
            }),
            sortCfg: caravan_item_config_1.CARAVAN_ITEM_SORT_CFG,
            cursorDefaults: caravan_item_config_1.CARAVAN_ITEM_CURSOR_DEFAULTS,
            where: buildActiveWhere(now),
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            mapRow: row => ({
                id: row.id,
                itemId: row.itemId,
                storeProductId: row.storeProductId,
                status: row.status,
                startsAt: row.startsAt,
                endsAt: row.endsAt,
                createdAt: row.createdAt,
                updatedAt: row.updatedAt,
                name: row.item.name,
                imageUrl: row.item.imageUrl,
                defaultPrice: row.storeProduct.defaultPrice.toString(),
                defaultPriceCurrency: row.storeProduct.defaultPriceCurrency,
                googleProductId: row.storeProduct.googleProductId,
                appleProductId: row.storeProduct.appleProductId,
            }),
        });
        logger_1.default.info('caravan.item.getActive.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'CaravanItem');
    }
};
exports.getActiveCaravanItems = getActiveCaravanItems;
const getAllCaravanItems = async (req) => {
    try {
        (0, permission_service_1.ensurePermission)('caravanItem/GET', { allowRoles: ['ADMIN', 'USER'] });
        const isAdmin = (0, permission_service_1.hasRole)('ADMIN');
        if (!isAdmin) {
            return (0, exports.getActiveCaravanItems)(req);
        }
        const { query, cursor, limit, sort, search } = req.query;
        logger_1.default.debug('caravan.item.getAll.start');
        const baseWhere = (0, filter_parser_1.buildWhere)({
            query,
            search,
            searchFields: ['item.name'],
        });
        const where = {
            ...baseWhere,
        };
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, caravan_item_config_1.CARAVAN_ITEM_SORT_CFG, caravan_item_config_1.CARAVAN_ITEM_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.caravanItem.findMany({
                ...args,
                include: { item: true, storeProduct: true },
            }),
            sortCfg: caravan_item_config_1.CARAVAN_ITEM_SORT_CFG,
            cursorDefaults: caravan_item_config_1.CARAVAN_ITEM_CURSOR_DEFAULTS,
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            mapRow: row => ({
                id: row.id,
                itemId: row.itemId,
                storeProductId: row.storeProductId,
                status: row.status,
                startsAt: row.startsAt,
                endsAt: row.endsAt,
                createdAt: row.createdAt,
                updatedAt: row.updatedAt,
                name: row.item.name,
                imageUrl: row.item.imageUrl,
                defaultPrice: row.storeProduct.defaultPrice.toString(),
                defaultPriceCurrency: row.storeProduct.defaultPriceCurrency,
                googleProductId: row.storeProduct.googleProductId,
                appleProductId: row.storeProduct.appleProductId,
            }),
        });
        logger_1.default.info('caravan.item.getAll.success', { count: result.data.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'CaravanItem');
    }
};
exports.getAllCaravanItems = getAllCaravanItems;
//# sourceMappingURL=caravan.item.service.js.map