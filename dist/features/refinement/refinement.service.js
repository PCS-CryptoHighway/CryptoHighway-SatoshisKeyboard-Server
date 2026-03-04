"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRefinementBlueprints = exports.getRefinementPreview = exports.refineItem = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const error_1 = require("../../core/types/error");
const wallet_service_1 = require("../wallet/wallet.service");
const item_blueprint_1 = require("../items/item.blueprint");
/**
 * Refine an item (Upgrade level).
 * Logic:
 * - Standard (0 to +10): 100% Success, NO materials required. Costs USD + Gold.
 * - Paragon (+10 and above): Fixed Success (25%), Requires Duplicate (any level) OR Copy Scroll. Costs USD + Gold.
 */
const refineItem = async (userId, payload) => {
    return await db_1.default.$transaction(async (tx) => {
        const dbConfig = await tx.refinementConfig.findFirst({
            where: { isActive: true },
            include: { levels: true },
        });
        if (!dbConfig) {
            throw new error_1.HttpError(500, 'Refinement system unavailable (No config)');
        }
        const targetItem = await tx.userItem.findFirst({
            where: { id: payload.userItemId, userId },
            include: { item: true },
        });
        if (!targetItem)
            throw new error_1.HttpError(404, 'Item not found');
        if (!item_blueprint_1.ITEM_BLUEPRINTS[targetItem.item.itemCode]) {
            throw new error_1.HttpError(400, `This item (${targetItem.item.itemCode}) is not refineable (No blueprint found)`, undefined, 'VALIDATION_ERROR');
        }
        const currentLevel = targetItem.level;
        const nextLevel = currentLevel + 1;
        const isParagon = currentLevel >= dbConfig.maxStandardLevel;
        // 1. Determine Costs & Base Chance
        let usdCost;
        let goldCost;
        let baseChance;
        if (isParagon) {
            usdCost = dbConfig.paragonUsdAmount;
            goldCost = dbConfig.paragonGoldAmount;
            baseChance = dbConfig.paragonBaseChance;
        }
        else {
            const levelConfig = dbConfig.levels.find(l => l.targetLevel === nextLevel);
            if (!levelConfig)
                throw new error_1.HttpError(400, 'Max level reached');
            usdCost = levelConfig.usdAmount;
            goldCost = levelConfig.goldAmount;
            baseChance = levelConfig.chance;
        }
        // 2. Consume Boost Scrolls
        const boostCount = payload.boostItemCount ?? 0;
        let boostItemsUsed = 0;
        let totalBoostChance = 0;
        if (boostCount > 0) {
            if (boostCount > dbConfig.boostMaxPerAttempt) {
                throw new error_1.HttpError(400, `Max ${dbConfig.boostMaxPerAttempt} boost scrolls allowed`);
            }
            const boostItemDef = await tx.item.findUnique({
                where: { itemCode: dbConfig.boostItemCode },
            });
            if (!boostItemDef)
                throw new error_1.HttpError(500, 'Boost item not found');
            const userBoost = await tx.userItem.findUnique({
                where: { user_item_unique_user_item: { userId, itemId: boostItemDef.id, level: 0 } },
            });
            if (!userBoost || userBoost.quantity < boostCount)
                throw new error_1.HttpError(400, 'Insufficient Boost Scrolls');
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const boostChancePerItem = boostItemDef.metadata?.boostChance || 0;
            totalBoostChance = boostCount * boostChancePerItem;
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
        const effectiveChance = baseChance + totalBoostChance;
        // 3. Dual Currency Deduction (USD via Wallet, GOLD via UserItem)
        // GOLD Check
        const goldItemDef = await tx.item.findUnique({ where: { itemCode: 'GOLD' } });
        if (!goldItemDef)
            throw new error_1.HttpError(500, 'System Error: Gold definition missing');
        const userGold = await tx.userItem.findUnique({
            where: { user_item_unique_user_item: { userId, itemId: goldItemDef.id, level: 0 } },
        });
        if (!userGold || userGold.quantity < goldCost) {
            throw new error_1.HttpError(400, 'Insufficient Gold');
        }
        // Deduct USD (Trust wallet service for balance check and transaction logging)
        await (0, wallet_service_1.withDrawFunds)(tx, {
            userId,
            amount: usdCost,
            source: 'BALANCE',
            pool: 'ACTIVITY',
        }, {
            type: 'REFINEMENT_COST',
            description: `Item Refinement (+${currentLevel} -> +${nextLevel}): ${targetItem.item.name}`,
            referenceId: targetItem.id,
            referenceType: 'REFINEMENT',
            meta: { itemCode: targetItem.item.itemCode, level: currentLevel },
        });
        // Deduct GOLD
        if (userGold.quantity > goldCost) {
            await tx.userItem.update({
                where: { id: userGold.id },
                data: { quantity: { decrement: goldCost } },
            });
        }
        else {
            await tx.userItem.delete({ where: { id: userGold.id } });
        }
        // 4. Material Logic (Paragon ONLY)
        let materialBurnedId = null;
        if (isParagon) {
            if (payload.useCopyItem && payload.copyItemUserItemId) {
                const copyItem = await tx.userItem.findFirst({
                    where: { id: payload.copyItemUserItemId, userId },
                    include: { item: true },
                });
                if (!copyItem || copyItem.item.itemCode !== dbConfig.copyScrollItemCode) {
                    throw new error_1.HttpError(400, 'Invalid Copy Scroll');
                }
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
                const materialStack = await tx.userItem.findFirst({
                    where: { userId, itemId: targetItem.itemId, id: { not: targetItem.id } },
                });
                if (!materialStack && targetItem.quantity < 2) {
                    throw new error_1.HttpError(400, 'Paragon requires a Copy Scroll or Duplicate');
                }
                const stackToBurn = materialStack || targetItem;
                if (stackToBurn.quantity > 1) {
                    await tx.userItem.update({
                        where: { id: stackToBurn.id },
                        data: { quantity: { decrement: 1 } },
                    });
                }
                else {
                    await tx.userItem.delete({ where: { id: stackToBurn.id } });
                }
                materialBurnedId = stackToBurn.id;
            }
        }
        // 5. Roll RNG
        const success = Math.random() * 100 <= effectiveChance;
        if (success) {
            const freshTarget = await tx.userItem.findUnique({ where: { id: targetItem.id } });
            if (!freshTarget || freshTarget.quantity < 1)
                throw new error_1.HttpError(500, 'Item vanished');
            if (freshTarget.quantity > 1) {
                await tx.userItem.update({
                    where: { id: targetItem.id },
                    data: { quantity: { decrement: 1 } },
                });
            }
            else {
                await tx.userItem.delete({ where: { id: targetItem.id } });
            }
            const destStack = await tx.userItem.findUnique({
                where: {
                    user_item_unique_user_item: { userId, itemId: targetItem.itemId, level: nextLevel },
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
                    data: { userId, itemId: targetItem.itemId, level: nextLevel, quantity: 1 },
                });
            }
            return {
                success: true,
                newLevel: nextLevel,
                consumedMaterials: materialBurnedId ? [materialBurnedId] : [],
                costPaid: { usdAmount: usdCost, goldAmount: goldCost },
                message: 'Refinement Successful',
                isParagon,
                boostItemsUsed,
                effectiveChance,
            };
        }
        else {
            let finalLevel = currentLevel;
            if (isParagon && dbConfig.paragonCanDrop && currentLevel > dbConfig.paragonMinLevel) {
                finalLevel = currentLevel - 1;
                if (targetItem.quantity > 1) {
                    await tx.userItem.update({
                        where: { id: targetItem.id },
                        data: { quantity: { decrement: 1 } },
                    });
                }
                else {
                    await tx.userItem.delete({ where: { id: targetItem.id } });
                }
                const prevStack = await tx.userItem.findUnique({
                    where: {
                        user_item_unique_user_item: { userId, itemId: targetItem.itemId, level: finalLevel },
                    },
                });
                if (prevStack) {
                    await tx.userItem.update({
                        where: { id: prevStack.id },
                        data: { quantity: { increment: 1 } },
                    });
                }
                else {
                    await tx.userItem.create({
                        data: { userId, itemId: targetItem.itemId, level: finalLevel, quantity: 1 },
                    });
                }
            }
            return {
                success: false,
                newLevel: finalLevel,
                consumedMaterials: materialBurnedId ? [materialBurnedId] : [],
                costPaid: { usdAmount: usdCost, goldAmount: goldCost },
                message: finalLevel < currentLevel ? 'Refinement Failed: Level Dropped!' : 'Refinement Failed',
                isParagon,
                boostItemsUsed,
                effectiveChance,
            };
        }
    });
};
exports.refineItem = refineItem;
/** Get preview of refinement costs and chance for an item */
const getRefinementPreview = async (userId, userItemId) => {
    const dbConfig = await db_1.default.refinementConfig.findFirst({
        where: { isActive: true },
        include: { levels: true },
    });
    if (!dbConfig)
        throw new error_1.HttpError(500, 'Refinement system unavailable');
    const userItem = await db_1.default.userItem.findFirst({
        where: { id: userItemId, userId },
        include: { item: true },
    });
    if (!userItem)
        throw new error_1.HttpError(404, 'User item not found');
    // Check if item is refineable (Has a blueprint)
    if (!item_blueprint_1.ITEM_BLUEPRINTS[userItem.item.itemCode]) {
        throw new error_1.HttpError(400, `This item (${userItem.item.itemCode}) is not refineable (No blueprint found)`, undefined, 'VALIDATION_ERROR');
    }
    const currentLevel = userItem.level;
    const nextLevel = currentLevel + 1;
    const isParagon = currentLevel >= dbConfig.maxStandardLevel;
    let usdCost;
    let goldCost;
    let baseChance;
    if (isParagon) {
        usdCost = dbConfig.paragonUsdAmount;
        goldCost = dbConfig.paragonGoldAmount;
        baseChance = dbConfig.paragonBaseChance;
    }
    else {
        const levelConfig = dbConfig.levels.find(l => l.targetLevel === nextLevel);
        if (!levelConfig)
            throw new error_1.HttpError(400, 'Max level reached');
        usdCost = levelConfig.usdAmount;
        goldCost = levelConfig.goldAmount;
        baseChance = levelConfig.chance;
    }
    return {
        currentLevel,
        nextLevel,
        baseChance,
        usdCost,
        goldCost,
        requiresMaterial: isParagon,
        isParagon,
    };
};
exports.getRefinementPreview = getRefinementPreview;
/** Get all item blueprints (stats scaling) */
const getRefinementBlueprints = () => {
    return item_blueprint_1.ITEM_BLUEPRINTS;
};
exports.getRefinementBlueprints = getRefinementBlueprints;
//# sourceMappingURL=refinement.service.js.map