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
                
                const needsDecay = await redisClient.eval(CHECK_DECAY_LUA, {
                   keys: [key],
                   arguments: [nowMs.toString()]
                });
                
                if (needsDecay === 1) {
                    await processDecayFallback(userId, nowMs);
                }
            }
        } catch (err) {
            logger.error(`LFA Decay Worker critical slip:`, err);
        }
    }, 500); 
};

const processDecayFallback = async (userId: string, nowMs: number) => {
    const key = `lfa:state:${userId}`;
    const maxRetries = 10;
    
    for (let i = 0; i < maxRetries; i++) {
        try {
            await redisClient.executeIsolated(async (isolatedClient: any) => {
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
               
               // Advance tracker by exactly 1900s to maintain ruthless unyielding physics cadence
               const newTs = lastTs + 1900;
               multi.hSet(key, "last_damage_ts", newTs.toString());
               
               const result = await multi.exec();
               if (!result) throw new Error("RETRY");
            });
            break; // Success
        } catch (e: any) {
            if (e.message !== "RETRY") throw e;
        }
    }
}
