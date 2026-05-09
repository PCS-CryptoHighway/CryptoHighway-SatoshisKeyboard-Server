"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRefinementBlueprints = exports.checkRefineMaster = exports.getScrollInventory = exports.getSacrificeCandidates = exports.getRefinableInventory = exports.getRefinementPreview = exports.refineItem = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const error_1 = require("../../core/types/error");
const memoryCore_service_1 = require("../memoryCore/memoryCore.service");
const item_blueprint_1 = require("../items/item.blueprint");
// ─── Tier Boundaries ─────────────────────────────────────────────────────────
const STANDARD_MAX = 10; // 0-9 = Standard, 10 = Paragon +0
const PARAGON_MAX = 1010; // 10-1009 = Paragon, 1010 = Ancient +0
const ANCIENT_MAX = 11010; // 1010-11009 = Ancient, 11010 = Primal +0
// ─── Constants ───────────────────────────────────────────────────────────────
const REFINE_FIRE_ITEM_CODE = 'REFINE_MASTER';
const COPY_SCROLL_ITEM_CODE = 'REFINEMENT_COPY_SCROLL';
const BOOST_SCROLL_ITEM_CODE = 'REFINEMENT_BOOST_SCROLL';
const BOOST_CHANCE_PER_SCROLL = 5;
const MAX_BOOST_SCROLLS = 5;
const EQUAL_LEVEL_BONUS = 50;
// ─── Tier Helpers ────────────────────────────────────────────────────────────
function getTier(level) {
    if (level < STANDARD_MAX)
        return 'STANDARD';
    if (level < PARAGON_MAX)
        return 'PARAGON';
    if (level < ANCIENT_MAX)
        return 'ANCIENT';
    return 'PRIMAL_ANCIENT';
}
function getTierInfo(level) {
    if (level < STANDARD_MAX)
        return { tier: 'STANDARD', displayLevel: level };
    if (level < PARAGON_MAX)
        return { tier: 'PARAGON', displayLevel: level - STANDARD_MAX };
    if (level < ANCIENT_MAX)
        return { tier: 'ANCIENT', displayLevel: level - PARAGON_MAX };
    return { tier: 'PRIMAL_ANCIENT', displayLevel: 0 }; // Primal Ancient = MAX, no sub-levels
}
function getTierFloor(level) {
    const tier = getTier(level);
    if (tier === 'STANDARD')
        return 0;
    if (tier === 'PARAGON')
        return STANDARD_MAX;
    if (tier === 'ANCIENT')
        return PARAGON_MAX;
    return ANCIENT_MAX;
}
function getMinSacrificeLevel(level) {
    const tier = getTier(level);
    if (tier === 'STANDARD')
        return level; // same level
    if (tier === 'PARAGON')
        return STANDARD_MAX; // Paragon +0
    if (tier === 'ANCIENT')
        return PARAGON_MAX; // Ancient +0
    return ANCIENT_MAX; // Primal +0
}
// ─── Cost Formula (Linear: targetLevel × 1B $ + targetLevel GOLD) ────────────
/**
 * Cost = targetLevel × 1,000,000,000 $  +  targetLevel GOLD
 *
 * Examples:
 *   +1  → $1,000,000,000     + 1 GOLD
 *   +10 → $10,000,000,000    + 10 GOLD      (Paragon +0)
 *   +1010 → $1,010,000,000,000 + 1010 GOLD  (Ancient +0)
 *   +11010 → $11,010,000,000,000 + 11010 GOLD (Primal Ancient)
 */
const calcP1xCost = (targetLevel) => targetLevel * 1_000_000_000;
const calcGoldCost = (targetLevel) => targetLevel;
// ─── Chance Formula (tier-independent, continuous from level 10 onward) ──────
/**
 * Standard (0-9):     100% — always succeeds
 * Level 10+:          99% at level 10, decreasing by 0.0748% per level
 *                     Floors at 25% around level ~1000
 * Level 1000+:        Fixed 25% (including Primal Ancient at 11010)
 */
