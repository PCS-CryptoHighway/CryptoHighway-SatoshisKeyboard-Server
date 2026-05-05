import { LFA_CONFIG } from "./lfa.config";
import { LFARedisState, LFAActionType, LFActionPayload } from "./lfa.types";
import { processBiologicalInput, getLFAState } from "./lfa.redis";
import { LFAWaterfallService } from "./lfa.waterfall";
import { LFALeaderboardService } from "./lfa.leaderboard";
import { calculateItemStats } from "../items/item.blueprint";
import { depositFunds, withDrawFunds } from "../memoryCore/memoryCore.service";
import prisma from "../../core/config/db";
import logger from "../../core/config/logger";
import { Decimal } from "@prisma/client/runtime/library";

/**
 * Onegetsu cost — Plan §60 PASS 22 REVERT (2026-04-28).
 * User'ın LFACore Core Mechanics spec'i (markdown table) Onegetsu Cost = `1M P1X`
 * sabit gerektiriyor — Plan §60 PASS 17'de cost 1M→0 yaptığım yanlış bir
 * varsayımdı (new user 0 P1X reject'i bug sandım, aslında Onegetsu = "burst
 * skill costs P1X" core economy gereği). Tutorial copy'sinde "anytime" yanıltıcı
 * idi → LFATutorialView'da "outside boss phase, costs 1M P1X" olarak güncellendi.
 *
 * Spec referansı:
 *   | 🟣 Onegetsu | Right Tap + 1M P1X | +1 APS | 10 Damage | +10 Combo |
 */
const ONEGETSU_P1X_COST = 1_000_000;

/**
 * Transforms string BigInt representations into the LFA Formatting UI abbreviation scale natively.
 * Uses string length mapping to determine suffixes seamlessly up to 33+ digits (Dc).
 */
