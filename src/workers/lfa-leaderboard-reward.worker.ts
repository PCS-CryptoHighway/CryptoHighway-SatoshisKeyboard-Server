import redisClient from "../core/config/redis";
import prisma from "../core/config/db";
import logger from "../core/config/logger";
import cron from "node-cron";
import { withoutBots } from "../features/bots/bot.identity";
import { getExcludedRewardUserIds } from "../features/user/account-link.guard";

/**
 * LFA Leaderboard Reward Worker
 * 
 * Distributes item rewards based on leaderboard rankings, then resets the leaderboard.
 * Schedule:
 *   - Daily:   Every day at 00:00 UTC
 *   - Weekly:  Every Monday at 00:00 UTC
 *   - Monthly: 1st of each month at 00:00 UTC
 * 
 * Reward Table:
 *   1st:     1x Primal Item  (level: 11010)
 *   2-3:     1x Ancient Item (level: 1010)
 *   4-10:    1x Paragon Item (level: 10)
 *   11-25:   1x Normal Item  (level: 0)
 *   26-100:  1x Basic Item   (level: 0, consumable)
 */

const BASIC_CONSUMABLE_CODES = ['GOLD', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL'];

interface RewardTier {
    rankStart: number;
    rankEnd: number;
    tierName: string;
    level: number;
    consumableOnly: boolean;
}

const REWARD_TABLE: RewardTier[] = [
    { rankStart: 1,  rankEnd: 1,   tierName: "Primal",  level: 11010, consumableOnly: false },
    { rankStart: 2,  rankEnd: 3,   tierName: "Ancient",  level: 1010,  consumableOnly: false },
    { rankStart: 4,  rankEnd: 10,  tierName: "Paragon",  level: 10,    consumableOnly: false },
    { rankStart: 11, rankEnd: 25,  tierName: "Normal",   level: 0,     consumableOnly: false },
    { rankStart: 26, rankEnd: 100, tierName: "Basic",    level: 0,     consumableOnly: true },
];

/**
 * Resolves leaderboard entries to userId list (sorted by lexicographic rank descending).
 * The lex key format is: {padScore}:{padAps}:{invertedTs}:{userId}
 */
async function getLeaderboardRanking(leaderboardKey: string): Promise<string[]> {
    // ZREVRANGEBYLEX returns members in descending lexicographic order
    const members = await redisClient.zRangeByLex(leaderboardKey, '-', '+');
    // Reverse for descending (best first)
    const sorted = members.reverse();
    return sorted.map(m => {
        const parts = m.split(':');
        return parts[parts.length - 1]; // userId is always the last segment
    });
}

/**
 * Grants a random item to the user based on the reward tier.
 */
async function grantRewardItem(userId: string, tier: RewardTier): Promise<void> {
    try {
        let items;
        if (tier.consumableOnly) {
            // Basic: random consumable
            items = await prisma.item.findMany({
                where: { itemCode: { in: BASIC_CONSUMABLE_CODES }, status: 'ACTIVE' },
            });
        } else {
            // Tiered: random non-consumable from ALL items
            items = await prisma.item.findMany({
                where: { 
                    status: 'ACTIVE', 
                    consumable: false,
                    itemCode: { notIn: BASIC_CONSUMABLE_CODES },
                },
            });
        }

        if (items.length === 0) {
            logger.warn(`[LFA Reward] No items available for tier ${tier.tierName}`);
            return;
        }

        const chosen = items[Math.floor(Math.random() * items.length)];

        await prisma.userItem.upsert({
            where: { user_item_unique_user_item: { userId, itemId: chosen.id, level: tier.level } },
            update: { quantity: { increment: 1 } },
            create: { userId, itemId: chosen.id, level: tier.level, quantity: 1 },
        });

        logger.info(`🏆 [LFA Reward] ${tier.tierName} item "${chosen.name}" granted to ${userId} (level: ${tier.level})`);
    } catch (err) {
        logger.error(`[LFA Reward] Failed to grant ${tier.tierName} item to ${userId}`, err);
    }
}

/**
 * Processes a single leaderboard: distributes rewards and resets.
 */
async function processLeaderboardRewards(leaderboardKey: string, period: string): Promise<void> {
    try {
        logger.info(`[LFA Reward] Processing ${period} leaderboard rewards...`);
        
        const rawRankedUserIds = await getLeaderboardRanking(leaderboardKey);

        if (rawRankedUserIds.length === 0) {
            logger.info(`[LFA Reward] ${period} leaderboard is empty, skipping.`);
            return;
        }

        // BOT AYRIMI — botlar sıralamada GÖRÜNÜR ama ödül dağıtımında YOKTUR.
        // Düşürüp YENİDEN sıralıyoruz: bir bot 1. sıradaysa 2. sıradaki insan
        // 1. sıranın ödülünü alır. "Bot ödül almasın" yeterli değil; bot sıra
        // da işgal etmemeli — yoksa insandan gerçek değer çalınır. Buradaki
        // ödüller oyunun en pahalı nesneleri (rank 1 = Primal 11010).
        // MİSAFİR S2 — dışlama kümesi artık bot ∪ misafir (aynı null semantiği).
        const botIds = await getExcludedRewardUserIds();
        if (!botIds) {
            logger.warn('[LFA Reward] bot kimlikleri okunamadı — filtre uygulanmadan devam ediliyor', {
                period,
            });
        }
        const rankedUserIds = withoutBots(rawRankedUserIds, botIds, id => id);
        const skippedBots = rawRankedUserIds.length - rankedUserIds.length;
        if (skippedBots > 0) {
            logger.info('[LFA Reward] bot elendi, sıralar kaydırıldı', { period, skippedBots });
        }

        let rewarded = 0;
        for (let i = 0; i < Math.min(rankedUserIds.length, 100); i++) {
            const rank = i + 1;
            const userId = rankedUserIds[i];

            const tier = REWARD_TABLE.find(t => rank >= t.rankStart && rank <= t.rankEnd);
            if (!tier) continue;

            await grantRewardItem(userId, tier);
            rewarded++;
        }

        // Reset the leaderboard
        await redisClient.del(leaderboardKey);

        logger.info(`[LFA Reward] ${period} rewards distributed to ${rewarded} players. Leaderboard reset.`);
    } catch (err) {
        logger.error(`[LFA Reward] Critical error processing ${period} leaderboard`, err);
    }
}

/**
 * Starts the LFA Leaderboard Reward cron jobs.
 * Must be called from run-worker.ts during bootstrap.
 */
export const startLFALeaderboardRewardWorker = () => {
    logger.info("⚡ LFA Leaderboard Reward Worker Started");

    // Daily: Every day at 00:00 UTC
    cron.schedule('0 0 * * *', async () => {
        logger.info('[LFA Reward] Daily reset triggered');
        await processLeaderboardRewards('lfa:leaderboard:daily', 'Daily');
    }, { timezone: 'UTC' });

    // Weekly: Every Monday at 00:00 UTC
    cron.schedule('0 0 * * 1', async () => {
        logger.info('[LFA Reward] Weekly reset triggered');
        await processLeaderboardRewards('lfa:leaderboard:weekly', 'Weekly');
    }, { timezone: 'UTC' });

    // Monthly: 1st of each month at 00:00 UTC
    cron.schedule('0 0 1 * *', async () => {
        logger.info('[LFA Reward] Monthly reset triggered');
        await processLeaderboardRewards('lfa:leaderboard:monthly', 'Monthly');
    }, { timezone: 'UTC' });
};
