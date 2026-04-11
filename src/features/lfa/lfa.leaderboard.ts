import redisClient from "../../core/config/redis";
import logger from "../../core/config/logger";

const DAILY_LEADERBOARD_KEY = "lfa:leaderboard:daily";
const WEEKLY_LEADERBOARD_KEY = "lfa:leaderboard:weekly";
const MONTHLY_LEADERBOARD_KEY = "lfa:leaderboard:monthly";

export class LFALeaderboardService {
    
    /**
     * ZADD ile standart Float kullanılamadığı için Sonsuz Lexicografik (String) sıralama kullanılır.
     * Tie-Breaker Formatı: {50_digits_Score}:{10_digits_PeakAPS}:{16_digits_InvertedTimestamp}:userId
     */
    static async updateRank(userId: string, rawScore: string, rawPeakAps: string) {
        try {
            // 1. Total Score Puanı (50 haneye kadar sıfırla doldur: Lexicographical sorting kuralı)
            // Eğer score 33 haneleyse (Decillion), başa 17 tane "0" koyar ki alfabetik olarak şaşmasın.
            const padScore = rawScore.padStart(50, '0');
            
            // 2. Peak APS (10 Haneye kadar doldur, insan max 50 yapar ama nolur nolmaz)
            const padAps = rawPeakAps.padStart(10, '0');
            
            // 3. Time's Master (Chronological First). ZREVRANGEBYLEX büyük olanı üste çıkardığı için
            // Adamın attığı normal zamanı TERSİNE çevirmeliyiz (999... - şu an).
            // Erken atan = Zaman damgası küçük = Tersine çevrilince BÜYÜK SAYI = Zirve.
            const nowBn = BigInt(Date.now());
            // Safe inverse boundary for milliseconds to stay positive till the year 10,000+
            const invertedTs = (999999999999999n - nowBn).toString().padStart(16, '0');
            
            const lexicographicalKey = `${padScore}:${padAps}:${invertedTs}:${userId}`;
            
            // Lua atomik süzgeç: Lex score her zaman 0'dır, asıl yarış "Member" stringindedir.
            // Eski skorunu bulup siler, ardından yeni (belki daha güçlü olan) rekoru ZADD'e ekler.
            const script = `
               local existing = redis.call('ZRANGEBYLEX', KEYS[1], '-', '+')
               for _, match in ipairs(existing) do
                   if string.find(match, ':' .. ARGV[1] .. '$') then
                       redis.call('ZREM', KEYS[1], match)
                   end
               end
               redis.call('ZADD', KEYS[1], 0, ARGV[2])
            `;
            
            const keys = [DAILY_LEADERBOARD_KEY, WEEKLY_LEADERBOARD_KEY, MONTHLY_LEADERBOARD_KEY];
            for (const key of keys) {
                await redisClient.eval(script, {
                    keys: [key],
                    arguments: [userId, lexicographicalKey]
                });
            }
            
            logger.debug(`Leaderboard ranks updated Lexicographically for ${userId}`);
        } catch (err) {
            logger.error(`Failed to lock Leaderboard Rank for ${userId}`, err);
        }
    }
}
