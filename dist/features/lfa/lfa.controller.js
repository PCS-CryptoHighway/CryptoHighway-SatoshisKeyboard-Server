"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLfaDebugHandler = exports.getBadgeStatusHandler = exports.getUserLfaStatsHandler = exports.submitLfaScoreHandler = exports.claimLfaHandler = void 0;
const lfa_service_1 = require("./lfa.service");
const badge_service_1 = require("./badge/badge.service");
const error_1 = require("../../core/types/error");
const user_item_service_1 = require("../user/item/user.item.service");
const wallet_service_1 = require("../wallet/wallet.service");
const user_item_service_2 = require("../user/item/user.item.service");
const item_blueprint_1 = require("../items/item.blueprint");
const db_1 = __importDefault(require("../../core/config/db"));
const claimLfaHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        const command = {
            userId,
            combo: req.body.combo,
        };
        const result = await (0, lfa_service_1.claimLfa)(command);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.claimLfaHandler = claimLfaHandler;
const submitLfaScoreHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        const { score, mr } = req.body;
        const command = {
            userId,
            score,
            mr,
        };
        await (0, lfa_service_1.submitLfaScore)(command);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.submitLfaScoreHandler = submitLfaScoreHandler;
const getUserLfaStatsHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(401, 'Unauthorized');
        }
        const { periodType } = req.query;
        const stats = await (0, lfa_service_1.getUserLfaStats)(userId, periodType);
        res.json({ data: stats });
    }
    catch (error) {
        next(error);
    }
};
exports.getUserLfaStatsHandler = getUserLfaStatsHandler;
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
        const [wallet, equippedItems, gameItems, badgeStatus, lfaStats] = await Promise.all([
            (0, wallet_service_1.getWalletByUserId)(userId).catch(() => null),
            (0, user_item_service_1.getEquippedGameItems)(userId, 'lfa').catch(() => []),
            (0, user_item_service_2.getUserGameItems)(userId, 'lfa').catch(() => []),
            (0, badge_service_1.getBadgeStatus)(userId),
            (0, lfa_service_1.getUserLfaStats)(userId, 'DAILY'),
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
                wallet: wallet ? {
                    id: wallet.id,
                    p1xBalance: wallet.p1xBalance?.toString(),
                    p1xReserved: wallet.p1xReserved?.toString(),
                } : null,
                lfa: {
                    equippedItems: equippedWithStats,
                    availableGameItems: gameItems,
                    badge: badgeStatus,
                    stats: lfaStats,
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