"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.LFAService = exports.formatHugeNumber = void 0;
const lfa_config_1 = require("./lfa.config");
const lfa_redis_1 = require("./lfa.redis");
const item_blueprint_1 = require("../items/item.blueprint");
const memoryCore_service_1 = require("../memoryCore/memoryCore.service");
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const library_1 = require("@prisma/client/runtime/library");
/** Onegetsu costs 1,000,000 P1X per activation */
const ONEGETSU_P1X_COST = 1_000_000;
/**
 * Transforms string BigInt representations into the LFA Formatting UI abbreviation scale natively.
 * Uses string length mapping to determine suffixes seamlessly up to 33+ digits (Dc).
 */
const formatHugeNumber = (rawStringNumber) => {
    if (rawStringNumber.length <= 3) {
        return rawStringNumber;
    }
    for (const abv of lfa_config_1.LFA_CONFIG.ABBREVIATIONS) {
        const magnitude = parseInt(abv.value.split("e")[1], 10);
        if (rawStringNumber.length > magnitude) {
            const integerPartLength = rawStringNumber.length - magnitude;
            const integerPart = rawStringNumber.slice(0, integerPartLength);
            const decimalPart = rawStringNumber.slice(integerPartLength, integerPartLength + 1);
            let displayVal = integerPart;
            if (decimalPart !== "0") {
                displayVal += "." + decimalPart;
            }
            return `${displayVal}${abv.symbol}`;
        }
    }
    return rawStringNumber;
};
exports.formatHugeNumber = formatHugeNumber;
async function getEquippedItemEffects(userId) {
    const effects = {
        comboDamageBonus: 0,
        cpsMasterLimit: 0,
        mugetsuMultiplier: 0,
        hasFireItem: false,
    };
    try {
        // 1. Equipped item'lardan efektleri topla
        const equipped = await db_1.default.userItemEquipment.findMany({
            where: { userId, gameSlug: 'lfa' },
            include: { userItem: { include: { item: true } } },
        });
        for (const eq of equipped) {
            applyItemEffect(effects, eq.userItem.item.itemCode, eq.userItem.level ?? 0);
        }
        // 2. Badge passive — equipped olmasa bile rozet olarak aktifse efekt uygula
        const badge = await db_1.default.userBadge.findUnique({
            where: { userId_slot: { userId, slot: 1 } }, // Slot 1 = LFA
        });
        if (badge?.selectedPassive) {
            const isAlreadyEquipped = equipped.some(eq => eq.userItem.item.itemCode === badge.selectedPassive);
            // Equipped değilse badge passive olarak uygula (paragon seviyesinde)
            if (!isAlreadyEquipped) {
                applyItemEffect(effects, badge.selectedPassive, badge.paragon);
            }
        }
    }
    catch (err) {
        logger_1.default.error(`Failed to fetch equipped item effects for ${userId}`, err);
    }
    return effects;
}
/** Tek bir item'ın efektini effects struct'ına uygular */
function applyItemEffect(effects, itemCode, level) {
    const stats = (0, item_blueprint_1.calculateItemStats)(itemCode, level);
    if (itemCode === 'ATACK_MASTER' && stats?.comboDamageBonus) {
        effects.comboDamageBonus += stats.comboDamageBonus;
    }
    if (itemCode === 'APS_MASTER') {
        effects.cpsMasterLimit = Math.max(effects.cpsMasterLimit, level);
    }
    if (itemCode === 'OMEGATSU_MASTER') {
        effects.mugetsuMultiplier = Math.max(effects.mugetsuMultiplier, level);
    }
    if (itemCode === 'FIRE_MASTER') {
        effects.hasFireItem = true;
    }
}
class LFAService {
    /**
     * Executes the Core Modulator Pipeline / Middleware path.
     * Takes biological input, applies item modifiers, handles P1X economy, and commutes to Redis.
     */
    static async handleAction(userId, payload) {
        // 1. Base Stat Extraction (The Naked Truth)
        const baseStats = lfa_config_1.LFA_CONFIG.ACTIONS[payload.action];
        if (!baseStats) {
            logger_1.default.warn(`LFA Action ${payload.action} not found in Config for ${userId}`);
            return null;
        }
        // 2. Onegetsu P1X Cost Gate — must pay 1M P1X upfront
        if (payload.action === "Onegetsu") {
            try {
                await db_1.default.$transaction(async (tx) => {
                    await (0, memoryCore_service_1.withDrawFunds)(tx, { userId, amount: new library_1.Decimal(ONEGETSU_P1X_COST), source: 'BALANCE', pool: 'ACTIVITY' }, {
                        type: 'WITHDRAW',
                        description: `LFA Onegetsu Activation Cost: ${ONEGETSU_P1X_COST.toLocaleString()} P1X`,
                        referenceType: 'LFA_ONEGETSU',
                    });
                });
            }
            catch (err) {
                logger_1.default.warn(`LFA Onegetsu rejected for ${userId}: insufficient P1X`);
                return {
                    rawCombo: "0", displayCombo: "0", rawScore: "0", displayScore: "0",
                    isOmegatsuActive: false, isOmegatsuTriggered: false, p1xEarned: "0", fireStacks: 0,
                    actionRejected: true, rejectionReason: "INSUFFICIENT_P1X_FOR_ONEGETSU",
                };
            }
        }
        let appliedCombo = baseStats.combo;
        let appliedAps = baseStats.aps.toString();
        // 3. Fetch Active State to check Boss Window (Omegatsu)
        const currentState = await (0, lfa_redis_1.getLFAState)(userId);
        const now = Date.now();
        let isOmegatsuActive = false;
        if (currentState && currentState.omegatsu_end_ts !== "0") {
            const bossEndsAt = parseInt(currentState.omegatsu_end_ts, 10);
            if (now <= bossEndsAt) {
                isOmegatsuActive = true;
            }
        }
        // 4. Modifier Pipeline — All Item Equipped Effects
        const effects = await getEquippedItemEffects(userId);
        // ATACK_MASTER: +comboDamageBonus per action
        if (effects.comboDamageBonus > 0 && appliedCombo > 0) {
            appliedCombo += effects.comboDamageBonus;
        }
        // APS_MASTER: +min(currentAPS, itemLevel) bonus damage per action AND score during Omegatsu
        if (effects.cpsMasterLimit > 0 && currentState) {
            const apsHistory = JSON.parse(currentState.aps_history ?? "[]");
            const recentAps = apsHistory.filter(ts => ts > now - 1000).length;
            const cpsMasterBonus = Math.min(recentAps, effects.cpsMasterLimit);
            if (cpsMasterBonus > 0 && appliedCombo > 0) {
                appliedCombo += cpsMasterBonus;
            }
            // Include APS_MASTER bonus in appliedAps so it adds to score during Omegatsu
            if (cpsMasterBonus > 0) {
                appliedAps = (BigInt(appliedAps) + BigInt(cpsMasterBonus)).toString();
            }
        }
        // OMEGATSU_MASTER çarpanı Redis'teki comboMultiplier'da uygulanıyor.
        // Burada tekrar çarpmıyoruz — çift çarpım olur.
        try {
            const updatedState = await (0, lfa_redis_1.processBiologicalInput)(userId, appliedCombo.toString(), appliedAps, isOmegatsuActive, effects.hasFireItem, payload.action);
            // 5. Ultimate P1X Reward — deposit consumed_combo x 1 P1X instantly
            let p1xEarned = "0";
            if (payload.action === "Ultimate" && updatedState.consumed_combo && updatedState.consumed_combo !== "0") {
                const earnedAmount = updatedState.consumed_combo;
                try {
                    await db_1.default.$transaction(async (tx) => {
                        await (0, memoryCore_service_1.depositFunds)(tx, { userId, amount: new library_1.Decimal(earnedAmount), source: 'BALANCE', pool: 'ACTIVITY' }, {
                            type: 'REWARD',
                            description: `LFA Ultimate Reward: ${(0, exports.formatHugeNumber)(earnedAmount)} P1X (${earnedAmount} combo consumed)`,
                            referenceType: 'LFA_ULTIMATE',
                        });
                    });
                    p1xEarned = earnedAmount;
                    logger_1.default.info(`💰 LFA Ultimate P1X Reward: ${earnedAmount} P1X for ${userId}`);
                }
                catch (err) {
                    logger_1.default.error(`Failed to deposit Ultimate P1X reward for ${userId}`, err);
                }
            }
            // 6. Build presentation packet for the Client
            const fireStacks = parseInt(updatedState.fire_stacks ?? "0", 10);
            return {
                rawCombo: updatedState.combo,
                displayCombo: updatedState.combo,
                rawScore: updatedState.score,
                displayScore: `${(0, exports.formatHugeNumber)(updatedState.score)}`,
                isOmegatsuActive,
                isOmegatsuTriggered: payload.action === "Omegatsu",
                p1xEarned,
                fireStacks,
            };
        }
        catch (error) {
            logger_1.default.error(`Error processing LFA action for ${userId}:`, error);
            throw error;
        }
    }
}
exports.LFAService = LFAService;
//# sourceMappingURL=lfa.service.js.map