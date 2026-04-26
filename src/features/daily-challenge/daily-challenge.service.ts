/**
 * Daily LFA Challenge — Service
 *
 * Plan §16.3 Daily LFA Challenge transformation.
 *
 * Phase 1 (this commit): READ-ONLY today's challenge endpoint.
 *   - getTodayChallenge() returns the deterministic modifier for UTC today
 *   - Date math UTC-aligned so all users worldwide see the same challenge
 *
 * Phase 2 (post-launch): completion tracking + rewards via Redis (no
 * schema migration). Phase 3: persistent leaderboard with Prisma model.
 *
 * Design constraint (memory feedback_lfa_locked.md):
 *   LFA core mechanics are LOCKED. This service ONLY ROTATES PARAMETERS
 *   already owned by LFAStore (cps cap, dash multiplier, fire stacks,
 *   omegatsu duration). Modifier is metadata; client interprets.
 */

import { getModifierForDate, DailyChallengeModifier } from './daily-challenge.config';
import logger from '../../core/config/logger';

export interface TodayChallengeResponse {
  date: string;             // ISO date YYYY-MM-DD (UTC midnight)
  modifier: DailyChallengeModifier;
  resetsAt: string;         // ISO datetime — when next challenge replaces this one
  serverTime: string;       // ISO datetime — current server clock for client drift sanity
}

/**
 * Returns today's challenge keyed on UTC date. Same response across all
 * users for the same UTC day.
 */
export const getTodayChallenge = (): TodayChallengeResponse => {
  const now = new Date();
  const utcMidnightToday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const utcMidnightTomorrow = new Date(utcMidnightToday.getTime() + 24 * 60 * 60 * 1000);

  const modifier = getModifierForDate(utcMidnightToday);

  logger.debug('dailyChallenge.today.served', {
    modifierId: modifier.id,
    date: utcMidnightToday.toISOString(),
  });

  return {
    date: utcMidnightToday.toISOString().slice(0, 10),
    modifier,
    resetsAt: utcMidnightTomorrow.toISOString(),
    serverTime: now.toISOString(),
  };
};
