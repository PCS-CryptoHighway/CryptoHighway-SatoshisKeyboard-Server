"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listStoreSale = exports.createStoreSale = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const error_1 = require("../../../core/types/error");
const deployment_by_1 = require("../../../utils/deployment-by");
const keyset_where_1 = require("../../../utils/keyset-where");
const problems_1 = require("../../../utils/problems");
const store_sale_schema_1 = require("./store.sale.schema");
const keyset_helpers_1 = require("../../../utils/keyset-helpers");
const keyset_where_2 = require("../../../utils/keyset-where");
const keyset_where_3 = require("../../../utils/keyset-where");
const keyset_helpers_2 = require("../../../utils/keyset-helpers");
const store_sale_config_1 = require("./store.sale.config");
const filter_parser_1 = require("../../../utils/filter-parser");
const permission_service_1 = require("../../../core/services/permission.service");
const store_sale_utils_1 = require("./store.sale.utils");
const createStoreSale = async (cmd) => {
    try {
        const data = store_sale_schema_1.createStoreSaleCommandSchema.parse(cmd);
        logger_1.default.debug('storeSale.create.start', data);
        const result = await db_1.default.storeSale.create({
            data: {
                sellerId: data.sellerId,
                buyerId: data.buyerId,
                storeItemId: data.storeItemId,
            },
            include: {
                storeItem: true,
            },
        });
        logger_1.default.info('storeSale.create.success', {
            storeSaleId: result.id,
            sellerId: result.sellerId,
            buyerId: result.buyerId,
            storeItemId: result.storeItemId,
        });
        const resultView = {
            id: result.id,
            sellerId: result.sellerId,
            buyerId: result.buyerId,
            storeItemId: result.storeItemId,
            storeItemName: result.storeItem.name,
            storeItemDescription: result.storeItem.description,
            storeItemImageUrl: result.storeItem.imageUrl,
            storeItemPrice: result.storeItem.price.toString(),
            storeItemQuantity: result.storeItem.quantity,
            storeItemSoldPrice: result.storeItem.soldPrice?.toString() ?? null,
            storeItemCurrency: result.storeItem.currency,
            createdAt: result.createdAt,
        };
        return { data: resultView };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreSale');
    }
};
exports.createStoreSale = createStoreSale;
async function listWithCursorKeyset(args) {
    // 1) Page-based sort → cursor-friendly spec
    const orderSpec = (0, deployment_by_1.toCursorOrderSpec)(args.orderByRaw, store_sale_config_1.STORE_SALE_SORT_CFG, store_sale_config_1.STORE_SALE_CURSOR_DEFAULTS);
    // 2) Cursor’ı decode et ve tiplerine çevir
    const rawPayload = (0, keyset_helpers_1.decodeCursor)(args.cursor);
    const after = (0, keyset_where_2.normalizeCursorPayload)(rawPayload, store_sale_config_1.STORE_SALE_SORT_CFG);
    // 3) Keyset WHERE (N alanlı lexicographic)
    const keysetWhere = (0, keyset_where_3.buildKeysetWhereGeneric)(after, orderSpec);
    // 4) Prisma orderBy (dot-path)
    const orderBy = orderSpec.map(o => ({ [o.key]: o.dir }));
    const rows = await db_1.default.storeSale.findMany({
        where: { AND: [args.where, keysetWhere] },
        orderBy,
        take: args.limit,
        include: {
            storeItem: true,
        },
    });
    // 5) Next cursor (satırdan alanları topla → encode)
    const last = rows[rows.length - 1];
    const nextCursor = last ? (0, keyset_helpers_2.encodeCursor)((0, keyset_where_1.pickCursorFromRow)(last, orderSpec)) : undefined;
    logger_1.default.debug('storeItem -> ', rows.map(row => row.storeItem));
    const data = rows.map(row => ({
        id: row.id,
        sellerId: row.sellerId,
        buyerId: row.buyerId,
        storeItemId: row.storeItemId,
        storeItemName: row.storeItem.name,
        storeItemDescription: row.storeItem.description,
        storeItemImageUrl: row.storeItem.imageUrl,
        storeItemPrice: row.storeItem.price.toString(),
        storeItemQuantity: row.storeItem.quantity,
        storeItemSoldPrice: row.storeItem.soldPrice?.toString() ?? null,
        storeItemCurrency: row.storeItem.currency,
        createdAt: row.createdAt,
    }));
    return {
        data,
        cursor: nextCursor,
        limit: args.limit,
    };
}
const listStoreSale = async (req) => {
    const { search, query, sort, cursor, limit } = req.query;
    try {
        const owner = (0, store_sale_utils_1.extractSingleOwnerFilter)(query);
        if (owner) {
            (0, permission_service_1.ensurePermission)('storeSale/OWN_READ', {
                ownerId: owner.id,
                allowRoles: ['USER', 'ADMIN'],
            });
        }
        else {
            (0, permission_service_1.ensurePermission)('storeSale/QUERY', { allowRoles: ['ADMIN'] });
        }
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: [],
        });
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, store_sale_config_1.STORE_SALE_SORT_CFG, store_sale_config_1.STORE_SALE_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await listWithCursorKeyset({
            where: baseWhere,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('storeSale.list.success.cursor', {
            count: result.data.length,
            nextCursor: result.cursor,
            sort,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreSale');
    }
};
exports.listStoreSale = listStoreSale;
//# sourceMappingURL=store.sale.service.js.map