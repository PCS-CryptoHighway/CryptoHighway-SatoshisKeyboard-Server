"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listBid = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const permission_service_1 = require("../../../core/services/permission.service");
const error_1 = require("../../../core/types/error");
const filter_parser_1 = require("../../../utils/filter-parser");
const keyset_helpers_1 = require("../../../utils/keyset-helpers");
const keyset_where_1 = require("../../../utils/keyset-where");
const order_by_1 = require("../../../utils/order-by");
const problems_1 = require("../../../utils/problems");
const bid_config_1 = require("./bid.config");
async function listWithCursorKeyset(args) {
    // 1) Page-based sort → cursor-friendly spec
    const orderSpec = (0, order_by_1.toCursorOrderSpec)(args.orderByRaw, bid_config_1.BID_SORT_CFG, bid_config_1.BID_CURSOR_DEFAULTS);
    // 2) Cursor’ı decode et ve tiplerine çevir
    const rawPayload = (0, keyset_helpers_1.decodeCursor)(args.cursor);
    const after = (0, keyset_where_1.normalizeCursorPayload)(rawPayload, bid_config_1.BID_SORT_CFG);
    // 3) Keyset WHERE (N alanlı lexicographic)
    const keysetWhere = (0, keyset_where_1.buildKeysetWhereGeneric)(after, orderSpec);
    // 4) Prisma orderBy (dot-path)
    const orderBy = orderSpec.map(o => ({ [o.key]: o.dir }));
    const rows = await db_1.default.storeItemBid.findMany({
        where: { AND: [args.where, keysetWhere] },
        orderBy,
        take: args.limit,
        include: {
            storeItem: true,
        },
    });
    // 5) Next cursor (satırdan alanları topla → encode)
    const last = rows[rows.length - 1];
    const nextCursor = last ? (0, keyset_helpers_1.encodeCursor)((0, keyset_where_1.pickCursorFromRow)(last, orderSpec)) : undefined;
    const bidViews = rows.map(bid => ({
        id: bid.id,
        itemId: bid.storeItem.id,
        itemName: bid.storeItem.name,
        itemDescription: bid.storeItem.description,
        itemImageUrl: bid.storeItem.imageUrl,
        itemPrice: bid.storeItem.price.toString(),
        bid: bid.bid.toString(),
        currency: bid.currency,
        createdAt: bid.createdAt,
        updatedAt: bid.updatedAt,
        status: bid.status,
    }));
    return {
        data: bidViews,
        cursor: nextCursor,
        limit: args.limit,
    };
}
const listBid = async (userId, req) => {
    try {
        (0, permission_service_1.ensurePermission)('bid/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
        const { query, sort, cursor, limit } = req.query;
        const where = (0, filter_parser_1.buildWhere)({
            query,
        });
        const orderBy = (0, order_by_1.buildOrderBy)(sort, bid_config_1.BID_SORT_CFG, bid_config_1.BID_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await listWithCursorKeyset({
            where,
            orderByRaw: orderBy,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('bid.list.success.cursor', {
            count: result.data.length,
            nextCursor: result.cursor,
            sort,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Bid');
    }
};
exports.listBid = listBid;
//# sourceMappingURL=bid.service.js.map