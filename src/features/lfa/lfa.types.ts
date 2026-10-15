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
  timestamp: z.number().positive().transform(v => Math.floor(v)), // Millisecond timestamp — accept float, floor to int
  // signature field will be added later for anti-cheat verification
});

export type LFActionPayload = z.infer<typeof LFActionPayloadSchema>;

export interface LFARedisState {
  combo: string; // String to preserve BigNumber Arbitrary Precision
  score: string; // Only accumulates real APS during Omegatsu Phase
  last_damage_ts: string; // 1.9s decay reference
  omegatsu_end_ts: string; // "0" if inactive, else timestamp
  peak_aps: string; // Tracked from continuous background variance scanner
  peak_combo: string; // 20.46: koşu içi combo zirvesi (gözlem; mekaniğe girmez)
  dash_streak: string; // Tracks consecutive dashes for Passive
  aps_history: string; // Array of timestamps for variance
  consumed_combo: string; // Exact payload from Ultimate for Drop Math
  flatline_streak: string; // Anti-Cheat: Measures continuous identical APS values
  last_aps: string; // Anti-Cheat: The previous APS recorded
  fire_stacks: string; // Fire item: current active burn stacks
  fire_last_stack_ts: string; // Fire item: first stack of the current window (100s lifetime from it; reset to 0 on expiry/Ultimate — KARAR 108)
  fire_aps_accumulator: string; // Fire item: accumulated APS count toward next stack (10 APS = 1 stack)
  /// OmegatsuMaster pasifi gibi: streak günü = Omegatsu fazı combo çarpanı (max(1, streakDays)).
  /// Omegatsu trigger anında DB'den fetch edilip Redis'e cache'lenir. Phase boyunca per-tap okunur.
  omegatsu_streak_mul: string;
}
