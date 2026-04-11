import redisClient from "../../core/config/redis";
import { LFARedisState } from "./lfa.types";
import logger from "../../core/config/logger";

const getKey = (userId: string) => `lfa:state:${userId}`;

export const getLFAState = async (userId: string): Promise<LFARedisState | null> => {
  const data = await redisClient.hGetAll(getKey(userId));
  if (!data || Object.keys(data).length === 0) return null;
  return data as unknown as LFARedisState;
};

// Initializes the user if not exists
export const initLFAState = async (userId: string): Promise<void> => {
    const key = getKey(userId);
    const exists = await redisClient.exists(key);
    if (!exists) {
        await redisClient.hSet(key, {
            combo: "0",
            score: "0",
            last_damage_ts: Date.now().toString(),
            omegatsu_end_ts: "0",
            peak_aps: "0",
            dash_streak: "0",
            aps_history: "[]",
            consumed_combo: "0",
            flatline_streak: "0",
            last_aps: "0"
        });
    }
}

/**
 * Atomically processes a biological input using bignumber.js for infinite scaling
 * Uses Redis WATCH to prevent race conditions during extreme (15+ APS) inputs.
 */
export const processBiologicalInput = async (
  userId: string,
  addedCombo: string,
  addedAps: string,
  isOmegatsuActive: boolean,
  actionType: string
): Promise<LFARedisState> => {
  const key = getKey(userId);
  const maxRetries = 20; 
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      await redisClient.executeIsolated(async (isolatedClient: any) => {
        await isolatedClient.watch(key);
        const data = await isolatedClient.hGetAll(key);
        
        if (!data || Object.keys(data).length === 0) {
            await isolatedClient.unwatch();
            await initLFAState(userId);
            throw new Error("RETRY"); 
        }

        let modifiedComboBN = BigInt(data.combo) + BigInt(addedCombo);
        let scoreBN = BigInt(data.score ?? "0");
        let consumedComboTracker = BigInt(data.consumed_combo ?? "0");
        let omegatsuEndTs = data.omegatsu_end_ts ?? "0";
        let newDashStreak = actionType === "Dash" ? parseInt(data.dash_streak ?? "0", 10) + 1 : 0;
        
        // 24/7 APS Tracking (Anti-Cheat & Peak APS)
        const nowMs = Date.now();
        let apsHistory: number[] = JSON.parse(data.aps_history ?? "[]");
        apsHistory = apsHistory.filter(ts => ts > nowMs - 1000); // Only keep last 1000ms
        apsHistory.push(nowMs);
        const currentAps = apsHistory.length;
        
        let peakAps = parseInt(data.peak_aps ?? "0", 10);
        if (isOmegatsuActive && currentAps > peakAps) {
            peakAps = currentAps;
        }

        // Anti-Cheat: Macro Variance & Biological Limit Evaluation
        let flatlineStreak = parseInt(data.flatline_streak ?? "0", 10);
        let lastAps = parseInt(data.last_aps ?? "0", 10);
        
        // If current input rate remains suspiciously constant across inputs (Makro Script)
        // Ignoring low natural inputs < 5
        if (currentAps > 5 && currentAps === lastAps) {
            flatlineStreak += 1;
        } else if (currentAps !== lastAps) {
            flatlineStreak = 0;
            lastAps = currentAps;
        }
        
        // Push blatant inhuman limits or constant bot cycles to the Flagged Tribunal
        if (currentAps > 35 || flatlineStreak > 200) {
            isolatedClient.sAdd("lfa:flagged_users", userId).catch(() => {});
        }

        // Mechanics Routing
        if (actionType === "Ultimate") {
            // Burn combo, turn into bonus
            consumedComboTracker = BigInt(data.combo);
            modifiedComboBN = 2n; // Leaves exactly 2 combo behind based on config
        } else if (actionType === "Omegatsu") {
            // Boss Spawned
            omegatsuEndTs = (nowMs + 3700).toString();
            scoreBN = 0n; // Reset score for the new phase
            peakAps = 0; // Reset peak APS for new trace
        } else if (actionType === "Passive" || newDashStreak === 3) {
            modifiedComboBN += 1n;
            addedAps = (BigInt(addedAps) + 1n).toString();
            newDashStreak = 0; 
        }

        if (modifiedComboBN < 0n) modifiedComboBN = 0n;

        if (isOmegatsuActive && actionType !== "Ultimate" && actionType !== "Omegatsu") {
            // Only add purely biological APS to the score
            scoreBN += BigInt(addedAps); 
        }
        
        const multi = isolatedClient.multi();
        multi.hSet(key, "combo", modifiedComboBN.toString());
        multi.hSet(key, "score", scoreBN.toString());
        multi.hSet(key, "last_damage_ts", nowMs.toString());
        multi.hSet(key, "dash_streak", newDashStreak.toString());
        multi.hSet(key, "aps_history", JSON.stringify(apsHistory));
        multi.hSet(key, "peak_aps", peakAps.toString());
        multi.hSet(key, "omegatsu_end_ts", omegatsuEndTs);
        multi.hSet(key, "consumed_combo", consumedComboTracker.toString());
        multi.hSet(key, "flatline_streak", flatlineStreak.toString());
        multi.hSet(key, "last_aps", lastAps.toString());
        
        // 4. Execute Transaction
        const results = await multi.exec();
        
        if (results === null) {
             // Transaction aborted due to concurrent biological click, retry the operation
             throw new Error("RETRY");
        }
      });

      // Fetch the correctly written state to return
      return await getLFAState(userId) as LFARedisState;
      
    } catch (e: any) {
      if (e.message === "RETRY") {
          continue; // network collision, retry immediately to prevent discarded inputs
      }
      logger.error(`LFA Race Condition Tx Error for ${userId}:`, e);
      throw e;
    }
  }
  
  throw new Error("LFA Input processing failed due to sustained biological concurrency. Dropped packet.");
};
