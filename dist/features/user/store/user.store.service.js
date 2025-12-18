"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelStoreItemBid = exports.pendingStoreItemBid = exports.rejectStoreItemBid = exports.acceptStoreItemBid = exports.listUserStorePurchases = exports.listUserStoreSales = exports.getStoreItemBid = exports.listUserStoreItemBids = exports.listUserStoreItems = exports.listUserStoreBids = void 0;
const error_1 = require("../../../core/types/error");
const permission_service_1 = require("../../../core/services/permission.service");
const problems_1 = require("../../../utils/problems");
const db_1 = __importDefault(require("../../../core/config/db"));
const client_1 = require("@prisma/client");
const order_by_1 = require("../../../utils/order-by");
const filter_parser_1 = require("../../../utils/filter-parser");
const user_store_config_1 = require("./user.store.config");
const user_store_config_2 = require("./user.store.config");
const logger_1 = __importDefault(require("../../../core/config/logger"));
const cursor_helper_1 = require("../../../utils/cursor-helper");
const user_item_service_1 = require("../item/user.item.service");
const wallet_service_1 = require("../../wallet/wallet.service");
const store_item_event_1 = require("../../store/item/store.item.event");
const notification_queue_1 = require("../../notification/notification.queue");
const listUserStoreBids = async (userId, req) => {
    try {
        (0, permission_service_1.ensurePermission)('bid/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
        const { query, sort, cursor, limit } = req.query;
        logger_1.default.debug('bid.list.start', {
            query,
            sort,
            cursor,
            limit,
        });
        const where = {
            AND: [{ bidderId: userId }, (0, filter_parser_1.buildWhere)({ query })],
        };
        const orderBy = (0, order_by_1.buildOrderBy)(sort, user_store_config_1.BID_SORT_CFG, user_store_config_2.BID_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        // çağrı
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.storeItemBid.findMany({
                ...args,
                include: { storeItem: true },
            }),
            sortCfg: user_store_config_1.BID_SORT_CFG,
            cursorDefaults: user_store_config_2.BID_CURSOR_DEFAULTS,
            where,
            orderByRaw: orderBy,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            // include: kaldırıldı (wrapper veriyor)
            mapRow: bid => ({
                id: bid.id,
                storeItemId: bid.storeItem.id,
                storeItemName: bid.storeItem.name,
                storeItemDescription: bid.storeItem.description,
                storeItemImageUrl: bid.storeItem.imageUrl,
                storeItemPrice: bid.storeItem.price.toString(),
                storeItemCurrency: bid.storeItem.currency,
                storeItemQuantity: bid.storeItem.quantity,
                bid: bid.bid.toString(),
                currency: bid.currency,
                createdAt: bid.createdAt,
                status: bid.status,
                note: bid.note ?? undefined,
            }),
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
exports.listUserStoreBids = listUserStoreBids;
const listUserStoreItems = async (userId, req) => {
    try {
        (0, permission_service_1.ensurePermission)('storeItem/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
        const { query, sort, cursor, limit } = req.query;
        logger_1.default.debug('item.list.start', {
            query,
            sort,
            cursor,
            limit,
        });
        const where = {
            AND: [{ sellerId: userId }, { status: 'ACTIVE', ...(0, filter_parser_1.buildWhere)({ query }) }],
        };
        const orderBy = (0, order_by_1.buildOrderBy)(sort, user_store_config_1.ITEM_SORT_CFG, user_store_config_1.ITEM_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.storeItem.findMany,
            sortCfg: user_store_config_1.ITEM_SORT_CFG,
            cursorDefaults: user_store_config_1.ITEM_CURSOR_DEFAULTS,
            where,
            orderByRaw: orderBy,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('item.list.success.cursor', {
            count: result.data.length,
            nextCursor: result.cursor,
            sort,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'User Items');
    }
};
exports.listUserStoreItems = listUserStoreItems;
const listUserStoreItemBids = async (userId, req) => {
    try {
        (0, permission_service_1.ensurePermission)('storeItemBid/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
        const { query, sort, cursor, limit } = req.query;
        logger_1.default.debug('item.bid.list.start', {
            query,
            sort,
            cursor,
            limit,
        });
        const orderBy = (0, order_by_1.buildOrderBy)(sort, user_store_config_1.BID_SORT_CFG, user_store_config_2.BID_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.storeItemBid.findMany({
                ...args,
                include: { storeItem: true, bidder: true },
            }),
            sortCfg: user_store_config_1.BID_SORT_CFG,
            cursorDefaults: user_store_config_2.BID_CURSOR_DEFAULTS,
            where: { AND: [{ storeItem: { sellerId: userId } }, (0, filter_parser_1.buildWhere)({ query })] },
            orderByRaw: orderBy,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            mapRow: bid => ({
                id: bid.id,
                storeItemId: bid.storeItem.id,
                storeItemQuantity: bid.storeItem.quantity,
                bidderId: bid.bidderId,
                bidderUsername: bid.bidder.username,
                bidderAvatarUrl: bid.bidder.avatarUrl ?? '',
                storeItemName: bid.storeItem.name,
                storeItemDescription: bid.storeItem.description,
                storeItemImageUrl: bid.storeItem.imageUrl,
                storeItemPrice: bid.storeItem.price.toString(),
                storeItemCurrency: bid.storeItem.currency,
                bid: bid.bid.toString(),
                currency: bid.currency,
                createdAt: bid.createdAt,
                status: bid.status,
                note: bid.note ?? undefined,
            }),
        });
        logger_1.default.info('item.bid.list.success.cursor', {
            count: result.data.length,
            nextCursor: result.cursor,
            sort,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'User Store Item Bids');
    }
};
exports.listUserStoreItemBids = listUserStoreItemBids;
const getStoreItemBid = async (db = db_1.default, storeItemBidId) => {
    try {
        const bid = await db.storeItemBid.findUnique({
            where: { id: storeItemBidId },
            include: { storeItem: true, bidder: true },
        });
        if (!bid) {
            throw new error_1.HttpError(404, 'Store item bid not found', undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        }
        (0, permission_service_1.ensurePermission)('storeItemBid/OWN_READ', {
            allowRoles: ['USER'],
            ownerId: bid.storeItem.sellerId,
        });
        const bidView = {
            id: bid.id,
            storeItemId: bid.storeItem.id,
            storeItemQuantity: bid.storeItem.quantity,
            bidderId: bid.bidderId,
            bidderUsername: bid.bidder.username,
            bidderAvatarUrl: bid.bidder.avatarUrl ?? '',
            storeItemName: bid.storeItem.name,
            storeItemDescription: bid.storeItem.description,
            storeItemImageUrl: bid.storeItem.imageUrl,
            storeItemPrice: bid.storeItem.price.toString(),
            storeItemCurrency: bid.storeItem.currency,
            bid: bid.bid.toString(),
            currency: bid.currency,
            createdAt: bid.createdAt,
            status: bid.status,
            note: bid.note ?? undefined,
        };
        return bidView;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Store Item Bid');
    }
};
exports.getStoreItemBid = getStoreItemBid;
const listUserStoreSales = async (userId, req) => {
    try {
        (0, permission_service_1.ensurePermission)('storeItem/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
        const { sort, cursor, limit, query } = req.query;
        logger_1.default.debug('sale.list.start', {
            sort,
            cursor,
            limit,
            query,
        });
        const where = {
            AND: [{ sellerId: userId }, (0, filter_parser_1.buildWhere)({ query })],
        };
        const orderBy = (0, order_by_1.buildOrderBy)(sort, user_store_config_1.SALE_SORT_CFG, user_store_config_1.SALE_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.storeSale.findMany({
                ...args,
                include: { storeItem: true },
            }),
            sortCfg: user_store_config_1.SALE_SORT_CFG,
            cursorDefaults: user_store_config_1.SALE_CURSOR_DEFAULTS,
            where,
            orderByRaw: orderBy,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            mapRow: sale => ({
                id: sale.id,
                sellerId: sale.sellerId,
                buyerId: sale.buyerId,
                storeItemId: sale.storeItemId,
                storeItemName: sale.storeItem.name,
                storeItemDescription: sale.storeItem.description,
                storeItemImageUrl: sale.storeItem.imageUrl,
                storeItemPrice: sale.storeItem.price.toString(),
                storeItemQuantity: sale.storeItem.quantity,
                storeItemSoldPrice: sale.storeItem.soldPrice?.toString(),
                storeItemCurrency: sale.storeItem.currency,
                createdAt: sale.createdAt,
            }),
        });
        logger_1.default.info('sale.list.success.cursor', {
            count: result.data.length,
            nextCursor: result.cursor,
            sort,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'User Store Sales');
    }
};
exports.listUserStoreSales = listUserStoreSales;
const listUserStorePurchases = async (userId, req) => {
    try {
        (0, permission_service_1.ensurePermission)('storeItem/OWN_READ', { allowRoles: ['USER'], ownerId: userId });
        const { sort, cursor, limit, query } = req.query;
        logger_1.default.debug('purchase.list.start', {
            sort,
            cursor,
            limit,
            query,
        });
        const where = {
            AND: [{ buyerId: userId }, (0, filter_parser_1.buildWhere)({ query })],
        };
        const orderBy = (0, order_by_1.buildOrderBy)(sort, user_store_config_1.SALE_SORT_CFG, user_store_config_1.SALE_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.storeSale.findMany({
                ...args,
                include: { storeItem: true },
            }),
            sortCfg: user_store_config_1.SALE_SORT_CFG,
            cursorDefaults: user_store_config_1.SALE_CURSOR_DEFAULTS,
            where,
            orderByRaw: orderBy,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            mapRow: sale => ({
                id: sale.id,
                sellerId: sale.sellerId,
                buyerId: sale.buyerId,
                storeItemId: sale.storeItemId,
                storeItemName: sale.storeItem.name,
                storeItemDescription: sale.storeItem.description,
                storeItemImageUrl: sale.storeItem.imageUrl,
                storeItemPrice: sale.storeItem.price.toString(),
                storeItemQuantity: sale.storeItem.quantity,
                storeItemSoldPrice: sale.storeItem.soldPrice?.toString(),
                storeItemCurrency: sale.storeItem.currency,
                createdAt: sale.createdAt,
            }),
        });
        logger_1.default.info('purchase.list.success.cursor', {
            count: result.data.length,
            nextCursor: result.cursor,
            sort,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'User Store Purchases');
    }
};
exports.listUserStorePurchases = listUserStorePurchases;
const acceptStoreItemBid = async (storeItemBidId) => {
    try {
        const result = await db_1.default.$transaction(async (tx) => {
            const bid = await tx.storeItemBid.updateManyAndReturn({
                where: { id: storeItemBidId, status: 'PLACED' },
                data: { status: 'ACCEPTED' },
                include: { storeItem: true, bidder: true },
            });
            if (bid.length !== 1)
                throw new error_1.HttpError(409, 'Bid is not PLACED');
            const updatedBid = bid[0];
            const data = await tx.storeItem.updateManyAndReturn({
                where: { id: updatedBid.storeItem.id, status: client_1.StoreItemStatus.ACTIVE },
                data: { status: client_1.StoreItemStatus.SOLD, soldAt: new Date(), soldPrice: updatedBid.bid },
                select: {
                    id: true,
                    sellerId: true,
                    userItemId: true,
                    itemId: true,
                    quantity: true,
                    price: true,
                    currency: true,
                },
            });
            if (data.length !== 1)
                throw new error_1.HttpError(409, 'Item is no longer available');
            (0, permission_service_1.ensurePermission)('storeItem/OWN_ACCEPT_BID', {
                allowRoles: ['USER'],
                ownerId: updatedBid.storeItem.sellerId,
            });
            const updatedStoreItem = data[0];
            await (0, user_item_service_1.soldoutUserItemReservation)(tx, updatedStoreItem.id);
            await (0, user_item_service_1.transferUserItem)(tx, {
                fromUserItemId: updatedStoreItem.userItemId,
                toUserId: updatedBid.bidderId,
                itemId: updatedStoreItem.itemId,
                quantity: updatedStoreItem.quantity,
            });
            await (0, wallet_service_1.transferOneToOneFunds)(tx, {
                fromUserId: updatedBid.bidderId,
                toUserId: updatedStoreItem.sellerId,
                currency: updatedBid.currency,
                amount: updatedBid.bid,
                source: 'RESERVED',
            });
            return {
                data: {
                    id: updatedBid.id,
                    storeItemId: updatedBid.storeItem.id,
                    storeItemQuantity: updatedBid.storeItem.quantity,
                    bidderId: updatedBid.bidderId,
                    bidderUsername: updatedBid.bidder.username,
                    bidderAvatarUrl: updatedBid.bidder.avatarUrl ?? '',
                    storeItemName: updatedBid.storeItem.name,
                    storeItemDescription: updatedBid.storeItem.description,
                    storeItemImageUrl: updatedBid.storeItem.imageUrl,
                    storeItemPrice: updatedBid.storeItem.price.toString(),
                    storeItemCurrency: updatedBid.storeItem.currency,
                    bid: updatedBid.bid.toString(),
                    currency: updatedBid.currency,
                    createdAt: updatedBid.createdAt,
                    status: updatedBid.status,
                    note: updatedBid.note ?? undefined,
                },
                sellerId: updatedStoreItem.sellerId,
            };
        });
        logger_1.default.info('storeItem.bid.accept.success', { storeItemBidId });
        (0, store_item_event_1.emitPurchaseCompleted)({
            storeItemId: result.data.storeItemId,
            buyerId: result.data.bidderId,
            sellerId: result.sellerId,
        });
        void (0, notification_queue_1.sendNotificationEvent)({
            userId: result.data.bidderId, // Alıcı: Teklifi Yapan
            topic: client_1.NotificationTopic.MARKETPLACE,
            templateKey: 'store_bid_accepted',
            data: {
                name: result.data.storeItemName,
                price: result.data.bid,
                currency: result.data.currency,
                imageUrl: result.data.storeItemImageUrl,
                path: 'my-bid',
            },
        });
        return result.data;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Store Item Bid');
    }
};
exports.acceptStoreItemBid = acceptStoreItemBid;
const rejectStoreItemBid = async (storeItemBidId) => {
    try {
        const result = await db_1.default.$transaction(async (tx) => {
            const bid = await tx.storeItemBid.updateManyAndReturn({
                where: { id: storeItemBidId, status: 'PLACED' },
                data: { status: 'REJECTED' },
                include: { storeItem: true, bidder: true },
            });
            if (bid.length !== 1)
                throw new error_1.HttpError(409, 'Bid is not PLACED');
            const updatedBid = bid[0];
            (0, permission_service_1.ensurePermission)('storeItem/OWN_REJECT_BID', {
                allowRoles: ['USER'],
                ownerId: updatedBid.storeItem.sellerId,
            });
            await (0, wallet_service_1.releaseFunds)(tx, {
                userId: updatedBid.bidderId,
                currency: updatedBid.currency,
                amount: updatedBid.bid,
            });
            return {
                id: updatedBid.id,
                storeItemId: updatedBid.storeItem.id,
                storeItemQuantity: updatedBid.storeItem.quantity,
                bidderId: updatedBid.bidderId,
                bidderUsername: updatedBid.bidder.username,
                bidderAvatarUrl: updatedBid.bidder.avatarUrl ?? '',
                storeItemName: updatedBid.storeItem.name,
                storeItemDescription: updatedBid.storeItem.description,
                storeItemImageUrl: updatedBid.storeItem.imageUrl,
                storeItemPrice: updatedBid.storeItem.price.toString(),
                storeItemCurrency: updatedBid.storeItem.currency,
                bid: updatedBid.bid.toString(),
                currency: updatedBid.currency,
                createdAt: updatedBid.createdAt,
                status: updatedBid.status,
                note: updatedBid.note ?? undefined,
            };
        });
        void (0, notification_queue_1.sendNotificationEvent)({
            userId: result.bidderId,
            topic: client_1.NotificationTopic.MARKETPLACE,
            templateKey: 'store_bid_rejected',
            data: {
                name: result.storeItemName,
                price: result.bid,
                currency: result.currency,
                imageUrl: result.storeItemImageUrl,
                path: 'my-bid',
            },
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Store Item Bid');
    }
};
exports.rejectStoreItemBid = rejectStoreItemBid;
const pendingStoreItemBid = async (storeItemBidId) => {
    try {
        const result = await db_1.default.$transaction(async (tx) => {
            const bid = await tx.storeItemBid.updateManyAndReturn({
                where: { id: storeItemBidId, status: 'PLACED' },
                data: { status: 'PENDING' },
                include: { storeItem: true, bidder: true },
            });
            if (bid.length !== 1)
                throw new error_1.HttpError(409, 'Bid is not PLACED');
            const updatedBid = bid[0];
            (0, permission_service_1.ensurePermission)('storeItem/OWN_PENDING_BID', {
                allowRoles: ['USER'],
                ownerId: updatedBid.storeItem.sellerId,
            });
            return {
                id: updatedBid.id,
                storeItemId: updatedBid.storeItem.id,
                storeItemQuantity: updatedBid.storeItem.quantity,
                bidderId: updatedBid.bidderId,
                bidderUsername: updatedBid.bidder.username,
                bidderAvatarUrl: updatedBid.bidder.avatarUrl ?? '',
                storeItemName: updatedBid.storeItem.name,
                storeItemDescription: updatedBid.storeItem.description,
                storeItemImageUrl: updatedBid.storeItem.imageUrl,
                storeItemPrice: updatedBid.storeItem.price.toString(),
                storeItemCurrency: updatedBid.storeItem.currency,
                bid: updatedBid.bid.toString(),
                currency: updatedBid.currency,
                createdAt: updatedBid.createdAt,
                status: updatedBid.status,
                note: updatedBid.note ?? undefined,
            };
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Store Item Bid');
    }
};
exports.pendingStoreItemBid = pendingStoreItemBid;
const cancelStoreItemBid = async (storeItemBidId) => {
    try {
        const result = await db_1.default.$transaction(async (tx) => {
            const bid = await tx.storeItemBid.updateManyAndReturn({
                where: { id: storeItemBidId, status: 'PLACED' },
                data: { status: 'CANCELLED' },
                include: { storeItem: true },
            });
            if (bid.length !== 1)
                throw new error_1.HttpError(409, 'Bid is not PLACED');
            const updatedBid = bid[0];
            (0, permission_service_1.ensurePermission)('storeItem/OWN_CANCEL_BID', {
                allowRoles: ['USER'],
                ownerId: updatedBid.bidderId,
            });
            await (0, wallet_service_1.releaseFunds)(tx, {
                userId: updatedBid.bidderId,
                currency: updatedBid.currency,
                amount: updatedBid.bid,
            });
            return {
                id: updatedBid.id,
                storeItemId: updatedBid.storeItem.id,
                storeItemQuantity: updatedBid.storeItem.quantity,
                storeItemName: updatedBid.storeItem.name,
                storeItemDescription: updatedBid.storeItem.description,
                storeItemImageUrl: updatedBid.storeItem.imageUrl,
                storeItemPrice: updatedBid.storeItem.price.toString(),
                storeItemCurrency: updatedBid.storeItem.currency,
                bid: updatedBid.bid.toString(),
                currency: updatedBid.currency,
                createdAt: updatedBid.createdAt,
                status: updatedBid.status,
                note: updatedBid.note ?? undefined,
            };
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Store Item Bid');
    }
};
exports.cancelStoreItemBid = cancelStoreItemBid;
//# sourceMappingURL=user.store.service.js.map