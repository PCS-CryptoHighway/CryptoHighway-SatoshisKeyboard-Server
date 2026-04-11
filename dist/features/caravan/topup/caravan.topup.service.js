"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listTopUp = exports.getTopUp = exports.deleteTopUp = exports.updateTopUp = exports.createTopUp = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const caravan_topup_schema_1 = require("./caravan.topup.schema");
const permission_service_1 = require("../../../core/services/permission.service");
const deployment_by_1 = require("../../../utils/deployment-by");
const caravan_topup_config_1 = require("./caravan.topup.config");
const validate_1 = require("../../../utils/validate");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const filter_parser_1 = require("../../../utils/filter-parser");
/** TopUp oluşturma use-case'i. */
const createTopUp = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('topup/CREATE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('topup.create.start', { data });
        const parsed = (0, validate_1.validate)(caravan_topup_schema_1.createTopUpCommandSchema, data);
        const topUp = await db_1.default.topUp.create({ data: parsed });
        logger_1.default.info('topup.create.success', { id: topUp.id });
        return topUp;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'TopUp');
    }
};
exports.createTopUp = createTopUp;
/** TopUp güncelleme use-case'i. */
const updateTopUp = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('topup/UPDATE', { allowRoles: ['ADMIN'] });
        const parsed = (0, validate_1.validate)(caravan_topup_schema_1.updateTopUpCommandSchema, data);
        logger_1.default.debug('topup.update.start', { id: parsed.id });
        const topUp = await db_1.default.topUp.update({
            where: { id: parsed.id },
            data: parsed,
        });
        logger_1.default.info('topup.update.success', { id: topUp.id });
        return topUp;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'TopUp');
    }
};
exports.updateTopUp = updateTopUp;
/** TopUp silme use-case'i. */
const deleteTopUp = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('topup/DELETE', { allowRoles: ['ADMIN'] });
        logger_1.default.debug('topup.delete.start', { id });
        await db_1.default.topUp.delete({ where: { id } });
        logger_1.default.info('topup.delete.success', { id });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'TopUp');
    }
};
exports.deleteTopUp = deleteTopUp;
/** Tekil TopUp sorgusu. */
const getTopUp = async (id) => {
    try {
        (0, permission_service_1.ensurePermission)('topup/READ', { allowRoles: ['ADMIN', 'USER'] });
        logger_1.default.debug('topup.get.start', { id });
        const topUp = await db_1.default.topUp.findUnique({
            where: { id },
            select: {
                id: true,
                currency: true,
                amount: true,
                storeProduct: {
                    select: {
                        googleProductId: true,
                        appleProductId: true,
                        defaultPrice: true,
                        defaultPriceCurrency: true,
                    },
                },
            },
        });
        if (!topUp)
            throw new error_1.HttpError(404, `TopUp id:${id} not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        return {
            id: topUp.id,
            currency: topUp.currency,
            amount: topUp.amount,
            googleProductId: topUp.storeProduct.googleProductId,
            appleProductId: topUp.storeProduct.appleProductId,
            defaultPrice: topUp.storeProduct.defaultPrice,
            defaultPriceCurrency: topUp.storeProduct.defaultPriceCurrency,
        };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'TopUp');
    }
};
exports.getTopUp = getTopUp;
const listTopUp = async (req) => {
    try {
        (0, permission_service_1.ensurePermission)('topup/QUERY', { allowRoles: ['ADMIN', 'USER'] });
        const { cursor, limit, query } = req.query;
        logger_1.default.debug('topup.list.start', { cursor, limit });
        const baseWhere = (0, filter_parser_1.buildWhere)({
            query,
        });
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(undefined, caravan_topup_config_1.CARAVAN_TOPUP_SORT_CFG, caravan_topup_config_1.CARAVAN_TOPUP_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.topUp.findMany({
                ...args,
                select: {
                    id: true,
                    currency: true,
                    amount: true,
                    storeProduct: {
                        select: {
                            googleProductId: true,
                            appleProductId: true,
                            defaultPrice: true,
                            defaultPriceCurrency: true,
                        },
                    },
                },
            }),
            sortCfg: caravan_topup_config_1.CARAVAN_TOPUP_SORT_CFG,
            cursorDefaults: caravan_topup_config_1.CARAVAN_TOPUP_CURSOR_DEFAULTS,
            where: {
                ...baseWhere,
            },
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            mapRow: row => ({
                id: row.id,
                currency: row.currency.toString(),
                amount: row.amount.toString(),
                googleProductId: row.storeProduct.googleProductId,
                appleProductId: row.storeProduct.appleProductId,
                defaultPrice: row.storeProduct.defaultPrice.toString(),
                defaultPriceCurrency: row.storeProduct.defaultPriceCurrency,
            }),
        });
        logger_1.default.info('topup.list.success', {
            count: result.data.length,
            nextCursor: result.cursor,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'TopUp');
    }
};
exports.listTopUp = listTopUp;
//# sourceMappingURL=caravan.topup.service.js.map