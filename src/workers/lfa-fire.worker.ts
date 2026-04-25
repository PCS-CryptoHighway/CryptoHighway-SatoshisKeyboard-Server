import redisClient from "../core/config/redis";
import { formatHugeNumber } from "../features/lfa/lfa.service";
import logger from "../core/config/logger";

const FIRE_TICK_MS = 100; // 0.1 saniyede bir
const FIRE_EXPIRY_MS = 100_000; // 100s ömür
const FIRE_ACTIVE_SET = "lfa:fire_active_users";

/**
 * Fire Worker — Sadece aktif fire stack'i olan kullanıcıları tarar.
 * Her 100ms'de fire_stacks kadar combo ekler.
 * Sunucu yükü: sadece fire_stacks > 0 olan oyuncular işlenir.
 */
export const startLFAFireWorker = () => {
    logger.info("🔥 LFA Fire Worker Started (100ms, active-only)");

    setInterval(async () => {
        try {
            const activeUsers = await redisClient.sMembers(FIRE_ACTIVE_SET);
            if (!activeUsers || activeUsers.length === 0) return;

            const nowMs = Date.now();

            for (const userId of activeUsers) {
                await processFireTick(userId, nowMs);
            }
        } catch (err) {
            // Silent — worker crash etmemeli
        }
    }, FIRE_TICK_MS);
};

async function processFireTick(userId: string, nowMs: number) {
    const key = `lfa:state:${userId}`;

    try {
        const data = await redisClient.hmGet(key, [
            'fire_stacks', 'fire_last_stack_ts', 'combo', 'score', 'last_damage_ts'
        ]);

        const fireStacks = parseInt(data[0] ?? "0", 10);
        const fireLastTs = parseInt(data[1] ?? "0", 10);
        const combo = data[2] ?? "0";
        const score = data[3] ?? "0";

        // Stack yok veya süresi dolmuş → set'ten çıkar
        if (fireStacks <= 0 || (fireLastTs > 0 && (nowMs - fireLastTs) >= FIRE_EXPIRY_MS)) {
            await redisClient.hSet(key, { fire_stacks: "0", fire_aps_accumulator: "0" });
            await redisClient.sRem(FIRE_ACTIVE_SET, userId);

            // Sönme bilgisini client'a push et — stacks=0
            redisClient.publish('lfa:decay_update', JSON.stringify({
                userId, combo, score, fireStacks: 0,
            })).catch(() => {});
            return;
        }

        // Combo += fireStacks (otokombo)
        let comboBN = BigInt(combo);
        comboBN += BigInt(fireStacks);

        // Only update combo — do NOT touch last_damage_ts.
        // Only biological input should prevent decay; fire is passive auto-combo.
        await redisClient.hSet(key, {
            combo: comboBN.toString(),
        });

        // Client'a güncel combo + güncel fire stack sayısı push et.
        // Bu olmazsa wssOnline forwarder fireStacks=0 hardcoded gönderiyordu →
        // her 100ms'de iOS'taki fire stack rozeti 0'a düşüyordu (FireMaster "calismiyor" bug'ı).
        redisClient.publish('lfa:decay_update', JSON.stringify({
            userId,
            combo: comboBN.toString(),
            score,
            fireStacks,
        })).catch(() => {});

    } catch {
        // Silent
    }
}