function calcBaseChance(level) {
    if (level < STANDARD_MAX)
        return 100;
    const distFromParagon = level - STANDARD_MAX; // 0 = first non-standard level
    if (distFromParagon <= 0)
        return 99;
    const chance = 99 - (distFromParagon - 1) * 0.0748;
    return Math.max(chance, 25);
}
// ─── Helper: consume item stack ─────────────────────────────────────────────
const burnItem = async (tx, itemId, qty = 1) => {
    const item = await tx.userItem.findUnique({ where: { id: itemId } });
    if (!item || item.quantity < qty) {
        throw new error_1.HttpError(400, 'Insufficient item quantity', undefined, 'INSUFFICIENT_ITEM');
    }
    if (item.quantity > qty) {
        await tx.userItem.update({ where: { id: itemId }, data: { quantity: { decrement: qty } } });
    }
    else {
        await tx.userItem.delete({ where: { id: itemId } });
    }
};
// Tier display name for messages
function tierLabel(tier) {
    if (tier === 'STANDARD')
        return 'Standard';
    if (tier === 'PARAGON')
        return 'Paragon';
    if (tier === 'ANCIENT')
        return 'Ancient';
    return 'Primal Ancient';
}
// ═════════════════════════════════════════════════════════════════════════════
// REFINE
// ═════════════════════════════════════════════════════════════════════════════
const refineItem = async (userId, payload) => {
    return await db_1.default.$transaction(async (tx) => {
        // 1. Load target
        const targetItem = await tx.userItem.findFirst({
            where: { id: payload.userItemId, userId },
            include: { item: true },
        });
        if (!targetItem) {
            throw new error_1.HttpError(404, 'Item not found', undefined, 'TARGET_ITEM_NOT_FOUND');
        }
        if (!item_blueprint_1.ITEM_BLUEPRINTS[targetItem.item.itemCode]) {
            throw new error_1.HttpError(400, `${targetItem.item.itemCode} is not refineable`, undefined, 'NOT_REFINEABLE');
        }
        const currentLevel = targetItem.level;
        // Primal Ancient (11010) = absolute MAX — cannot refine further
        if (currentLevel >= ANCIENT_MAX) {
            throw new error_1.HttpError(400, 'Item is already at maximum level (Primal Ancient).', undefined, 'ALREADY_MAX_LEVEL');
        }
        const nextLevel = currentLevel + 1;
        const currentTier = getTier(currentLevel);
        const nextTierInfo = getTierInfo(nextLevel);
        const isStandard = currentTier === 'STANDARD';
        const isTransitionToParagon = currentLevel === 9; // +9→+10
        // 2. REFINE_FIRE cap check
        const refineFireItem = await tx.userItem.findFirst({
            where: { userId, item: { itemCode: REFINE_FIRE_ITEM_CODE } },
            orderBy: { level: 'desc' },
        });
        // RefineMaster is exempt from its own gate check (can self-refine freely)
        if (targetItem.item.itemCode !== REFINE_FIRE_ITEM_CODE &&
            (!refineFireItem || refineFireItem.level < currentLevel)) {
            const rfInfo = getTierInfo(currentLevel);
            throw new error_1.HttpError(400, `Refine Fire must be ${tierLabel(rfInfo.tier)} +${rfInfo.displayLevel} or higher. ` +
                (refineFireItem
                    ? `Yours is ${tierLabel(getTierInfo(refineFireItem.level).tier)} +${getTierInfo(refineFireItem.level).displayLevel}`
                    : "You don't have one"), {
                requiredLevel: currentLevel,
                currentRefineMasterLevel: refineFireItem?.level ?? null,
                hasRefineMaster: refineFireItem !== null,
            }, 'REFINE_MASTER_INSUFFICIENT');
        }
        // 3. Sacrifice logic
        let sacrificeBurnId = null;
        let equalLevelBonus = false;
        if (payload.useCopyScroll) {
            // Copy Scroll: ONLY Standard +0→+8 (not +9→+10, not Paragon/Ancient/Primal)
            if (isTransitionToParagon || !isStandard) {
                throw new error_1.HttpError(400, 'Copy Scroll only works for Standard refinement (up to +9). Paragon transition requires a real sacrifice.', undefined, 'COPY_SCROLL_NOT_ALLOWED');
            }
            const scrollDef = await tx.item.findUnique({ where: { itemCode: COPY_SCROLL_ITEM_CODE } });
            if (!scrollDef) {
                throw new error_1.HttpError(500, 'Copy Scroll definition missing', undefined, 'COPY_SCROLL_DEF_MISSING');
            }
            const userScroll = await tx.userItem.findFirst({
                where: { userId, itemId: scrollDef.id, level: 0 },
            });
            if (!userScroll || userScroll.quantity < 1) {
                throw new error_1.HttpError(400, 'Insufficient Copy Scrolls', undefined, 'COPY_SCROLL_INSUFFICIENT');
            }
            await burnItem(tx, userScroll.id, 1);
            sacrificeBurnId = userScroll.id;
        }
        else {
            if (!payload.sacrificeUserItemId) {
                throw new error_1.HttpError(400, 'Sacrifice item required', undefined, 'SACRIFICE_REQUIRED');
            }
            const sacrificeItem = await tx.userItem.findFirst({
                where: { id: payload.sacrificeUserItemId, userId },
                include: { item: true },
            });
            if (!sacrificeItem) {
                throw new error_1.HttpError(404, 'Sacrifice item not found', undefined, 'SACRIFICE_NOT_FOUND');
            }
            if (sacrificeItem.itemId !== targetItem.itemId) {
                throw new error_1.HttpError(400, 'Sacrifice must be the same item type', undefined, 'SACRIFICE_TYPE_MISMATCH');
            }
            // Same-stack sacrifice is allowed ONLY when the stack has 2+ copies
            // (one to burn as material, one to keep as target). Single-copy
            // same-stack would burn the target itself before the forge roll.
            if (sacrificeItem.id === targetItem.id && targetItem.quantity < 2) {
                throw new error_1.HttpError(400, 'Cannot sacrifice the same single-copy item — need a second copy', { targetQuantity: targetItem.quantity }, 'SACRIFICE_SAME_STACK');
            }
            if (isStandard) {
                // Standard: exact same level
                if (sacrificeItem.level !== currentLevel) {
                    throw new error_1.HttpError(400, `Sacrifice must be +${currentLevel} (got +${sacrificeItem.level})`, { requiredLevel: currentLevel, providedLevel: sacrificeItem.level }, 'SACRIFICE_LEVEL_INVALID');
                }
            }
            else {
                // Paragon/Ancient/Primal: accept tier floor (+0) or same level
                const minLevel = getMinSacrificeLevel(currentLevel);
                if (sacrificeItem.level !== minLevel && sacrificeItem.level !== currentLevel) {
                    const minInfo = getTierInfo(minLevel);
                    const curInfo = getTierInfo(currentLevel);
                    throw new error_1.HttpError(400, `Requires ${tierLabel(minInfo.tier)} +${minInfo.displayLevel} or ` +
                        `${tierLabel(curInfo.tier)} +${curInfo.displayLevel} sacrifice`, {
                        minTier: minInfo.tier,
                        minDisplayLevel: minInfo.displayLevel,
                        currentTier: curInfo.tier,
                        currentDisplayLevel: curInfo.displayLevel,
                    }, 'SACRIFICE_LEVEL_INVALID');
                }
                if (sacrificeItem.level === currentLevel) {
                    equalLevelBonus = true;
                }
            }
            await burnItem(tx, sacrificeItem.id, 1);
            sacrificeBurnId = sacrificeItem.id;
        }
        // 4. Boost Scrolls
        const boostCount = Math.min(payload.boostItemCount ?? 0, MAX_BOOST_SCROLLS);
        let boostItemsUsed = 0;
        let totalBoostChance = 0;
        if (boostCount > 0) {
            const boostDef = await tx.item.findUnique({ where: { itemCode: BOOST_SCROLL_ITEM_CODE } });
            if (!boostDef) {
                throw new error_1.HttpError(500, 'Boost Scroll definition missing', undefined, 'BOOST_SCROLL_DEF_MISSING');
            }
            const userBoost = await tx.userItem.findFirst({
                where: { userId, itemId: boostDef.id, level: 0 },
            });
            if (!userBoost || userBoost.quantity < boostCount) {
                throw new error_1.HttpError(400, 'Insufficient Boost Scrolls', { requestedCount: boostCount, availableCount: userBoost?.quantity ?? 0 }, 'BOOST_SCROLL_INSUFFICIENT');
            }
            totalBoostChance = boostCount * BOOST_CHANCE_PER_SCROLL;
            await burnItem(tx, userBoost.id, boostCount);
            boostItemsUsed = boostCount;
        }
        // 5. Costs
        const p1xCost = calcP1xCost(nextLevel);
        const goldCost = calcGoldCost(nextLevel);
        // 6. Deduct P1X
        const curInfo = getTierInfo(currentLevel);
        await (0, memoryCore_service_1.withDrawFunds)(tx, { userId, amount: p1xCost, source: 'BALANCE', pool: 'ACTIVITY' }, {
            type: 'REFINEMENT_COST',
            description: `Quantum Forge (${tierLabel(curInfo.tier)} +${curInfo.displayLevel} → +${curInfo.displayLevel + 1}): ${targetItem.item.name}`,
            referenceId: targetItem.id,
            referenceType: 'REFINEMENT',
            meta: { itemCode: targetItem.item.itemCode, level: currentLevel },
        });
        // 7. Deduct GOLD
        const goldDef = await tx.item.findUnique({ where: { itemCode: 'GOLD' } });
        if (!goldDef) {
            throw new error_1.HttpError(500, 'Gold definition missing', undefined, 'GOLD_DEF_MISSING');
        }
        const userGold = await tx.userItem.findFirst({ where: { userId, itemId: goldDef.id, level: 0 } });
        if (!userGold || userGold.quantity < goldCost) {
            throw new error_1.HttpError(400, 'Insufficient Gold', { requiredAmount: goldCost, availableAmount: userGold?.quantity ?? 0 }, 'INSUFFICIENT_GOLD');
        }
        await burnItem(tx, userGold.id, goldCost);
        // 8. Chance
        const baseChance = calcBaseChance(currentLevel);
        const equalBonus = equalLevelBonus ? EQUAL_LEVEL_BONUS : 0;
        const effectiveChance = Math.min(baseChance + equalBonus + totalBoostChance, 100);
        // 9. Roll
        const success = Math.random() * 100 <= effectiveChance;
        if (success) {
            await burnItem(tx, targetItem.id, 1);
            const destStack = await tx.userItem.findUnique({
                where: { user_item_unique_user_item: { userId, itemId: targetItem.itemId, level: nextLevel } },
            });
            if (destStack) {
                await tx.userItem.update({ where: { id: destStack.id }, data: { quantity: { increment: 1 } } });
            }
            else {
                await tx.userItem.create({ data: { userId, itemId: targetItem.itemId, level: nextLevel, quantity: 1 } });
            }
            return {
                success: true,
                newLevel: nextLevel,
                tier: nextTierInfo.tier,
                displayLevel: nextTierInfo.displayLevel,
                consumedMaterials: sacrificeBurnId ? [sacrificeBurnId] : [],
                costPaid: { p1xAmount: p1xCost, goldAmount: goldCost },
                message: `Quantum Forge: ${tierLabel(nextTierInfo.tier)} +${nextTierInfo.displayLevel} achieved!`,
                boostItemsUsed,
                effectiveChance,
                equalLevelBonus,
            };
        }
        else {
            const failInfo = getTierInfo(currentLevel);
            return {
                success: false,
                newLevel: currentLevel,
                tier: failInfo.tier,
                displayLevel: failInfo.displayLevel,
                consumedMaterials: sacrificeBurnId ? [sacrificeBurnId] : [],
                costPaid: { p1xAmount: p1xCost, goldAmount: goldCost },
                message: 'Quantum Forge: Materials burned. Item preserved.',
                boostItemsUsed,
                effectiveChance,
                equalLevelBonus,
            };
        }
    });
};
exports.refineItem = refineItem;
// ═════════════════════════════════════════════════════════════════════════════
// PREVIEW
// ═════════════════════════════════════════════════════════════════════════════
const getRefinementPreview = async (userId, userItemId, scenario = {}) => {
    const userItem = await db_1.default.userItem.findFirst({
        where: { id: userItemId, userId },
        include: { item: true },
    });
    if (!userItem) {
        throw new error_1.HttpError(404, 'User item not found', undefined, 'TARGET_ITEM_NOT_FOUND');
    }
    if (!item_blueprint_1.ITEM_BLUEPRINTS[userItem.item.itemCode]) {
        throw new error_1.HttpError(400, `${userItem.item.itemCode} is not refineable`, undefined, 'NOT_REFINEABLE');
    }
    const currentLevel = userItem.level;
    const nextLevel = currentLevel + 1;
    const currentInfo = getTierInfo(currentLevel);
    const nextInfo = getTierInfo(nextLevel);
    const isStandard = currentInfo.tier === 'STANDARD';
    const isTransitionToParagon = currentLevel === 9;
    const minSacLevel = getMinSacrificeLevel(currentLevel);
    const minSacInfo = getTierInfo(minSacLevel);
    const baseChance = calcBaseChance(currentLevel);
    // Clamp scenario knobs to legal ranges so preview can't be coaxed into
    // showing >100 figures via crafted query params.
    const boostCount = Math.max(0, Math.min(scenario.boostCount ?? 0, MAX_BOOST_SCROLLS));
    const boostBonus = boostCount * BOOST_CHANCE_PER_SCROLL;
    const equalBonus = scenario.equalSacrifice ? EQUAL_LEVEL_BONUS : 0;
    const effectiveChance = Math.min(baseChance + equalBonus + boostBonus, 100);
    return {
        currentLevel,
        nextLevel,
        currentTier: currentInfo.tier,
        nextTier: nextInfo.tier,
        currentDisplayLevel: currentInfo.displayLevel,
        nextDisplayLevel: nextInfo.displayLevel,
        baseChance,
        p1xCost: calcP1xCost(nextLevel),
        goldCost: calcGoldCost(nextLevel),
        requiresSacrifice: true,
        copyScrollAllowed: isStandard && !isTransitionToParagon,
        refineFireRequired: currentLevel,
        minSacrificeLevel: minSacLevel,
        minSacrificeTier: minSacInfo.tier,
        equalBonus,
        boostBonus,
        effectiveChance,
        isGuaranteed: effectiveChance >= 100,
    };
};
exports.getRefinementPreview = getRefinementPreview;
// ═════════════════════════════════════════════════════════════════════════════
// REFINABLE INVENTORY (Plan §35 — iOS Reforge page used to fall back to
// "all user items" when this endpoint was missing; Forge then accepted
// non-refineable picks and rejected at submit. Backend is the source of
// truth for which itemCodes are refineable — ITEM_BLUEPRINTS keys.)
// ═════════════════════════════════════════════════════════════════════════════
const getRefinableInventory = async (userId) => {
    const refineableCodes = Object.keys(item_blueprint_1.ITEM_BLUEPRINTS);
    const items = await db_1.default.userItem.findMany({
        where: {
            userId,
            quantity: { gt: 0 },
            item: { itemCode: { in: refineableCodes } },
        },
        include: { item: true },
        orderBy: [{ level: 'desc' }, { itemId: 'asc' }],
    });
    return items;
};
exports.getRefinableInventory = getRefinableInventory;
// ═════════════════════════════════════════════════════════════════════════════
// SACRIFICE CANDIDATES — items eligible to burn for the given target.
//   Standard target: same itemId, EXACT same level.
//   Paragon/Ancient/Primal: same itemId, level == currentLevel (equal-bonus)
//                           OR level == tier-floor (minimum sacrifice).
//
// Same-stack rule (matches DECISION/ original behavior):
//   When the user owns 2+ copies of the SAME stack as the target (same
//   itemId AND same level), one of those copies can be burned as sacrifice
//   while the other remains the target being forged. Without this rule,
//   a player with `Ancient +0 Keyboard ×2` would see "No sacrifice
//   candidates" because the only matching stack IS the target — clearly
//   broken UX. Original game allowed `materialStack || targetItem` fallback.
// ═════════════════════════════════════════════════════════════════════════════
const getSacrificeCandidates = async (userId, targetUserItemId) => {
    const target = await db_1.default.userItem.findFirst({
        where: { id: targetUserItemId, userId },
        include: { item: true },
    });
    if (!target) {
        throw new error_1.HttpError(404, 'Target item not found', undefined, 'TARGET_ITEM_NOT_FOUND');
    }
    const currentLevel = target.level;
    const tier = getTier(currentLevel);
    const minSacLevel = getMinSacrificeLevel(currentLevel);
    const acceptableLevels = [currentLevel];
    if (tier !== 'STANDARD' && minSacLevel !== currentLevel) {
        acceptableLevels.push(minSacLevel);
    }
    const candidates = await db_1.default.userItem.findMany({
        where: {
            userId,
            itemId: target.itemId,
            quantity: { gt: 0 },
            level: { in: acceptableLevels },
        },
        include: { item: true },
        orderBy: { level: 'desc' },
    });
    // Same-stack only valid when quantity >= 2 (one to burn, one to forge).
    // Other stacks always valid.
    return candidates.filter(c => c.id !== targetUserItemId || c.quantity >= 2);
};
exports.getSacrificeCandidates = getSacrificeCandidates;
// ═════════════════════════════════════════════════════════════════════════════
// SCROLL INVENTORY — copy + boost scroll counts for the user. Used by the
// iOS Reforge page so the +/- boost stepper can be clamped to actual stock
// and the Copy Scroll toggle can show the remaining count.
// ═════════════════════════════════════════════════════════════════════════════
const getScrollInventory = async (userId) => {
    const copyDef = await db_1.default.item.findUnique({ where: { itemCode: COPY_SCROLL_ITEM_CODE } });
    const boostDef = await db_1.default.item.findUnique({ where: { itemCode: BOOST_SCROLL_ITEM_CODE } });
    const copyItem = copyDef
        ? await db_1.default.userItem.findFirst({ where: { userId, itemId: copyDef.id, level: 0 } })
        : null;
    const boostItem = boostDef
        ? await db_1.default.userItem.findFirst({ where: { userId, itemId: boostDef.id, level: 0 } })
        : null;
    return {
        copyScrolls: copyItem?.quantity ?? 0,
        boostScrolls: boostItem?.quantity ?? 0,
    };
};
exports.getScrollInventory = getScrollInventory;
// ═════════════════════════════════════════════════════════════════════════════
// REFINE MASTER CHECK — does the user have a RefineMaster at high enough
// level to refine the given target? Backend-side gate (§35 + refineItem
// step 2) is what actually enforces this; the endpoint exists so the iOS
// Forge button can disable + show "RefineMaster +N required" pre-submit.
// ═════════════════════════════════════════════════════════════════════════════
const checkRefineMaster = async (userId, targetUserItemId) => {
    const target = await db_1.default.userItem.findFirst({
        where: { id: targetUserItemId, userId },
        include: { item: true },
    });
    if (!target) {
        throw new error_1.HttpError(404, 'Target item not found', undefined, 'TARGET_ITEM_NOT_FOUND');
    }
    // RefineMaster is exempt from its own gate (refineItem step 2).
    if (target.item.itemCode === REFINE_FIRE_ITEM_CODE) {
        return {
            hasRefineMaster: true,
            refineMasterLevel: target.level,
            requiredLevel: 0,
            sufficient: true,
        };
    }
    const requiredLevel = target.level;
    const refineMasterItem = await db_1.default.userItem.findFirst({
        where: { userId, item: { itemCode: REFINE_FIRE_ITEM_CODE } },
        orderBy: { level: 'desc' },
    });
    return {
        hasRefineMaster: refineMasterItem !== null,
        refineMasterLevel: refineMasterItem?.level ?? 0,
        requiredLevel,
        sufficient: refineMasterItem !== null && refineMasterItem.level >= requiredLevel,
    };
};
exports.checkRefineMaster = checkRefineMaster;
// ═════════════════════════════════════════════════════════════════════════════
// BLUEPRINTS
// ═════════════════════════════════════════════════════════════════════════════
const getRefinementBlueprints = () => item_blueprint_1.ITEM_BLUEPRINTS;
exports.getRefinementBlueprints = getRefinementBlueprints;
//# sourceMappingURL=refinement.service.js.map