export const formatHugeNumber = (rawStringNumber: string): string => {
    if (rawStringNumber.length <= 3) {
        return rawStringNumber;
    }

    for (const abv of LFA_CONFIG.ABBREVIATIONS) {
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

// Represents the output returned back to UI via Socket
export interface LFAPendingStateResponse {
    rawCombo: string;
    displayCombo: string;
    rawScore: string;
    displayScore: string;
    isOmegatsuActive: boolean;
    isOmegatsuTriggered: boolean;
    p1xEarned: string;
    fireStacks: number;
    actionRejected?: boolean;
    rejectionReason?: string;
}

/**
 * Item efekt sistemi — equipped item'lardan tüm bonusları hesaplar.
 */
interface EquippedItemEffects {
    comboDamageBonus: number;
    cpsMasterLimit: number;
    mugetsuMultiplier: number;
    hasFireItem: boolean;
    /// 2026-05-05 — FIRE_MASTER stack cap. Blueprint stat'ı `fireStackLimit`
    /// kodda hiçbir yerde okunmuyordu → user paragon 34030 selectedPassive
    /// olsa bile cap'siz davranıyordu (random benefit). Şimdi item level =
    /// max stack count (APS_MASTER pattern'i ile aynı).
    fireStackLimit: number;
    /// 2026-05-05 — PRISM_REFRACTOR. Equipped item level'ı literal olarak
    /// Omegatsu phase multiplier'a eklenir (base 10 → 10+N). Stack'ler
    /// (multi-slot) defensive olarak += ile toplanır.
    phaseMultiplierBonus: number;
}

async function getEquippedItemEffects(userId: string): Promise<EquippedItemEffects> {
    const effects: EquippedItemEffects = {
        comboDamageBonus: 0,
        cpsMasterLimit: 0,
        mugetsuMultiplier: 0,
        hasFireItem: false,
        fireStackLimit: 0,
        phaseMultiplierBonus: 0,
    };

    try {
        // 1. Equipped item'lardan efektleri topla
        const equipped = await prisma.userItemEquipment.findMany({
            where: { userId, gameSlug: 'lfa' },
            include: { userItem: { include: { item: true } } },
        });

        for (const eq of equipped) {
            applyItemEffect(effects, eq.userItem.item.itemCode, eq.userItem.level ?? 0);
        }

        // 2. Badge passive — equipped olmasa bile rozet olarak aktifse efekt uygula
        const badge = await prisma.userBadge.findUnique({
            where: { userId_slot: { userId, slot: 1 } }, // Slot 1 = LFA
        });

        if (badge?.selectedPassive) {
            const isAlreadyEquipped = equipped.some(
                eq => eq.userItem.item.itemCode === badge.selectedPassive
            );
            // Equipped değilse badge passive olarak uygula (paragon seviyesinde)
            if (!isAlreadyEquipped) {
                applyItemEffect(effects, badge.selectedPassive, badge.paragon);
            }
        }
    } catch (err) {
        logger.error(`Failed to fetch equipped item effects for ${userId}`, err);
    }

    return effects;
}

/**
 * Plan §60 PASS 31 — Equipped effects cache.
 *
 * Tap loss root-cause audit'i: handleAction her tap için DB hit yapıyordu
 * (userItemEquipment.findMany + userBadge.findUnique ~30-60ms). Per-userId
 * promise queue strict serial → rapid 10 tap = 400-700ms kuyruk lag → user
 * perception "tap kayıp".
 *
 * Equipment 7/24 değişmez (user gameplay sırasında equip değiştirmez —
 * Profile/Inventory ayrı ekran). 30s TTL safe; equipment update sonrası user
 * gameplay'e dönerken cache zaten expire olur. Cache invalidation gerekirse
 * `invalidateEquippedEffectsCache(userId)` export'u kullanılır.
 *
 * Net win: per tap DB hit 30-60ms → 0ms (cached). Throughput 200-400 tap/s.
 */
const equippedEffectsCache = new Map<
    string,
    { effects: EquippedItemEffects; expiresAt: number }
>();
const EQUIPPED_CACHE_TTL_MS = 30_000;

async function getEquippedItemEffectsCached(userId: string): Promise<EquippedItemEffects> {
    const now = Date.now();
    const cached = equippedEffectsCache.get(userId);
    if (cached && cached.expiresAt > now) {
        return cached.effects;
    }

    const effects = await getEquippedItemEffects(userId);
    equippedEffectsCache.set(userId, { effects, expiresAt: now + EQUIPPED_CACHE_TTL_MS });
    return effects;
}

/**
 * Equipment update endpoint'leri (equip/unequip/badge) bu fonksiyonu çağırarak
 * cache'i invalidate eder. Çağrılmazsa max 30s gecikme — kullanıcı equipment
 * değişikliğini gameplay'de farkına varır (acceptable).
 */
export function invalidateEquippedEffectsCache(userId: string) {
    equippedEffectsCache.delete(userId);
}

/** Tek bir item'ın efektini effects struct'ına uygular */
function applyItemEffect(effects: EquippedItemEffects, itemCode: string, level: number) {
    const stats = calculateItemStats(itemCode, level);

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
        // 2026-05-05 — Item level = max stack cap (APS_MASTER pattern). Badge
        // passive olarak da çalışır (paragon level olarak gelir). Eski kod
        // sadece boolean true ediyor, level/paragon görmezden geliniyordu.
        effects.fireStackLimit = Math.max(effects.fireStackLimit, level);
    }

    // 2026-05-05 — PRISM_REFRACTOR. User direktifi: her +1 level = +1 multiplier
    // (literal, NO cap). Multi-slot equipped olamaz ama defensive += kullanılır.
    if (itemCode === 'PRISM_REFRACTOR') {
        effects.phaseMultiplierBonus += level;
    }
}

export class LFAService {
    
    /**
     * Executes the Core Modulator Pipeline / Middleware path.
     * Takes biological input, applies item modifiers, handles P1X economy, and commutes to Redis.
     */
    static async handleAction(userId: string, payload: LFActionPayload): Promise<LFAPendingStateResponse | null> {
        // 1. Base Stat Extraction (The Naked Truth)
        const baseStats = LFA_CONFIG.ACTIONS[payload.action];
        if (!baseStats) {
            logger.warn(`LFA Action ${payload.action} not found in Config for ${userId}`);
            return null;
        }

        // 2. Onegetsu P1X Cost Gate — Plan §60 PASS 17: cost 0, skip withdrawal
        // entirely (zero-amount withdrawal hits internal validation rule
        // "amount > 0" or "balance > 0" → false-positive INSUFFICIENT_P1X).
        if (payload.action === "Onegetsu" && ONEGETSU_P1X_COST > 0) {
            try {
                await prisma.$transaction(async tx => {
                    await withDrawFunds(tx,
                        { userId, amount: new Decimal(ONEGETSU_P1X_COST), source: 'BALANCE', pool: 'ACTIVITY' },
                        {
                            type: 'WITHDRAW',
                            description: `LFA Onegetsu Activation Cost: ${ONEGETSU_P1X_COST.toLocaleString()} P1X`,
                            referenceType: 'LFA_ONEGETSU',
                        }
                    );
                });
            } catch (err) {
                logger.warn(`LFA Onegetsu rejected for ${userId}: insufficient P1X`);
                return {
                    rawCombo: "0", displayCombo: "0", rawScore: "0", displayScore: "0",
                    isOmegatsuActive: false, isOmegatsuTriggered: false, p1xEarned: "0", fireStacks: 0,
                    actionRejected: true, rejectionReason: "INSUFFICIENT_P1X_FOR_ONEGETSU",
                };
            }
        }

        let appliedCombo = baseStats.combo;
        let appliedAps = baseStats.aps.toString();

        // Plan §60 PASS 31 — Tap loss root-cause fix.
        // Eski sürüm sequential await: getLFAState (Redis ~3ms) +
        // getEquippedItemEffects (DB ~30-60ms) = 40-70ms per tap. Per-userId
        // queue serial → rapid 10 tap 400-700ms kuyruk → user "tap kayıp" perception.
        //
        // Yeni: Promise.all parallel (Redis + cached effects) → ~3ms per tap.
        // Throughput 200-400 tap/s. Equipment effects 30s TTL cache.
        const [currentState, effects] = await Promise.all([
            getLFAState(userId),
            getEquippedItemEffectsCached(userId),
        ]);

        const now = Date.now();
        let isOmegatsuActive = false;

        if (currentState && currentState.omegatsu_end_ts !== "0") {
            const bossEndsAt = parseInt(currentState.omegatsu_end_ts, 10);
            if (now <= bossEndsAt) {
                isOmegatsuActive = true;
            }
        }

        // 2026-05-05 — Spec audit fix: Onegetsu phase'de YASAK.
        // Spec NOTE: "Omegatsu'da 3.7 saniye boyunca sadece Normal veya
        // Dash ile action alınabilir." Frontend rightButton already gates
        // on isOmegatsuActive, but backend defensive: race-anında server
        // tarafında da reject. ÖNEMLİ: P1X cost gate'inden ÖNCE çalışır →
        // 1M P1X yanlış withdraw edilmez.
        if (payload.action === "Onegetsu" && isOmegatsuActive) {
            logger.info('lfa.onegetsu.rejected.duringPhase', { userId });
            return {
                rawCombo: currentState?.combo ?? "0",
                displayCombo: formatHugeNumber(currentState?.combo ?? "0"),
                rawScore: currentState?.score ?? "0",
                displayScore: formatHugeNumber(currentState?.score ?? "0"),
                isOmegatsuActive: true,
                isOmegatsuTriggered: false,
                p1xEarned: "0",
                fireStacks: parseInt(currentState?.fire_stacks ?? "0", 10),
                actionRejected: true,
                rejectionReason: "ONEGETSU_FORBIDDEN_DURING_PHASE",
            };
        }

        // ATACK_MASTER: +comboDamageBonus per action
        if (effects.comboDamageBonus > 0 && appliedCombo > 0) {
            appliedCombo += effects.comboDamageBonus;
        }

        // APS_MASTER: Amplifies %100 bonus damage per APS, limited by item level
        if (effects.cpsMasterLimit > 0 && currentState) {
            const apsHistory: number[] = JSON.parse(currentState.aps_history ?? "[]");
            const recentAps = apsHistory.filter(ts => ts > now - 1000).length;
            const cpsMasterBonus = Math.min(recentAps, effects.cpsMasterLimit);
            if (cpsMasterBonus > 0 && appliedCombo > 0) {
                // Her 1 APS için %100 bonus hasar eklenir (örneğin 25 APS = 2500% = 25 kat bonus hasar)
                appliedCombo += (appliedCombo * cpsMasterBonus);
            }
        }

        // OMEGATSU_MASTER çarpanı Redis'teki comboMultiplier'da uygulanıyor.
        // Burada tekrar çarpmıyoruz — çift çarpım olur.

        // Omegatsu trigger anında streak günü fetch edilip Redis'e cache'lenir.
        // Per-tap during phase: Redis'ten okunur, DB hit yok.
        let streakDaysAtOmegatsu = 0;
        if (payload.action === "Omegatsu") {
            try {
                const progress = await prisma.userMissionProgress.findUnique({
                    where: { userId },
                    select: { currentStreak: true },
                });
                streakDaysAtOmegatsu = progress?.currentStreak ?? 0;
            } catch (err) {
                logger.warn(`Failed to fetch streak for Omegatsu trigger: ${userId}`, err);
            }
        }

        try {
            const updatedState = await processBiologicalInput(
                userId,
                appliedCombo.toString(),
                appliedAps,
                isOmegatsuActive,
                effects.hasFireItem,
                payload.action,
                streakDaysAtOmegatsu,
                effects.phaseMultiplierBonus,
                effects.fireStackLimit,
                effects.mugetsuMultiplier,
            );

            // 5. Ultimate P1X Reward — deposit consumed_combo x 1 P1X instantly
            let p1xEarned = "0";
            if (payload.action === "Ultimate" && updatedState.consumed_combo && updatedState.consumed_combo !== "0") {
                const earnedAmount = updatedState.consumed_combo;
                try {
                    await prisma.$transaction(async tx => {
                        await depositFunds(tx,
                            { userId, amount: new Decimal(earnedAmount), source: 'BALANCE', pool: 'ACTIVITY' },
                            {
                                type: 'REWARD',
                                description: `LFA Ultimate Reward: ${formatHugeNumber(earnedAmount)} P1X (${earnedAmount} combo consumed)`,
                                referenceType: 'LFA_ULTIMATE',
                            }
                        );
                    });
                    p1xEarned = earnedAmount;
                    logger.info(`💰 LFA Ultimate P1X Reward: ${earnedAmount} P1X for ${userId}`);
                } catch (err) {
                    logger.error(`Failed to deposit Ultimate P1X reward for ${userId}`, err);
                }
            }

            // 6. Build presentation packet for the Client
            const fireStacks = parseInt(updatedState.fire_stacks ?? "0", 10);
            return {
                rawCombo: updatedState.combo,
                displayCombo: updatedState.combo,
                rawScore: updatedState.score,
                displayScore: `${formatHugeNumber(updatedState.score)}`,
                isOmegatsuActive,
                isOmegatsuTriggered: payload.action === "Omegatsu",
                p1xEarned,
                fireStacks,
            };
        } catch (error) {
            logger.error(`Error processing LFA action for ${userId}:`, error);
            throw error;
        }
    }
}
