"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLfaDebugHandler = exports.getBadgeStatusHandler = void 0;
const badge_service_1 = require("./badge/badge.service");
const error_1 = require("../../core/types/error");
const user_item_service_1 = require("../user/item/user.item.service");
const memoryCore_service_1 = require("../memoryCore/memoryCore.service");
const user_item_service_2 = require("../user/item/user.item.service");
const item_blueprint_1 = require("../items/item.blueprint");
const db_1 = __importDefault(require("../../core/config/db"));
/**
 * Badge durumunu döndürür: set tamamlandı mı, pasifler neler.
 */
const getBadgeStatusHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const status = await (0, badge_service_1.getBadgeStatus)(userId);
        const response = {
            ...status,
            activeBadge: status.activeBadge ? {
                ...status.activeBadge,
                passives: Object.entries(status.activeBadge.passives).map(([key, value]) => ({ key, value })),
            } : null,
        };
        res.json({ data: response });
    }
    catch (error) {
        next(error);
    }
};
exports.getBadgeStatusHandler = getBadgeStatusHandler;
/**
 * Debug/Test endpoint — tüm kullanıcı LFA verilerini toplu döndürür.
 * Sadece development modda çalışır.
 */
const getLfaDebugHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        // Tüm verileri paralel çek
        const [memoryCore, equippedItems, gameItems, badgeStatus] = await Promise.all([
            (0, memoryCore_service_1.getMemoryCoreByUserId)(userId).catch(() => null),
            (0, user_item_service_1.getEquippedGameItems)(userId, 'lfa').catch(() => []),
            (0, user_item_service_2.getUserGameItems)(userId, 'lfa').catch(() => []),
            (0, badge_service_1.getBadgeStatus)(userId),
        ]);
        // Her equipped item'in stat'larını hesapla
        const equippedWithStats = await Promise.all(equippedItems.map(async (item) => {
            const userItem = await db_1.default.userItem.findFirst({
                where: { userId, item: { itemCode: item.itemCode } },
                select: { level: true },
            });
            const stats = (0, item_blueprint_1.calculateItemStats)(item.itemCode, userItem?.level ?? 0);
            return {
                ...item,
                level: userItem?.level ?? 0,
                currentStats: stats,
            };
        }));
        // Blueprint tanımlı tüm itemlerin base + paragon 1000 statlarını göster
        const allBlueprints = Object.entries(item_blueprint_1.ITEM_BLUEPRINTS).map(([code, bp]) => ({
            itemCode: code,
            baseStats: bp.baseStats,
            statsAtLevel0: (0, item_blueprint_1.calculateItemStats)(code, 0),
            statsAtLevel10: (0, item_blueprint_1.calculateItemStats)(code, 10),
            statsAtParagon1000: (0, item_blueprint_1.calculateItemStats)(code, 1000),
        }));
        res.json({
            data: {
                userId,
                memoryCore: memoryCore ? {
                    id: memoryCore.id,
                    p1xBalance: memoryCore.p1xBalance?.toString(),
                    p1xReserved: memoryCore.p1xReserved?.toString(),
                } : null,
                lfa: {
                    equippedItems: equippedWithStats,
                    availableGameItems: gameItems,
                    badge: badgeStatus,
                },
                blueprints: allBlueprints,
            },
        });
    }
    catch (error) {
        next(error);
    }
};
exports.getLfaDebugHandler = getLfaDebugHandler;
//# sourceMappingURL=lfa.controller.js.map