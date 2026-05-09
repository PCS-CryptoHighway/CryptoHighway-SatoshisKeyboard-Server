"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.bidStoreItem = exports.listStoreItem = exports.purchaseStoreItem = exports.marketBuyItem = exports.deleteStoreItem = exports.getStoreItem = exports.createStoreItem = void 0;
const client_1 = require("@prisma/client");
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const permission_service_1 = require("../../../core/services/permission.service");
const rules_service_1 = require("../../../core/services/rules.service");
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const store_item_schema_1 = require("./store.item.schema");
const market_deployment_service_1 = require("../../marketplace/deployment/market.deployment.service");
const client_2 = require("@prisma/client");
const memoryCore_service_1 = require("../../memoryCore/memoryCore.service");
const store_item_event_1 = require("./store.item.event");
const user_item_service_1 = require("../../user/item/user.item.service");
const notification_queue_1 = require("../../notification/notification.queue");
const createStoreItem = async (command) => {
    try {
        const data = store_item_schema_1.createStoreItemCommandSchema.parse(command);
        logger_1.default.debug('storeItem.create.start.proxy', data);
        const userItem = await db_1.default.userItem.findUnique({ where: { id: data.userItemId }, include: { item: true } });
        if (!userItem)
            throw new error_1.HttpError(404, 'UserItem not found');
        if (userItem.userId !== data.sellerId)
            throw new error_1.HttpError(403, 'Permission denied');
        // Apple Compliance & Logic: GOLD cannot be sold for GOLD.
        if (userItem.item?.itemCode === 'GOLD') {
            throw new error_1.HttpError(400, 'GOLD cannot be listed on the market');
        }
        (0, permission_service_1.ensurePermission)('storeItem/OWN_CREATE', { allowRoles: ['USER'], ownerId: userItem.userId });
        let tradePair = await db_1.default.techNetwork.findFirst({
            where: { baseItemId: userItem.itemId, quoteAsset: 'ITEM' }
        });
        // Auto-create pair if it doesn't exist
        if (!tradePair) {
            const goldItem = await db_1.default.item.findFirst({ where: { itemCode: 'GOLD' } });
            if (!goldItem)
                throw new error_1.HttpError(500, 'GOLD item not found in database');
            tradePair = await db_1.default.techNetwork.create({
                data: {
                    baseItemId: userItem.itemId,
                    quoteAsset: 'ITEM',
                    quoteItemId: goldItem.id,
                    status: client_2.TechNetworkStatus.ACTIVE,
                    minQuantity: 1,
                    pricePrecision: 2,
                    volume24h: 0,
                    priceChange24h: 0
                }
            });
            logger_1.default.info('storeItem.auto_pair.created', { tradePairId: tradePair.id });
        }
        const result = await (0, market_deployment_service_1.createMarketDeployment)({
            userId: data.sellerId,
            techNetworkId: tradePair.id,
            side: 'SELL',
            type: 'LIMIT',
            price: data.price,
            quantity: data.quantity,
            reservedItemId: data.userItemId
        });
        logger_1.default.info('storeItem.create.success.proxy', { orderId: result.data.id });
        return { data: { id: result.data.id } };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreItemProxy');
    }
};
exports.createStoreItem = createStoreItem;
const getStoreItem = async (id) => {
    try {
        // temel okuma izni (auth zorunlu)
        (0, permission_service_1.ensurePermission)('storeItem/READ', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });
        const si = await db_1.default.storeItem.findUnique({ where: { id } });
        if (!si)
            throw new error_1.HttpError(404, 'StoreItem not found');
        // ACTIVE DEĞİLSE: yalnızca owner veya SUPER_ADMIN görebilsin, aksi halde 404 ile gizle
        if (si.status !== client_1.StoreItemStatus.ACTIVE) {
            let permitted = false;
            try {
                // owner (sellerId eşleşirse) **veya** SUPER_ADMIN ise geçsin
                (0, permission_service_1.ensurePermission)('storeItem/OWN_READ_NON_ACTIVE', {
                    ownerId: si.sellerId,
                    allowRoles: ['USER'],
                });
                permitted = true;
            }
            catch {
                // ignore: yetkin yoksa permitted=false kalır
            }
            if (!permitted) {
                // 403 yerine 404: varlığın sızmasını engelle
                throw new error_1.HttpError(404, 'StoreItem not found');
            }
        }
        return si;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreItem');
    }
};
exports.getStoreItem = getStoreItem;
const deleteStoreItem = async (id) => {
    try {
        logger_1.default.debug('storeItem.delete.start.proxy', { id });
        const deployment = await db_1.default.marketDeployment.findUnique({ where: { id } });
        if (!deployment)
            throw new error_1.HttpError(404, 'Listing not found');
        (0, permission_service_1.ensurePermission)('storeItem/OWN_DELETE', {
            allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'],
            ownerId: deployment.userId,
        });
        await (0, market_deployment_service_1.cancelMarketDeployment)({ orderId: id, userId: deployment.userId });
        logger_1.default.info('storeItem.delete.success.proxy', { id });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreItemProxy');
    }
};
exports.deleteStoreItem = deleteStoreItem;
const marketBuyItem = async (buyerId, itemCode, level, requestedQuantity) => {
    try {
        if (requestedQuantity <= 0) {
            throw new error_1.HttpError(400, 'Quantity must be > 0');
        }
        (0, permission_service_1.ensurePermission)('storeItem/PURCHASE', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });
        logger_1.default.debug('storeItem.marketBuy.start', { buyerId, itemCode, level, requestedQuantity });
        return await db_1.default.$transaction(async (tx) => {
            // 1. Item tanımını bul
            const item = await tx.item.findUnique({
                where: { itemCode },
                select: { id: true, status: true },
            });
            if (!item || item.status !== 'ACTIVE') {
                throw new error_1.HttpError(404, `Item '${itemCode}' not found or inactive`);
            }
            // 2. En ucuz ACTIVE StoreItem'ları sırala (FIFO tiebreaker: price ASC, createdAt ASC).
            //    Kullanıcının kendi sattığı orderları HARİÇ tut (seller cannot buy own).
            const candidates = await tx.storeItem.findMany({
                where: {
                    status: client_1.StoreItemStatus.ACTIVE,
                    itemId: item.id,
                    sellerId: { not: buyerId },
                    userItem: { level },
                },
                select: {
                    id: true,
                    sellerId: true,
                    userItemId: true,
                    itemId: true,
                    quantity: true,
                    price: true,
                },
                orderBy: [{ price: 'asc' }, { createdAt: 'asc' }],
            });
            if (candidates.length === 0) {
                return {
                    filledQuantity: 0,
                    totalGoldSpent: '0',
                    orderCount: 0,
                    avgPrice: '0',
                    partial: requestedQuantity > 0,
                };
            }
            // 3. Cascading fill — quantity dolana kadar
            let filled = 0;
            let goldSpentDec = new client_1.Prisma.Decimal(0);
            let consumedOrderCount = 0;
            for (const candidate of candidates) {
                if (filled >= requestedQuantity)
                    break;
                const remaining = requestedQuantity - filled;
                const takeQty = Math.min(candidate.quantity, remaining);
                const orderCost = candidate.price.mul(takeQty);
                // 4. Race-safe SOLD/decrement update — atomic check that order is still ACTIVE + has enough qty
                if (candidate.quantity === takeQty) {
                    // Tam dolum → SOLD'a çevir
                    const { count } = await tx.storeItem.updateMany({
                        where: {
                            id: candidate.id,
                            status: client_1.StoreItemStatus.ACTIVE,
                            quantity: takeQty, // double-check qty (race guard)
                        },
                        data: {
                            status: client_1.StoreItemStatus.SOLD,
                            soldAt: new Date(),
                            soldPrice: candidate.price,
                        },
                    });
                    if (count !== 1)
                        continue; // başka bir buyer aldı, skip
                    await (0, user_item_service_1.soldoutUserItemReservation)(tx, candidate.id);
                }
                else {
                    // Partial fill → quantity decrement (StoreItem ACTIVE kalır)
                    const { count } = await tx.storeItem.updateMany({
                        where: {
                            id: candidate.id,
                            status: client_1.StoreItemStatus.ACTIVE,
                            quantity: { gte: takeQty },
                        },
                        data: { quantity: { decrement: takeQty } },
                    });
                    if (count !== 1)
                        continue; // race, skip
                }
                // 5. Item transfer (seller → buyer)
                await (0, user_item_service_1.transferUserItem)(tx, {
                    fromUserItemId: candidate.userItemId,
                    toUserId: buyerId,
                    itemId: candidate.itemId,
                    quantity: takeQty,
                });
                // 6. Gold transfer (buyer → seller). transferOneToOneFunds insufficient gold'da throw eder.
                await (0, memoryCore_service_1.transferOneToOneFunds)(tx, {
                    fromUserId: buyerId,
                    toUserId: candidate.sellerId,
                    amount: orderCost,
                });
                // 7. Sayaç + notification
                filled += takeQty;
                goldSpentDec = goldSpentDec.add(orderCost);
                consumedOrderCount += 1;
                (0, store_item_event_1.emitPurchaseCompleted)({
                    storeItemId: candidate.id,
                    buyerId,
                    sellerId: candidate.sellerId,
                });
            }
            const avgPriceDec = filled > 0
                ? goldSpentDec.div(filled)
                : new client_1.Prisma.Decimal(0);
            const result = {
                filledQuantity: filled,
                totalGoldSpent: goldSpentDec.toString(),
                orderCount: consumedOrderCount,
                avgPrice: avgPriceDec.toFixed(2),
                partial: filled < requestedQuantity,
            };
            logger_1.default.info('storeItem.marketBuy.success', { buyerId, itemCode, level, ...result });
            return result;
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreItem');
    }
};
exports.marketBuyItem = marketBuyItem;
const purchaseStoreItem = async (storeItemId, buyerId) => {
    try {
        logger_1.default.debug('storeItem.purchase.start', { storeItemId, buyerId });
        (0, permission_service_1.ensurePermission)('storeItem/PURCHASE', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });
        const result = await db_1.default.$transaction(async (tx) => {
            const item = await tx.storeItem.findUnique({
                where: { id: storeItemId },
                select: { price: true },
            });
            if (!item)
                throw new error_1.HttpError(404, 'Item not found');
            const data = await tx.storeItem.updateManyAndReturn({
                where: { id: storeItemId, status: client_1.StoreItemStatus.ACTIVE },
                data: {
                    status: client_1.StoreItemStatus.SOLD,
                    soldAt: new Date(),
                    soldPrice: item.price,
                },
                select: {
                    id: true,
                    sellerId: true,
                    userItemId: true,
                    itemId: true,
                    item: {
                        select: {
                            name: true,
                            imageUrl: true,
                        },
                    },
                    quantity: true,
                    price: true,
                    currency: true,
                },
            });
            if (data.length !== 1)
                throw new error_1.HttpError(409, 'Item is no longer available');
            const updated = data[0];
            if (updated.sellerId === buyerId)
                throw new error_1.HttpError(400, 'Seller cannot purchase own item');
            await (0, user_item_service_1.soldoutUserItemReservation)(tx, updated.id);
            await (0, user_item_service_1.transferUserItem)(tx, {
                fromUserItemId: updated.userItemId,
                toUserId: buyerId,
                itemId: updated.itemId,
                quantity: updated.quantity,
            });
            await (0, memoryCore_service_1.transferOneToOneFunds)(tx, {
                fromUserId: buyerId,
                toUserId: updated.sellerId,
                amount: updated.price,
            });
            return updated;
        });
        logger_1.default.info('storeItem.purchase.success', { storeItemId, buyerId });
        (0, store_item_event_1.emitPurchaseCompleted)({ storeItemId, buyerId, sellerId: result.sellerId });
        void (0, notification_queue_1.sendNotificationEvent)({
            userId: result.sellerId,
            topic: client_1.NotificationTopic.MARKETPLACE,
            templateKey: 'store_item_purchased',
            data: {
                price: result.price.toString(),
                name: result.item.name,
                id: result.itemId,
                currency: result.currency,
                quantity: result.quantity.toString(),
                imageUrl: result.item.imageUrl,
                path: 'sales',
            },
        });
        return;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreItem');
    }
};
exports.purchaseStoreItem = purchaseStoreItem;
const listStoreItem = async (req) => {
    const { search, limit } = req.query;
    try {
        logger_1.default.debug('storeItem.list.start.proxy', { limit, search });
        (0, permission_service_1.ensurePermission)('storeItem/QUERY', { allowRoles: ['USER', 'ADMIN', 'SUPER_ADMIN'] });
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const deployments = await db_1.default.marketDeployment.findMany({
            where: {
                side: 'SELL',
                status: client_2.MarketDeploymentStatus.OPEN,
                remainingQty: { gt: 0 }
            },
            include: {
                user: true,
                techNetwork: { include: { baseItem: true } }
            },
            take: take,
            orderBy: { createdAt: 'desc' }
        });
        const mappedData = deployments.map(d => ({
            id: d.id,
            userItemId: d.reservedItemId ?? '',
            sellerId: d.userId,
            currency: 'GOLD',
            price: d.price ?? new client_1.Prisma.Decimal(0),
            quantity: d.remainingQty,
            itemId: d.techNetwork.baseItemId,
            name: d.techNetwork.baseItem.name,
            description: d.techNetwork.baseItem.description,
            imageUrl: d.techNetwork.baseItem.imageUrl,
            createdAt: d.createdAt,
            status: 'ACTIVE',
            seller: {
                id: d.user.id,
                username: d.user.username,
                avatarUrl: d.user.avatarUrl
            }
        }));
        const filteredData = search ? mappedData.filter(m => m.name.toLowerCase().includes(String(search).toLowerCase())) : mappedData;
        logger_1.default.info('storeItem.list.success.proxy', { count: filteredData.length });
        return { data: filteredData, cursor: null };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreItemProxy');
    }
};
exports.listStoreItem = listStoreItem;
const bidStoreItem = async (command) => {
    try {
        const data = store_item_schema_1.bidStoreItemCommandSchema.parse(command);
        logger_1.default.debug('storeItem.bid.start', { ...data });
        const existing = await (0, exports.getStoreItem)(data.storeItemId);
        const [ok, err] = await rules_service_1.rulesService.runRules('storeItem.bid', {
            storeItem: {
                id: existing.id,
                status: existing.status,
                price: existing.price,
                sellerId: existing.sellerId,
            },
            bidderId: data.bidderId,
            bid: data.bid,
        });
        if (!ok)
            throw err;
        const result = await db_1.default.$transaction(async (tx) => {
            // Aynı kullanıcı + item için var mı diye bak
            const existingBid = await tx.storeItemBid.findFirst({
                where: {
                    storeItemId: data.storeItemId,
                    bidderId: data.bidderId,
                },
                include: {
                    storeItem: true,
                    bidder: true,
                },
            });
            let createdOrUpdated;
            if (!existingBid) {
                // İlk defa bid veriyor
                createdOrUpdated = await tx.storeItemBid.create({
                    data: {
                        storeItemId: data.storeItemId,
                        bidderId: data.bidderId,
                        bid: data.bid,
                        currency: existing.currency,
                        status: client_1.StoreItemBidStatus.PLACED,
                    },
                    include: {
                        storeItem: true,
                        bidder: true,
                    },
                });
            }
            else if (existingBid.status === client_1.StoreItemBidStatus.REJECTED ||
                existingBid.status === client_1.StoreItemBidStatus.CANCELLED) {
                // Daha önce reject/cancel olmuş, tekrar bid verebilsin
                createdOrUpdated = await tx.storeItemBid.update({
                    where: { id: existingBid.id },
                    data: {
                        bid: data.bid,
                        currency: existing.currency,
                        status: client_1.StoreItemBidStatus.PLACED,
                        // istersen createdAt'i de yenileyebilirsin:
                        createdAt: new Date(),
                    },
                    include: {
                        storeItem: true,
                        bidder: true,
                    },
                });
            }
            else {
                // Hâlâ aktif bir bid’i var (PLACED / ACCEPTED vs.)
                throw new error_1.HttpError(409, 'You already have an active bid for this item.', undefined, error_1.ErrorCode.CONFLICT);
            }
            await (0, memoryCore_service_1.reserveFunds)(tx, {
                userId: data.bidderId,
                amount: data.bid,
            });
            const created = createdOrUpdated;
            const bidView = {
                id: created.id,
                storeItemId: created.storeItem.id,
                bidderId: created.bidderId,
                bidderUsername: created.bidder.username,
                bidderAvatarUrl: created.bidder.avatarUrl ?? '',
                storeItemName: created.storeItem.name,
                storeItemDescription: created.storeItem.description,
                storeItemImageUrl: created.storeItem.imageUrl,
                storeItemPrice: created.storeItem.price.toString(),
                storeItemCurrency: created.storeItem.currency,
                storeItemQuantity: created.storeItem.quantity,
                bid: created.bid.toString(),
                currency: created.currency,
                createdAt: created.createdAt,
                status: created.status,
            };
            return bidView;
        });
        logger_1.default.info('storeItem.bid.success', {
            storeItemId: data.storeItemId,
            bidderId: data.bidderId,
            bid: data.bid,
        });
        void (0, notification_queue_1.sendNotificationEvent)({
            userId: existing.sellerId,
            topic: client_1.NotificationTopic.MARKETPLACE,
            templateKey: 'store_item_bidded',
            data: {
                price: result.bid.toString(),
                id: result.storeItemId,
                name: result.storeItemName,
                imageUrl: result.storeItemImageUrl,
                currency: result.storeItemCurrency,
                path: 'store-item-bid',
            },
        });
        return { data: result };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'StoreItemBid');
    }
};
exports.bidStoreItem = bidStoreItem;
//# sourceMappingURL=store.item.service.js.map