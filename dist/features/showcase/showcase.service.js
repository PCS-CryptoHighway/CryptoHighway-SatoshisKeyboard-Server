"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getShowcase = getShowcase;
exports.updateShowcase = updateShowcase;
const db_1 = __importDefault(require("../../core/config/db"));
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const badge_service_1 = require("../lfa/badge/badge.service");
async function getShowcase(userId) {
    try {
        const user = await db_1.default.user.findUnique({
            where: { id: userId },
            select: { showcase: true },
        });
        if (!user)
            throw new error_1.HttpError(404, 'User not found');
        // Badge durumunu kontrol et (slot 1 için)
        const badgeStatus = await (0, badge_service_1.getBadgeStatus)(userId);
        // Showcase item'larını çek
        let showcaseItems = [];
        if (user.showcase.length) {
            const userItems = await db_1.default.userItem.findMany({
                where: {
                    id: { in: user.showcase },
                    userId: userId,
                },
                include: {
                    item: true,
                },
            });
            const itemMap = new Map(userItems.map(i => [i.id, i]));
            const orderedItems = user.showcase.map(id => itemMap.get(id)).filter(Boolean);
            showcaseItems = orderedItems.map(entry => {
                if (!entry)
                    return null;
                return {
                    id: entry.id,
                    itemId: entry.itemId,
                    quantity: entry.quantity,
                    level: entry.level,
                    name: entry.item.name,
                    imageUrl: entry.item.imageUrl,
                };
            });
        }
        return {
            badge: badgeStatus.activeBadge
                ? {
                    setComplete: badgeStatus.setComplete,
                    ...badgeStatus.activeBadge,
                }
                : {
                    setComplete: badgeStatus.setComplete,
                    setItems: badgeStatus.setItems,
                },
            items: showcaseItems,
        };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Showcase.get');
    }
}
async function updateShowcase(userId, itemIds) {
    try {
        if (!Array.isArray(itemIds))
            throw new error_1.HttpError(400, 'items must be an array');
        if (itemIds.length > 3)
            throw new error_1.HttpError(400, 'Max 3 items allowed in showcase');
        if (itemIds.length > 0) {
            const count = await db_1.default.userItem.count({
                where: {
                    id: { in: itemIds },
                    userId: userId,
                },
            });
            if (count !== itemIds.length) {
                throw new error_1.HttpError(400, 'One or more items do not verify ownership');
            }
        }
        await db_1.default.user.update({
            where: { id: userId },
            data: { showcase: itemIds },
        });
        return getShowcase(userId);
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Showcase.update');
    }
}
//# sourceMappingURL=showcase.service.js.map