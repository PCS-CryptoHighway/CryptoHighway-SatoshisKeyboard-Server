import { LFA_CONFIG } from "./lfa.config";
import { LFARedisState, LFAActionType, LFActionPayload } from "./lfa.types";
import { processBiologicalInput, getLFAState } from "./lfa.redis";
import { LFAWaterfallService } from "./lfa.waterfall";
import { LFALeaderboardService } from "./lfa.leaderboard";
import logger from "../../core/config/logger";

/**
 * Transforms string BigInt representations into the LFA Formatting UI abbreviation scale natively.
 * Uses string length mapping to determine suffixes seamlessly up to 33+ digits (Dc).
 */
export const formatHugeNumber = (rawStringNumber: string): string => {
    // Determine number of zeros associated with abbreviations in the config
    // "1e3" -> 3 zeros (K), "1e33" -> 33 zeros (Dc)
    if (rawStringNumber.length <= 3) {
        return rawStringNumber; // e.g. "999"
    }

    for (const abv of LFA_CONFIG.ABBREVIATIONS) {
        const magnitude = parseInt(abv.value.split("e")[1], 10);
        // Ex: 10^3 means string length of 4 (e.g. 1000)
        // If string length is strictly greater than magnitude, it fits.
        if (rawStringNumber.length > magnitude) {
            // "14500" (len 5). magnitude 3 (K).
            // Value is 14.5K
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
}

export class LFAService {
    
    /**
     * Executes the Core Modulator Pipeline / Middleware path.
     * Takes biological input, applies necessary naked adjustments, and commutes it securely to Redis.
     */
    static async handleAction(userId: string, payload: LFActionPayload): Promise<LFAPendingStateResponse | null> {
        // 1. Base Stat Extraction (The Naked Truth)
        const baseStats = LFA_CONFIG.ACTIONS[payload.action];
        if (!baseStats) {
            logger.warn(`LFA Action ${payload.action} not found in Config for ${userId}`);
            return null;
        }

        let appliedCombo = baseStats.combo.toString();
        let appliedAps = baseStats.aps.toString();

        // 2. Fetch Active State to check Boss Window (Omegatsu)
        const currentState = await getLFAState(userId);
        const now = Date.now();
        let isOmegatsuActive = false;

        if (currentState && currentState.omegatsu_end_ts !== "0") {
            const bossEndsAt = parseInt(currentState.omegatsu_end_ts, 10);
            if (now <= bossEndsAt) {
                isOmegatsuActive = true;
            }
        }

        // 3. Modifier Pipeline (Future Items Hook here, but for naked core we skip)
        // e.g., appliedCombo = itemModifiers.apply(userId, appliedCombo);

        try {
            const updatedState = await processBiologicalInput(
                userId,
                appliedCombo,
                appliedAps,
                isOmegatsuActive,
                payload.action
            );

            // 5. Build presentation packet for the Client
            // Omegatsu result delivery is handled by lfa.socket.ts (has access to sendToClient)
            return {
                rawCombo: updatedState.combo,
                displayCombo: `${formatHugeNumber(updatedState.combo)}`,
                rawScore: updatedState.score,
                displayScore: `${formatHugeNumber(updatedState.score)}`,
                isOmegatsuActive,
                isOmegatsuTriggered: payload.action === "Omegatsu"
            };
        } catch (error) {
            logger.error(`Error processing LFA action for ${userId}:`, error);
            throw error;
        }
    }
}

// ==========================================
// LEGACY STUBS FOR BACKWARD COMPATIBILITY
// ==========================================
export const claimLfa = async (command: any) => ({ error: "Deprecated in favor of WS LFA Core" });
export const startLfaOnegetsu = async (command: any) => ({ error: "Deprecated in favor of WS LFA Core" });
export const submitLfaScore = async (command: any) => ({ error: "Deprecated in favor of WS LFA Core" });
export const getUserLfaStats = async (userId: string, periodType: any) => ({ error: "Deprecated in favor of WS LFA Core" });
