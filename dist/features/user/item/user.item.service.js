"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.reserveUserItemReservation = exports.getUserItemByItemId = exports.getUserItemById = void 0;
exports.getUserItems = getUserItems;
exports.releaseUserItemReservation = releaseUserItemReservation;
exports.soldoutUserItemReservation = soldoutUserItemReservation;
exports.transferUserItem = transferUserItem;
exports.getUserGameItems = getUserGameItems;
exports.consumeUserItemByCode = consumeUserItemByCode;
exports.addUserItemByCode = addUserItemByCode;
exports.getEquippedGameItems = getEquippedGameItems;
exports.equipUserItem = equipUserItem;
exports.unequipUserItem = unequipUserItem;
const logger_1 = __importDefault(require("../../../core/config/logger"));
const filter_parser_1 = require("../../../utils/filter-parser");
const deployment_by_1 = require("../../../utils/deployment-by");
const cursor_helper_1 = require("../../../utils/cursor-helper");
const client_1 = require("@prisma/client");
const user_item_config_1 = require("./user.item.config");
const problems_1 = require("../../../utils/problems");
const error_1 = require("../../../core/types/error");
const db_1 = __importDefault(require("../../../core/config/db"));
const user_item_schema_1 = require("./user.item.schema");
const badge_service_1 = require("../../v3-badge/badge.service");
const lfa_service_1 = require("../../lfa/lfa.service");
/** Kullanıcının item'larını listeler (paged/list) — availableQuantity her zaman hesaplanır. */
async function getUserItems(req, userId) {
    try {
        const { search, query, cursor, limit, sort } = req.query;
        logger_1.default.debug('user.items.list.start', { userId, cursor, limit, sort });
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: [], // istersen item.name vb. ekleyebiliriz
        });
        const where = {
            ...baseWhere,
            userId,
            quantity: { gt: 0 },
        };
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, user_item_config_1.USER_ITEM_SORT_CFG, user_item_config_1.USER_ITEM_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        // 1) sayfa verisini çek
        const page = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: args => db_1.default.userItem.findMany({
                ...args,
                include: { item: true },
            }),
            sortCfg: user_item_config_1.USER_ITEM_SORT_CFG,
            cursorDefaults: user_item_config_1.USER_ITEM_CURSOR_DEFAULTS,
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
            mapRow: userItem => ({
                id: userItem.id,
                userId: userItem.userId,
                itemId: userItem.item.id,
                itemCode: userItem.item.itemCode,
                quantity: userItem.quantity,
                // geçici; aşağıda gerçek available ile güncellenecek
                availableQuantity: userItem.quantity,
                level: userItem.level,
                consumable: userItem.item.consumable,
                name: userItem.item.name,
                description: userItem.item.description,
                imageUrl: userItem.item.imageUrl,
                createdAt: userItem.createdAt,
                metadata: userItem.item.metadata,
            }),
        });
        // 2) tek sorguda aktif rezervleri topla ve available'ı güncelle
        if (page.data.length > 0) {
            const userItemIds = page.data.map(r => r.id);
            // Eski Store sistemi rezervasyonları
            const storeHolds = await db_1.default.userItemReservation.groupBy({
                by: ['userItemId'],
                where: {
                    userItemId: { in: userItemIds },
                    status: client_1.UserItemReservationStatus.ACTIVE,
                },
                _sum: {
                    quantity: true,
                    consumedQuantity: true,
                },
            });
            // Yeni Marketplace V2 sistemi rezervasyonları
            const marketHolds = await db_1.default.marketItemReservation.groupBy({
                by: ['userItemId'],
                where: {
                    userItemId: { in: userItemIds },
                    status: client_1.MarketItemReservationStatus.ACTIVE,
                },
                _sum: {
                    quantity: true,
                    consumedQuantity: true,
                },
            });
            // Store holdları map'e çevir
            const storeHoldMap = new Map(storeHolds.map(h => {
                const q = Number(h._sum.quantity ?? 0);
                const cq = Number(h._sum.consumedQuantity ?? 0);
                return [h.userItemId, Math.max(q - cq, 0)];
            }));
            // Market holdları map'e çevir
            const marketHoldMap = new Map(marketHolds.map(h => {
                const q = Number(h._sum.quantity ?? 0);
                const cq = Number(h._sum.consumedQuantity ?? 0);
                return [h.userItemId, Math.max(q - cq, 0)];
            }));
            for (const row of page.data) {
                const storeHold = storeHoldMap.get(row.id) ?? 0;
                const marketHold = marketHoldMap.get(row.id) ?? 0;
                const totalHold = storeHold + marketHold;
                row.availableQuantity = Math.max(row.quantity - totalHold, 0);
            }
        }
        logger_1.default.info('user.items.list.success.cursor', { count: page.data.length });
        return page;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'User Items');
    }
}
const getUserItemById = async (db = db_1.default, userItemId) => {
    try {
        logger_1.default.debug('userItem.get.start', { userItemId });
        // userItem temel bilgileri
        const userItem = await db.userItem.findUnique({
            where: { id: userItemId, quantity: { gt: 0 } },
            select: {
                userId: true,
                itemId: true,
                quantity: true,
                level: true,
                item: {
                    select: {
                        id: true,
                        itemCode: true,
                        consumable: true,
                        name: true,
                        description: true,
                        imageUrl: true,
                        gameId: true,
                        categoryId: true,
                        game: { select: { name: true } },
                        category: { select: { name: true } },
                        metadata: true,
                    },
                },
            },
        });
        if (!userItem) {
            throw new error_1.HttpError(404, `user item ${userItemId} is not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        }
        // aktif rezervleri topla (Eski Store sistemi)
        const storeHoldAgg = await db.userItemReservation.aggregate({
            where: { userItemId, status: client_1.UserItemReservationStatus.ACTIVE },
            _sum: { quantity: true, consumedQuantity: true },
        });
        // aktif rezervleri topla (Yeni Marketplace V2 sistemi)
        const marketHoldAgg = await db.marketItemReservation.aggregate({
            where: { userItemId, status: client_1.MarketItemReservationStatus.ACTIVE },
            _sum: { quantity: true, consumedQuantity: true },
        });
        const storeHold = Math.max((storeHoldAgg._sum.quantity ?? 0) - (storeHoldAgg._sum.consumedQuantity ?? 0), 0);
        const marketHold = Math.max((marketHoldAgg._sum.quantity ?? 0) - (marketHoldAgg._sum.consumedQuantity ?? 0), 0);
        const activeHold = storeHold + marketHold;
        const available = Math.max(userItem.quantity - activeHold, 0);
        const view = {
            id: userItemId,
            userId: userItem.userId,
            itemId: userItem.item.id,
            itemCode: userItem.item.itemCode,
            quantity: userItem.quantity, // total owned
            availableQuantity: available, // her daim net available
            level: userItem.level,
            consumable: userItem.item.consumable,
            name: userItem.item.name,
            description: userItem.item.description,
            imageUrl: userItem.item.imageUrl,
            gameId: userItem.item.gameId ?? undefined,
            categoryId: userItem.item.categoryId ?? undefined,
            game: userItem.item.game?.name,
            category: userItem.item.category?.name,
            metadata: userItem.item.metadata,
        };
        logger_1.default.info('userItem.get.success', { userItemId });
        return view;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserItem');
    }
};
exports.getUserItemById = getUserItemById;
const getUserItemByItemId = async (db = db_1.default, userId, itemId, level = 0) => {
    try {
        logger_1.default.debug('userItem.getByItemId.start', { userId, itemId, level });
        // userId, itemId, level ile unique constraint kullanarak userItem'ı bul
        const userItem = await db.userItem.findUnique({
            where: { user_item_unique_user_item: { userId, itemId, level } },
            select: {
                id: true,
                userId: true,
                itemId: true,
                quantity: true,
                level: true,
                item: {
                    select: {
                        id: true,
                        itemCode: true,
                        consumable: true,
                        name: true,
                        description: true,
                        imageUrl: true,
                        gameId: true,
                        categoryId: true,
                        game: { select: { name: true } },
                        category: { select: { name: true } },
                        metadata: true,
                    },
                },
            },
        });
        if (!userItem) {
            throw new error_1.HttpError(404, `user item with userId ${userId} and itemId ${itemId} is not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        }
        // aktif rezervleri topla (Eski Store sistemi)
        const storeHoldAgg = await db.userItemReservation.aggregate({
            where: { userItemId: userItem.id, status: client_1.UserItemReservationStatus.ACTIVE },
            _sum: { quantity: true, consumedQuantity: true },
        });
        // aktif rezervleri topla (Yeni Marketplace V2 sistemi)
        const marketHoldAgg = await db.marketItemReservation.aggregate({
            where: { userItemId: userItem.id, status: client_1.MarketItemReservationStatus.ACTIVE },
            _sum: { quantity: true, consumedQuantity: true },
        });
        const storeHold = Math.max((storeHoldAgg._sum.quantity ?? 0) - (storeHoldAgg._sum.consumedQuantity ?? 0), 0);
        const marketHold = Math.max((marketHoldAgg._sum.quantity ?? 0) - (marketHoldAgg._sum.consumedQuantity ?? 0), 0);
        const activeHold = storeHold + marketHold;
        const available = Math.max(userItem.quantity - activeHold, 0);
        const view = {
            id: userItem.id,
            userId: userItem.userId,
            itemId: userItem.item.id,
            itemCode: userItem.item.itemCode,
            quantity: userItem.quantity, // total owned
            availableQuantity: available, // her daim net available
            level: userItem.level,
            consumable: userItem.item.consumable,
            name: userItem.item.name,
            description: userItem.item.description,
            imageUrl: userItem.item.imageUrl,
            gameId: userItem.item.gameId ?? undefined,
            categoryId: userItem.item.categoryId ?? undefined,
            game: userItem.item.game?.name,
            category: userItem.item.category?.name,
            metadata: userItem.item.metadata,
        };
        logger_1.default.info('userItem.getByItemId.success', { userId, itemId, userItemId: userItem.id });
        return view;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserItem');
    }
};
exports.getUserItemByItemId = getUserItemByItemId;
const reserveUserItemReservation = async (tx, cmd) => {
    try {
        const data = user_item_schema_1.reserveItemCommandSchema.parse(cmd);
        logger_1.default.debug('userItem.reserve.start', { ...data });
        // Serialize reservations per user item to prevent concurrent double-listing.
        await tx.$queryRaw `SELECT id FROM "UserItem" WHERE id = ${data.userItemId} FOR UPDATE`;
        const userItem = await (0, exports.getUserItemById)(tx, data.userItemId);
        if (userItem.availableQuantity < data.quantity) {
            throw new error_1.HttpError(409, 'INSUFFICIENT_AVAILABLE_QUANTITY', undefined, error_1.ErrorCode.CONFLICT);
        }
        const created = await tx.userItemReservation.create({
            data: {
                ...data,
                userId: userItem.userId,
                itemId: userItem.itemId,
                status: client_1.UserItemReservationStatus.ACTIVE,
                consumedQuantity: 0,
            },
        });
        logger_1.default.info('userItem.reserve.success', { userItemId: created.userItemId });
        return created;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserItemReservation');
    }
};
exports.reserveUserItemReservation = reserveUserItemReservation;
async function releaseUserItemReservation(tx, storeItemId) {
    try {
        logger_1.default.debug('userItem.release.start', { storeItemId });
        // unique olduğundan findUnique kullanılabilir (schema'da unique olmalı)
        const res = await tx.userItemReservation.findUnique({
            where: { storeItemId }, // <-- @unique(storeItemId)
            select: { id: true, status: true },
        });
        if (!res) {
            logger_1.default.info('userItem.release.skip', { storeItemId, reason: 'no_reservation' });
            return { released: false };
        }
        if (res.status !== client_1.UserItemReservationStatus.ACTIVE) {
            logger_1.default.info('userItem.release.skip', { storeItemId, reason: `status_${res.status}` });
            return { released: false };
        }
        await tx.userItemReservation.update({
            where: { storeItemId },
            data: { status: client_1.UserItemReservationStatus.CANCELLED },
        });
        logger_1.default.info('userItem.release.success', { storeItemId, reservationId: res.id });
        return { released: true };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserItemReservation');
    }
}
async function soldoutUserItemReservation(tx, storeItemId) {
    try {
        logger_1.default.debug('userItem.soldout.start', { storeItemId });
        const res = await tx.userItemReservation.findUnique({
            where: { storeItemId },
            select: { id: true, status: true, quantity: true },
        });
        if (!res) {
            logger_1.default.info('userItem.soldout.skip', { storeItemId, reason: 'no_reservation' });
            return { updated: false };
        }
        if (res.status !== client_1.UserItemReservationStatus.ACTIVE) {
            logger_1.default.info('userItem.soldout.skip', { storeItemId, reason: `status_${res.status}` });
            return { updated: false };
        }
        await tx.userItemReservation.update({
            where: { storeItemId },
            data: {
                status: client_1.UserItemReservationStatus.SOLDOUT,
                consumedQuantity: res.quantity, // tamamını tüket
            },
        });
        logger_1.default.info('userItem.soldout.success', { storeItemId, reservationId: res.id });
        return { updated: true };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserItemReservation');
    }
}
async function transferUserItem(tx, cmd) {
    const data = user_item_schema_1.transferItemCommandSchema.parse(cmd);
    const { fromUserItemId, toUserId, itemId, quantity } = data;
    logger_1.default.debug('userItem.transfer.start', { fromUserItemId, toUserId, itemId, quantity });
    const seller = await tx.userItem.findUnique({
        where: { id: fromUserItemId },
        select: { id: true, userId: true, itemId: true, quantity: true },
    });
    if (!seller)
        throw new error_1.HttpError(404, `user item ${fromUserItemId} is not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
    if (seller.itemId !== itemId)
        throw new error_1.HttpError(400, 'ITEM_MISMATCH');
    if (seller.userId === toUserId)
        throw new error_1.HttpError(400, 'CANNOT_TRANSFER_TO_SAME_USER');
    // 1) Satıcıdan güvenli düş
    const dec = await tx.userItem.updateMany({
        where: { id: fromUserItemId, userId: seller.userId, itemId, quantity: { gte: quantity } },
        data: { quantity: { decrement: quantity } },
    });
    if (dec.count === 0)
        throw new error_1.HttpError(400, 'INSUFFICIENT_QUANTITY');
    // 2) Alıcıya ekle (composite unique: userId+itemId+level)
    // Transfer edilen item aynı level'da alıcıya eklenir
    const sellerItem = await tx.userItem.findUnique({
        where: { id: fromUserItemId },
        select: { level: true },
    });
    const itemLevel = sellerItem?.level ?? 0;
    await tx.userItem.upsert({
        where: { user_item_unique_user_item: { userId: toUserId, itemId, level: itemLevel } },
        update: { quantity: { increment: quantity } },
        create: { userId: toUserId, itemId, level: itemLevel, quantity },
    });
    logger_1.default.info('userItem.transfer.success', {
        fromUserItemId,
        sellerId: seller.userId,
        toUserId,
        itemId,
        quantity,
    });
    return { transferred: true, quantity };
}
async function getUserGameItems(userId, game) {
    try {
        logger_1.default.debug('user.game.items.get.start', { userId, game });
        const items = await db_1.default.userItem.findMany({
            where: {
                userId,
                item: { game: { slug: game } },
                quantity: { gt: 0 },
            },
            include: {
                item: true,
                userItemReservations: {
                    where: { status: client_1.UserItemReservationStatus.ACTIVE },
                    select: { quantity: true, consumedQuantity: true },
                },
                marketItemReservations: {
                    where: { status: client_1.MarketItemReservationStatus.ACTIVE },
                    select: { quantity: true, consumedQuantity: true },
                },
                userItemEquipments: {
                    where: { gameSlug: game },
                    select: { id: true },
                },
            },
        });
        const processedItems = items.map(userItem => {
            const storeReservedAmount = userItem.userItemReservations.reduce((sum, res) => sum + Math.max((res.quantity ?? 0) - (res.consumedQuantity ?? 0), 0), 0);
            const marketReservedAmount = userItem.marketItemReservations.reduce((sum, res) => sum + Math.max((res.quantity ?? 0) - (res.consumedQuantity ?? 0), 0), 0);
            const totalReservedAmount = storeReservedAmount + marketReservedAmount;
            const availableQuantity = Math.max(userItem.quantity - totalReservedAmount, 0);
            return {
                ...userItem,
                availableQuantity,
            };
        });
        const availableItems = processedItems.filter(item => item.availableQuantity > 0);
        logger_1.default.info('user.game.items.get.success', { userId, game, count: availableItems.length });
        return availableItems.map(item => ({
            id: item.id,
            name: item.item.name,
            description: item.item.description,
            imageUrl: item.item.imageUrl,
            metadata: item.item.metadata,
            itemCode: item.item.itemCode,
            categoryId: item.item.categoryId,
            availableQuantity: item.availableQuantity,
            equippedCount: item.userItemEquipments.length,
        }));
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserItem');
    }
}
async function consumeUserItemByCode(tx, userId, itemCode, quantity, level = 0) {
    try {
        const item = await tx.item.findUnique({
            where: { itemCode },
            select: { id: true },
        });
        if (!item) {
            throw new error_1.HttpError(404, `Item ${itemCode} not found`);
        }
        const userItem = await tx.userItem.findUnique({
            where: { user_item_unique_user_item: { userId, itemId: item.id, level } },
        });
        if (!userItem || userItem.quantity < quantity) {
            const errorCode = itemCode === 'GOLD' ? 'INSUFFICIENT_GOLD' : `INSUFFICIENT_${itemCode}`;
            throw new error_1.HttpError(400, errorCode, undefined, errorCode);
        }
        return await tx.userItem.update({
            where: { id: userItem.id },
            data: { quantity: { decrement: quantity } },
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserItem');
    }
}
async function addUserItemByCode(tx, userId, itemCode, quantity, level = 0) {
    try {
        const item = await tx.item.findUnique({
            where: { itemCode },
            select: { id: true },
        });
        if (!item) {
            throw new error_1.HttpError(404, `Item ${itemCode} not found`);
        }
        return await tx.userItem.upsert({
            where: { user_item_unique_user_item: { userId, itemId: item.id, level } },
            update: { quantity: { increment: quantity } },
            create: { userId, itemId: item.id, level, quantity },
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserItem');
    }
}
// ============== EQUIPMENT FUNCTIONS ==============
/**
 * Oyuna özel equipped itemleri listeler (slot bilgisi ile).
 */
async function getEquippedGameItems(userId, gameSlug) {
    try {
        logger_1.default.debug('user.equipped.items.get.start', { userId, gameSlug });
        // Kullanıcının bu oyundaki tüm itemlerini ve equipment durumlarını çek
        const items = await db_1.default.userItem.findMany({
            where: {
                userId,
                item: { game: { slug: gameSlug } },
                quantity: { gt: 0 },
            },
            include: {
                item: true,
                userItemEquipments: {
                    where: { gameSlug },
                    select: { slot: true },
                },
                userItemReservations: {
                    where: { status: client_1.UserItemReservationStatus.ACTIVE },
                    select: { quantity: true, consumedQuantity: true },
                },
                marketItemReservations: {
                    where: { status: client_1.MarketItemReservationStatus.ACTIVE },
                    select: { quantity: true, consumedQuantity: true },
                },
            },
        });
        const processedItems = items.map(userItem => {
            const storeReservedAmount = userItem.userItemReservations.reduce((sum, res) => sum + Math.max((res.quantity ?? 0) - (res.consumedQuantity ?? 0), 0), 0);
            const marketReservedAmount = userItem.marketItemReservations.reduce((sum, res) => sum + Math.max((res.quantity ?? 0) - (res.consumedQuantity ?? 0), 0), 0);
            const totalReservedAmount = storeReservedAmount + marketReservedAmount;
            const availableQuantity = Math.max(userItem.quantity - totalReservedAmount, 0);
            return {
                ...userItem,
                availableQuantity,
            };
        });
        // available > 0 veya equipped olanları filtrele
        const result = processedItems
            .filter(userItem => {
            const isEquipped = userItem.userItemEquipments.length > 0;
            return userItem.availableQuantity > 0 || isEquipped;
        })
            .map(userItem => ({
            id: userItem.id,
            name: userItem.item.name,
            description: userItem.item.description,
            imageUrl: userItem.item.imageUrl,
            metadata: userItem.item.metadata,
            itemCode: userItem.item.itemCode,
            categoryId: userItem.item.categoryId,
            availableQuantity: userItem.availableQuantity,
            equippedSlot: userItem.userItemEquipments[0]?.slot ?? null,
        }));
        logger_1.default.info('user.equipped.items.get.success', { userId, gameSlug, count: result.length });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserItemEquipment');
    }
}
/**
 * Bir itemi belirtilen slota takar.
 */
async function equipUserItem(userId, userItemId, gameSlug, slot) {
    try {
        logger_1.default.debug('user.item.equip.start', { userId, userItemId, gameSlug, slot });
        // Only slots 1, 2, 3 are valid — slot 0 does not exist
        if (slot < 1 || slot > 3) {
            throw new error_1.HttpError(400, `Invalid slot: ${slot}. Valid slots are 1, 2, 3.`);
        }
        // UserItem'ın bu kullanıcıya ait olduğunu ve ilgili oyuna ait olduğunu kontrol et
        const userItem = await db_1.default.userItem.findFirst({
            where: {
                id: userItemId,
                userId,
                item: { game: { slug: gameSlug } },
                quantity: { gt: 0 },
            },
            include: { item: true },
        });
        if (!userItem) {
            throw new error_1.HttpError(404, 'UserItem not found or not available', undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        }
        // Zaten bu oyunda equipped mı kontrol et
        const existingEquip = await db_1.default.userItemEquipment.findUnique({
            where: { userItemId_gameSlug: { userItemId, gameSlug } },
        });
        if (existingEquip) {
            // Sadece slot değiştir
            const updated = await db_1.default.userItemEquipment.update({
                where: { id: existingEquip.id },
                data: { slot },
                include: { userItem: { include: { item: true } } },
            });
            logger_1.default.info('user.item.equip.slot.updated', { userId, userItemId, gameSlug, slot });
            return { ...updated, name: updated.userItem.item.name, itemCode: updated.userItem.item.itemCode, imageUrl: updated.userItem.item.imageUrl, availableQuantity: updated.userItem.quantity, equippedCount: 1 };
        }
        // Aynı slot'ta başka item var mı? Varsa kaldır (swap)
        await db_1.default.userItemEquipment.deleteMany({
            where: { userId, gameSlug, slot },
        });
        // Yeni equipment oluştur
        const equipment = await db_1.default.userItemEquipment.create({
            data: {
                userId,
                userItemId,
                gameSlug,
                slot,
            },
            include: { userItem: { include: { item: true } } },
        });
        logger_1.default.info('user.item.equip.success', { userId, userItemId, gameSlug, slot, equippedCount: 1 });
        // Badge paragon otomatik senkronizasyonu
        (0, badge_service_1.syncBadgeOnEquipChange)(userId, gameSlug).catch(e => logger_1.default.warn('[Badge] sync failed after equip', e));
        // 2026-05-05 — Faz 2.1: LFA equipment effects cache 30s TTL ile çalışıyordu;
        // user item taktığında 0-30s bonus invisible kalıyordu. Equip sonrası cache
        // invalidate → bonus anında devreye girer.
        if (gameSlug === 'lfa') {
            (0, lfa_service_1.invalidateEquippedEffectsCache)(userId);
        }
        return { ...equipment, name: equipment.userItem.item.name, itemCode: equipment.userItem.item.itemCode, imageUrl: equipment.userItem.item.imageUrl, availableQuantity: equipment.userItem.quantity, equippedCount: 1 };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserItemEquipment');
    }
}
/**
 * Belirtilen slot'taki itemi çıkarır.
 */
async function unequipUserItem(userId, gameSlug, slot) {
    try {
        logger_1.default.debug('user.item.unequip.start', { userId, gameSlug, slot });
        const deleted = await db_1.default.userItemEquipment.deleteMany({
            where: { userId, gameSlug, slot },
        });
        if (deleted.count === 0) {
            logger_1.default.info('user.item.unequip.skip', { userId, gameSlug, slot, reason: 'no_equipment' });
            return { unequipped: false, equippedCount: 0 };
        }
        logger_1.default.info('user.item.unequip.success', { userId, gameSlug, slot });
        // Badge paragon otomatik senkronizasyonu — set kırıldıysa badge deaktif
        (0, badge_service_1.syncBadgeOnEquipChange)(userId, gameSlug).catch(e => logger_1.default.warn('[Badge] sync failed after unequip', e));
        // 2026-05-05 — Faz 2.1: equip ile aynı mantık, çıkarınca da cache temizle
        // ki kalan slot effects taze hesaplansın.
        if (gameSlug === 'lfa') {
            (0, lfa_service_1.invalidateEquippedEffectsCache)(userId);
        }
        return { unequipped: true, equippedCount: 0 };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UserItemEquipment');
    }
}
//# sourceMappingURL=user.item.service.js.map