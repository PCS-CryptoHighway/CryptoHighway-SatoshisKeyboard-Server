import { z } from "zod";

export const LFActionEnum = z.enum([
  "Normal",
  "Dash",
  "Onegetsu",
  "Ultimate",
  "Omegatsu",
  "Passive"
]);

export type LFAActionType = z.infer<typeof LFActionEnum>;

export const LFActionPayloadSchema = z.object({
  action: LFActionEnum,
  timestamp: z.number().int().positive(), // Millisecond timestamp of biological input
  // signature field will be added later for anti-cheat verification
});

export type LFActionPayload = z.infer<typeof LFActionPayloadSchema>;

export interface LFARedisState {
  combo: string; // String to preserve BigNumber Arbitrary Precision
  score: string; // Only accumulates real APS during Omegatsu Phase
  last_damage_ts: string; // 1.9s decay reference
  omegatsu_end_ts: string; // "0" if inactive, else timestamp
  peak_aps: string; // Tracked from continuous background variance scanner
  dash_streak: string; // Tracks consecutive dashes for Passive
  aps_history: string; // Array of timestamps for variance
  consumed_combo: string; // Exact payload from Ultimate for Drop Math
  flatline_streak: string; // Anti-Cheat: Measures continuous identical APS values
  last_aps: string; // Anti-Cheat: The previous APS recorded
}
