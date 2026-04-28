import redisClient from "../core/config/redis";
import logger from "../core/config/logger";

// A fast asynchronous Lua evaluation layer avoiding heavy WATCH loads
const CHECK_DECAY_LUA = `
    local data = redis.call('HMGET', KEYS[1], 'combo', 'last_damage_ts')
    if data[1] == false or data[1] == '0' then return 0 end
    if data[2] == false then return 0 end
    local diff = tonumber(ARGV[1]) - tonumber(data[2])
    if diff >= 1900 then return 1 end
    return 0
`;

export const startLFADecayWorker = () => {
    logger.info("⚡ LFA Decay Engine Started (1.9s ruthless cadence)");
    
    // Sweeper loops every 500ms to guarantee 1.9s sharp cuts
    setInterval(async () => {
        try {
            const onlineUsers = await redisClient.sMembers('ws:online_users');
            if (!onlineUsers || onlineUsers.length === 0) return;
            
            const nowMs = Date.now();
            
            for (const userId of onlineUsers) {
                const key = `lfa:state:${userId}`;

                // Combo decay check
                const needsDecay = await redisClient.eval(CHECK_DECAY_LUA, {
                   keys: [key],
                   arguments: [nowMs.toString()]
                });

                if (needsDecay === 1) {
                    await processDecayFallback(userId, nowMs);
                }

                // Fire stack expiry check — 100s geçtiyse stack'ler söner
                await checkFireExpiry(key, nowMs);
            }
        } catch (err) {
            logger.error(`LFA Decay Worker critical slip:`, err);
        }
    }, 500); 
};

/**
 * Processes combo decay using a duplicated Redis client for WATCH/MULTI isolation.
 * node-redis v5 createClient() does not support executeIsolated() —
 * we use duplicate() + manual connect/disconnect instead.
 *
 * Plan §60 PASS 19 — connection-scope düzeltmesi.
 * Eski sürüm her retry attempt'inde yeni TCP connection açıyordu (max 10×).
 * Concurrent online user decay'lerinde WATCH key invalidation race → silent
 * retry exhaustion → decay miss → combo "yapışık" kalma riski. Fix:
 * processBiologicalInput pattern'i ile connect-once-outside, retry içinde reuse.
 */
const processDecayFallback = async (userId: string, nowMs: number) => {
    const key = `lfa:state:${userId}`;
    const maxRetries = 10;

    const isolatedClient = redisClient.duplicate();
    try {
        await isolatedClient.connect();
    } catch (connErr) {
        logger.error(`LFA Decay isolated connect failed for ${userId}:`, connErr);
        return;
    }

    try {
        for (let i = 0; i < maxRetries; i++) {
            try {
                await isolatedClient.watch(key);
                const data = await isolatedClient.hGetAll(key);

                if (!data || data.combo === "0") {
                    await isolatedClient.unwatch();
                    return; // Safe bounds
                }

                const lastTs = parseInt(data.last_damage_ts ?? "0", 10);
                if (nowMs - lastTs < 1900) {
                    await isolatedClient.unwatch();
                    return; // Biological input saved them
                }

                // Arbitrary precision -1
                let combo = BigInt(data.combo);
                combo -= 1n;
                if (combo < 0n) combo = 0n;

                const multi = isolatedClient.multi();
                multi.hSet(key, "combo", combo.toString());

                // Advance tracker by exactly 1900ms to maintain ruthless unyielding physics cadence
                const newTs = lastTs + 1900;
                multi.hSet(key, "last_damage_ts", newTs.toString());

                const result = await multi.exec();
                if (!result) throw new Error("RETRY");

                // Publish decay event to WebSocket layer for real-time client push.
                // fireStacks paylaşılır — wssOnline forwarder hardcoded 0 yerine gerçek değeri gönderir.
                const score = data.score ?? "0";
                const fireStacks = parseInt(data.fire_stacks ?? "0", 10);
                redisClient.publish('lfa:decay_update', JSON.stringify({
                    userId,
                    combo: combo.toString(),
                    score,
                    fireStacks,
                })).catch(() => {});

                return; // Success
            } catch (e: any) {
                if (e.message !== "RETRY") {
                    logger.error(`LFA Decay tx error for ${userId}:`, e);
                    return;
                }
                // RETRY: continue inner loop, reuse same isolated connection
            }
        }
        logger.warn(`LFA Decay exhausted ${maxRetries} retries for ${userId}`);
    } finally {
        // Single disconnect after all retries succeed/exhaust (Plan §60 PASS 19).
        try { await isolatedClient.disconnect(); } catch {}
    }
}

/**
 * Fire stack expiry — 100s boyunca yeni stack eklenmezse tüm stack'ler söner.
 */
async function checkFireExpiry(key: string, nowMs: number) {
    try {
        const data = await redisClient.hmGet(key, ['fire_stacks', 'fire_last_stack_ts']);
        const stacks = parseInt(data[0] ?? "0", 10);
        const lastTs = parseInt(data[1] ?? "0", 10);

        if (stacks > 0 && lastTs > 0 && (nowMs - lastTs) >= 100_000) {
            await redisClient.hSet(key, {
                fire_stacks: "0",
                fire_aps_accumulator: "0",
            });
        }
    } catch {
        // Silent
    }
}
