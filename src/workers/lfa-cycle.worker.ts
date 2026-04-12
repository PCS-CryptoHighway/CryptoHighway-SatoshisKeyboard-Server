import redisClient from "../core/config/redis";
import { resolveDrop } from "../features/lfa/lfa.drop";
import logger from "../core/config/logger";

const DAILY_LEADERBOARD_KEY = "lfa:leaderboard:daily";
const WEEKLY_LEADERBOARD_KEY = "lfa:leaderboard:weekly";
const MONTHLY_LEADERBOARD_KEY = "lfa:leaderboard:monthly";

/**
 * Processes a single leaderboard cycle reset:
 * 1. Reads top 100 from the lexicographic sorted set
 * 2. Awards tier-based drops to each player via resolveDrop
 * 3. Wipes the leaderboard for the new cycle
 */
const processLeaderboardReset = async (leaderboardKey: string, periodLabel: string) => {
    try {
        logger.info(`🔄 LFA ${periodLabel} Cycle Reset starting...`);

        const top100Raw = (await redisClient.zRevRangeByLex(leaderboardKey, '+', '-', {
            LIMIT: { offset: 0, count: 100 }
        })) as string[];

        if (!top100Raw || top100Raw.length === 0) {
            logger.info(`LFA ${periodLabel} Leaderboard was empty. No drops distributed.`);
            return;
        }

        for (let i = 0; i < top100Raw.length; i++) {
            const row = top100Raw[i];
            // Format: {50_digits_Score}:{10_digits_PeakAPS}:{16_digits_InvertedTimestamp}:userId
            const parts = row.split(':');
            const userId = parts[parts.length - 1];

            const position = i + 1;
            let rewardTier = "Basic";

            if (position === 1) rewardTier = "Primal";
            else if (position >= 2 && position <= 3) rewardTier = "Ancient";
            else if (position >= 4 && position <= 10) rewardTier = "Paragon";
            else if (position >= 11 && position <= 25) rewardTier = "Normal";

            // Grant the actual drop to the player's inventory
            try {
                const dropResult = await resolveDrop(userId, rewardTier);
                logger.info(`🏆 ${periodLabel} #${position} -> ${userId}: [${rewardTier}] ${dropResult?.itemName ?? 'None'}`);
            } catch (err) {
                logger.error(`Failed to grant ${periodLabel} cycle drop to ${userId} (position #${position})`, err);
            }
        }

        // Wipe the leaderboard for the new cycle
        await redisClient.del(leaderboardKey);
        logger.info(`🧹 LFA ${periodLabel} Cycle Reset complete. Leaderboard cleared.`);

    } catch (err) {
        logger.error(`Critical Failure during LFA ${periodLabel} Cycle Reset:`, err);
    }
};

/** Daily cycle reset — call once per day */
export const executeDailyCycleReset = async () => {
    await processLeaderboardReset(DAILY_LEADERBOARD_KEY, "Daily");
};

/** Weekly cycle reset — call once per week */
export const executeWeeklyCycleReset = async () => {
    await processLeaderboardReset(WEEKLY_LEADERBOARD_KEY, "Weekly");
};

/** Monthly cycle reset — call once per month */
export const executeMonthlyCycleReset = async () => {
    await processLeaderboardReset(MONTHLY_LEADERBOARD_KEY, "Monthly");
};

/** Legacy export — backwards compat */
export const executeLeaderboardCycleReset = executeDailyCycleReset;
