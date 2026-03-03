"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.refineItem = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const error_1 = require("../../core/types/error");
const refinement_config_1 = require("./refinement.config");
const wallet_service_1 = require("../wallet/wallet.service");
/**
 * Refine an item (Upgrade level).
 * Transactional operation to ensure material consumption and cost deduction happens atomically.
 *
 * Flow:
 * 1. Fetch target item & determine next level
 * 2. Determine cost & base chance (standard vs paragon)
 * 3. Validate & consume boost scrolls (additive +5% each, max 5)
 * 4. Deduct currency cost (GOLD or USD)
 * 5. Validate & burn material (copy item or duplicate)
 * 6. Roll RNG with effective chance
 * 7. On success: move item to next level stack
 */
const refineItem = async (userId, payload) => {
    return await db_1.default.$transaction(async (tx) => {
        // 1. Fetch Target Item
        const targetItem = await tx.userItem.findFirst({
            where: { id: payload.userItemId, userId },
            include: { item: true },
        });
        if (!targetItem) {
            throw new error_1.HttpError(404, 'Item not found');
        }
        const currentLevel = targetItem.level;
        const nextLevel = currentLevel + 1;
        const isParagon = currentLevel >= refinement_config_1.REFINEMENT_CONFIG.MAX_STANDARD_LEVEL;
        // 2. Determine Cost & Base Chance
        let cost;
        let baseChance;
        if (isParagon) {
            cost = refinement_config_1.REFINEMENT_CONFIG.PARAGON.BASE_COST;
            baseChance = refinement_config_1.REFINEMENT_CONFIG.PARAGON.BASE_CHANCE;
        }
        else {
            const config = refinement_config_1.REFINEMENT_CONFIG.LEVELS[nextLevel];
            if (!config) {
                throw new error_1.HttpError(400, 'Max level reached or configuration missing');
            }
            cost = config.cost;
            baseChance = config.chance;
        }
        // 3. Validate & Consume Boost Scrolls
        const boostCount = payload.boostItemCount ?? 0;
        let boostItemsUsed = 0;
        if (boostCount > 0) {
            if (boostCount > refinement_config_1.REFINEMENT_CONFIG.BOOST.MAX_PER_ATTEMPT) {
                throw new error_1.HttpError(400, `Max ${refinement_config_1.REFINEMENT_CONFIG.BOOST.MAX_PER_ATTEMPT} boost scrolls per attempt`);
            }
            // Find the boost scroll item definition
            const boostItem = await tx.item.findUnique({
                where: { itemCode: refinement_config_1.REFINEMENT_CONFIG.BOOST.ITEM_CODE },
            });
            if (!boostItem) {
                throw new error_1.HttpError(500, 'System Error: Boost scroll item not found');
            }
            // Find user's boost scroll inventory (level 0 — no level system)
            const userBoost = await tx.userItem.findUnique({
                where: {
                    user_item_unique_user_item: {
                        userId,
                        itemId: boostItem.id,
                        level: 0,
                    },
                },
            });
            if (!userBoost || userBoost.quantity < boostCount) {
                throw new error_1.HttpError(400, 'Insufficient Refinement Boost Scrolls');
            }
            // Consume boost scrolls
            if (userBoost.quantity > boostCount) {
                await tx.userItem.update({
                    where: { id: userBoost.id },
                    data: { quantity: { decrement: boostCount } },
                });
            }
            else {
                await tx.userItem.delete({ where: { id: userBoost.id } });
            }
            boostItemsUsed = boostCount;
        }
        // Calculate effective chance (base + boost additive)
        const effectiveChance = baseChance + boostItemsUsed * refinement_config_1.REFINEMENT_CONFIG.BOOST.CHANCE_PER_ITEM;
        // 4. Check & Deduct Currency Cost
        const wallet = await tx.wallet.findUnique({ where: { userId }, include: { poolBalances: true } });
        if (!wallet)
            throw new error_1.HttpError(404, 'Wallet not found');
        if (cost.currency === 'GOLD') {
            // Gold is an Item, not in Wallet table
            const goldItem = await tx.item.findUnique({ where: { itemCode: 'GOLD' } });
            if (!goldItem)
                throw new error_1.HttpError(500, 'System Error: Gold item not found');
            const userGold = await tx.userItem.findUnique({
                where: {
                    user_item_unique_user_item: {
                        userId,
                        itemId: goldItem.id,
                        level: 0, // Gold has no level
                    },
                },
            });
            if (!userGold || userGold.quantity < cost.amount) {
                throw new error_1.HttpError(400, 'Insufficient Gold');
            }
            await tx.userItem.update({
                where: { id: userGold.id },
                data: { quantity: { decrement: cost.amount } },
            });
        }
        else if (cost.currency === 'USD') {
            const totalUsdBalance = wallet.poolBalances.reduce((sum, pb) => sum + pb.usdBalance.toNumber(), 0);
            if (totalUsdBalance < cost.amount) {
                throw new error_1.HttpError(400, 'Insufficient USD');
            }
            await (0, wallet_service_1.withDrawFunds)(tx, {
                userId,
                amount: cost.amount,
                source: 'BALANCE',
            });
        }
        // 5. Validate & Burn Material
        let materialBurnedId = null;
        if (payload.useCopyItem && payload.copyItemUserItemId) {
            // Logic for Copy Item (Scroll)
            if (isParagon) {
                throw new error_1.HttpError(400, 'Cannot use Copy Item for Paragon levels');
            }
            if (currentLevel > refinement_config_1.REFINEMENT_CONFIG.COPY_ITEM_MAX_LEVEL_USAGE) {
                throw new error_1.HttpError(400, 'This item level is too high for Copy Item');
            }
            const copyItem = await tx.userItem.findFirst({
                where: { id: payload.copyItemUserItemId, userId },
                include: { item: true },
            });
            if (!copyItem)
                throw new error_1.HttpError(404, 'Copy Item not found');
            // Decrement Copy Item
            if (copyItem.quantity > 1) {
                await tx.userItem.update({
                    where: { id: copyItem.id },
                    data: { quantity: { decrement: 1 } },
                });
            }
            else {
                await tx.userItem.delete({ where: { id: copyItem.id } });
            }
            materialBurnedId = copyItem.id;
        }
        else {
            // Logic for Duplicate Item
            if (targetItem.quantity >= 2) {
                // Can use same stack
                await tx.userItem.update({
                    where: { id: targetItem.id },
                    data: { quantity: { decrement: 1 } },
                });
                materialBurnedId = targetItem.id;
            }
            else {
                // Find another stack
                const materialStack = await tx.userItem.findFirst({
                    where: {
                        userId,
                        itemId: targetItem.itemId,
                        level: currentLevel,
                        id: { not: targetItem.id },
                    },
                });
                if (!materialStack) {
                    throw new error_1.HttpError(400, 'Missing material item (duplicate required)');
                }
                if (materialStack.quantity > 1) {
                    await tx.userItem.update({
                        where: { id: materialStack.id },
                        data: { quantity: { decrement: 1 } },
                    });
                }
                else {
                    await tx.userItem.delete({ where: { id: materialStack.id } });
                }
                materialBurnedId = materialStack.id;
            }
        }
        // 6. Roll RNG
        const roll = Math.random() * 100;
        const success = roll <= effectiveChance;
        if (success) {
            // Success!
            // Decrement Source (Base)
            const updatedSource = await tx.userItem.findUnique({ where: { id: targetItem.id } });
            if (!updatedSource || updatedSource.quantity < 1) {
                throw new error_1.HttpError(500, 'Critical: Source item vanished');
            }
            if (updatedSource.quantity > 1) {
                await tx.userItem.update({
                    where: { id: targetItem.id },
                    data: { quantity: { decrement: 1 } },
                });
            }
            else {
                await tx.userItem.delete({ where: { id: targetItem.id } });
            }
            // Increment/Create Destination
            const destStack = await tx.userItem.findUnique({
                where: {
                    user_item_unique_user_item: {
                        userId,
                        itemId: targetItem.itemId,
                        level: nextLevel,
                    },
                },
            });
            if (destStack) {
                await tx.userItem.update({
                    where: { id: destStack.id },
                    data: { quantity: { increment: 1 } },
                });
            }
            else {
                await tx.userItem.create({
                    data: {
                        userId,
                        itemId: targetItem.itemId,
                        level: nextLevel,
                        quantity: 1,
                    },
                });
            }
            return {
                success: true,
                newLevel: nextLevel,
                consumedMaterials: materialBurnedId ? [materialBurnedId] : [],
                costPaid: cost,
                message: 'Refinement Successful',
                isParagon,
                boostItemsUsed,
                effectiveChance,
            };
        }
        else {
            // Failure
            return {
                success: false,
                newLevel: currentLevel,
                consumedMaterials: materialBurnedId ? [materialBurnedId] : [],
                costPaid: cost,
                message: 'Refinement Failed',
                isParagon,
                boostItemsUsed,
                effectiveChance,
            };
        }
    });
};
exports.refineItem = refineItem;
//# sourceMappingURL=refinement.service.js.map