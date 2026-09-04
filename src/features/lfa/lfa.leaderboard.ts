import redisClient from "../../core/config/redis";
import logger from "../../core/config/logger";
import { purgeLfaState } from "./lfa.redis";

const DAILY_LEADERBOARD_KEY = "lfa:leaderboard:daily";
const WEEKLY_LEADERBOARD_KEY = "lfa:leaderboard:weekly";
const MONTHLY_LEADERBOARD_KEY = "lfa:leaderboard:monthly";

/**
 * Üç dönemin (zset, hash) EŞLEŞMESİ — TEK KAYNAK.
 *
 * NEDEN BURADA: bu eşleşme `updateRank`ın gövdesinde yerel bir dizi olarak
 * duruyordu ve `guest-prune.service.ts` onu ELLE, ham dize literalleriyle
 * yeniden yazmıştı. İki kopya = iki gerçek: bir dönem eklendiğinde ya da bir
 * anahtar adı değiştiğinde YAZAN taraf güncellenir, SİLEN taraf sessizce eski
 * ada bakmaya devam ederdi — ve silme yolunun sessiz başarısızlığı, başarısıyla
 * aynı şekle sahiptir (hiçbir istisna fırlamaz, yalnız iz kalır).
 */
const LEADERBOARD_PERIODS = [
    { zset: DAILY_LEADERBOARD_KEY,   hash: "lfa:leaderboard_keys:daily" },
    { zset: WEEKLY_LEADERBOARD_KEY,  hash: "lfa:leaderboard_keys:weekly" },
    { zset: MONTHLY_LEADERBOARD_KEY, hash: "lfa:leaderboard_keys:monthly" },
] as const;

/**
 * BİR OYUNCUNUN SIRALAMA İZİNİ ÜÇ DÖNEMDEN DE DÜŞÜRÜR.
 *
 * ═══ NEDEN VAR (2026-08-22) ══════════════════════════════════════════════════
 * DB satırını silmek Redis'i TEMİZLEMEZ. `updateRank` zset üyesini
 * `{score}:{aps}:{ts}:{userId}` biçiminde yazar ve o üyenin anahtarını
 * `hash[userId]` altında saklar; yani silinmiş bir oyuncunun kimliği zset
 * üyesinin İÇİNDE, düz metin olarak yaşamaya devam eder ve sıralama uçları
 * onu okumaya devam eder. Hesap silme sözü ("kişisel verileriniz kalıcı olarak
 * silinir") tam burada karşılıksız kalıyordu.
 *
 * ⚠ NEDEN HER DÖNEM KENDİ `try`İNDE ve HATA YUTULUYOR: bu fonksiyon hesap
 * silmenin SONUNDA, DB transaction'ı BİTTİKTEN sonra çağrılır. Fırlatsaydı
 * gizlilik sözü Redis'in ayakta olmasına bağlanırdı: Redis bir saniye düşse
 * oyuncu "hesabım silinemedi" hatası alır, oysa verisi ZATEN silinmiştir.
 * Yutulan hata `logger.warn` ile GÖRÜNÜR kalır — sessiz değil, ölümcül değil.
 * Aynı gerekçe dönemler arasında da geçerlidir: günlük anahtar patlarsa
 * haftalık ve aylık yine de temizlenmelidir.
 */
export async function purgeLeaderboardTrace(userId: string): Promise<void> {
    for (const { zset, hash } of LEADERBOARD_PERIODS) {
        try {
            const lexKey = await redisClient.hGet(hash, userId);
            if (lexKey) {
                await redisClient.zRem(zset, lexKey);
                await redisClient.hDel(hash, userId);
            }
        } catch (error) {
            logger.warn('lfa.leaderboard.purge_failed', {
                userId,
                zset,
                error: String((error as Error)?.message ?? error),
            });
        }
    }
}

/**
 * HESAP SİLME — Redis'teki TÜM LFA izi, TEK ÇAĞRI (F18.2, 2026-09-04).
 * Sıralama izi (`purgeLeaderboardTrace`) + durum izi (`purgeLfaState`).
 * İki silme yolu (deleteUser · pruneGuestUser) YALNIZ bunu çağırır: iz türü
 * eklenince iki yol aynı anda değişir. Her parça kendi hatasını yutar.
 */
export async function purgeLfaTrace(userId: string): Promise<void> {
    await purgeLeaderboardTrace(userId);
    await purgeLfaState(userId);
}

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

            // O(1) update: lookup old key from a hash, ZREM it, ZADD new key, store new key in hash.
            const script = `
               local hashKey = KEYS[2]
               local oldKey = redis.call('HGET', hashKey, ARGV[1])
               if oldKey then
                   redis.call('ZREM', KEYS[1], oldKey)
               end
               redis.call('ZADD', KEYS[1], 0, ARGV[2])
               redis.call('HSET', hashKey, ARGV[1], ARGV[2])
            `;

            // Dönem listesi artık modül düzeyindeki TEK KAYNAKTAN okunur
            // (yukarı bakın): yazan ve silen aynı eşleşmeyi görmek zorunda.
            for (const { zset, hash } of LEADERBOARD_PERIODS) {
                await redisClient.eval(script, {
                    keys: [zset, hash],
                    arguments: [userId, lexicographicalKey]
                });
            }
            
            logger.debug(`Leaderboard ranks updated Lexicographically for ${userId}`);
        } catch (err) {
            logger.error(`Failed to lock Leaderboard Rank for ${userId}`, err);
        }
    }
}
