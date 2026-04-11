import redisClient from "../core/config/redis";
import logger from "../core/config/logger";

const DAILY_LEADERBOARD_KEY = "lfa:leaderboard:daily";

export const executeLeaderboardCycleReset = async () => {
    try {
        logger.info("🔄 Initiating LFA Leaderboard Cycle Reset & Drop Distribution...");
        
        // ZREVRANGEBYLEX brings the highest alphabetized string first.
        // Because we left-padded our strings (000050 > 000040), the highest score is at the top.
        // Because of the Inverted Timestamp (999..9 - currentMs), the EARLIER timestamps 
        // have numerically LARGER strings, pushing them above equal tying scores!
        const top100Raw = (await redisClient.zRevRangeByLex(DAILY_LEADERBOARD_KEY, '+', '-', {
            LIMIT: { offset: 0, count: 100 }
        })) as string[];
        
        if (!top100Raw || top100Raw.length === 0) {
            logger.info("LFA Daily Leaderboard was empty. No drops distributed.");
            return;
        }

        for (let i = 0; i < top100Raw.length; i++) {
            const row = top100Raw[i];
            // Format: {50_digits_Score}:{10_digits_PeakAPS}:{16_digits_InvertedTimestamp}:userId
            const parts = row.split(':');
            const userId = parts[parts.length - 1]; // user id is always the last portion
            
            const position = i + 1; // 1-indexed slot
            let rewardTier = "Basic";

            if (position === 1) rewardTier = "Primal";
            else if (position >= 2 && position <= 3) rewardTier = "Ancient";
            else if (position >= 4 && position <= 10) rewardTier = "Paragon";
            else if (position >= 11 && position <= 25) rewardTier = "Normal";

            // Push reward logic via the primary inventory / user system later.
            logger.info(`🏆 Cycle Reset Drop Awarded: Position #${position} -> ${userId} got a [${rewardTier}] Drop!`);
        }
        
        // Wipe the leaderboard for the new cycle
        await redisClient.del(DAILY_LEADERBOARD_KEY);
        logger.info("🧹 LFA Daily Cycle Reset complete. Podyum cleared for the new cycle.");
        
    } catch (err) {
        logger.error("Critical Failure during LFA Cycle Reset Distribution:", err);
    }
};
