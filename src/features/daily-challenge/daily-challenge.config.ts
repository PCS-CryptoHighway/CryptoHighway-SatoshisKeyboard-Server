/**
 * Daily LFA Challenge — Configuration
 *
 * Plan §16.3 — gated Signal tab transformation. Each day the system
 * picks one modifier from this rotation. Modifier deterministically
 * derived from UTC date so the same day → same challenge for everyone.
 *
 * LFA Mechanics LOCKED (memory feedback_lfa_locked.md): modifiers ONLY
 * tweak existing LFA parameters (cps cap, dash multiplier, fire stacks,
 * omegatsu duration). No new mechanic introduced.
 *
 * Each modifier carries:
 *   - id: stable identifier for analytics + iOS deep-link
 *   - title: short brand-style headline
 *   - description: one-line rule explanation
 *   - bonusMultiplier: drop bonus on completion (0.5 = +50%, 1.0 = +100%)
 *   - targetScore: minimum chain count to "complete" the challenge
 */

export type DailyChallengeModifier = {
  id: string;
  title: string;
  description: string;
  bonusMultiplier: number; // 0.5..2.0
  targetScore: number;     // chain count threshold
};

/**
 * 2026-05-05 — Daily MARKET position offer.
 *
 * User spec: "buradaki tus CryptoMarket te secili o gun admin panelinden
 * sunucudan gelen hazir girili market pozisyonu vericek tek coinden ama
 * oyuncu onu o an isterse attacktan reinforce a bile cevirebilir pozisyon
 * alacak."
 *
 * Admin panel (post-launch DB-driven) hazır olunca DB'den okunur. Şimdilik
 * `getMarketOfferForDate` deterministik default üretir — coin + side her gün
 * rotates. Modifier rotation'a ek olarak yan yana servis edilir; bağımsız.
 */
export type MarketOffer = {
  coin: 'BTC' | 'ETH' | 'SOL';
  side: 'ATTACK' | 'REINFORCE';
  sizeP1x: number;
  leverage: number;
  note?: string;
};

/**
 * Deterministic daily market offer. Coin BTC→ETH→SOL döner, side
 * ATTACK↔REINFORCE alternat, baseline 10 000 P1X 5×.
 */
export function getMarketOfferForDate(date: Date): MarketOffer {
  const dayKey = Math.floor(date.getTime() / (24 * 60 * 60 * 1000));
  const coins: MarketOffer['coin'][] = ['BTC', 'ETH', 'SOL'];
  const coin = coins[dayKey % coins.length] ?? 'BTC';
  const side: MarketOffer['side'] = (dayKey % 2 === 0) ? 'REINFORCE' : 'ATTACK';
  return {
    coin,
    side,
    sizeP1x: 10_000,
    leverage: 5,
    note: side === 'REINFORCE'
      ? `Daily brief: ${coin} momentum bias long.`
      : `Daily brief: ${coin} momentum bias short.`,
  };
}

export const DAILY_CHALLENGE_MODIFIERS: DailyChallengeModifier[] = [
  {
    id: 'FIRE_ONLY',
    title: 'Fire Only',
    description: 'Auto-fire combos count. Manual taps disabled in scoring.',
    bonusMultiplier: 0.5,
    targetScore: 50,
  },
  {
    id: 'NO_DASH',
    title: 'No Dash',
    description: 'Swipe inputs disabled. Pure tap discipline.',
    bonusMultiplier: 0.75,
    targetScore: 60,
  },
  {
    id: 'BOSS_RUSH',
    title: 'Boss Rush',
    description: 'Omegatsu phase amplified. Tap fast, drops drop hard.',
    bonusMultiplier: 1.0,
    targetScore: 80,
  },
  {
    id: 'DOUBLE_SPEED',
    title: 'Double Speed',
    description: 'Decay clock runs 2× faster. Discipline tested.',
    bonusMultiplier: 1.25,
    targetScore: 70,
  },
  {
    id: 'TIMED_FRENZY',
    title: 'Timed Frenzy',
    description: 'Combo decays 1.5× faster but drops 1.5× richer.',
    bonusMultiplier: 1.5,
    targetScore: 90,
  },
  {
    id: 'PRECISION',
    title: 'Precision',
    description: 'Higher chains = higher rewards. Aim for the top tier.',
    bonusMultiplier: 1.0,
    targetScore: 100,
  },
  {
    id: 'STREAK_DAY',
    title: 'Streak Day',
    description: 'Streak multiplier doubled — keep your daily fire alive.',
    bonusMultiplier: 0.75,
    targetScore: 50,
  },
];

/**
 * Daily seed → modifier index. Deterministic per UTC day.
 * Same day across users = same modifier; different days = rotate.
 */
export function getModifierForDate(date: Date): DailyChallengeModifier {
  // ISO date string → numeric hash → modulo modifier count.
  const dayKey = Math.floor(date.getTime() / (24 * 60 * 60 * 1000));
  const idx = dayKey % DAILY_CHALLENGE_MODIFIERS.length;
  // Defensive fallback (shouldn't happen with non-empty array).
  return DAILY_CHALLENGE_MODIFIERS[idx] ?? DAILY_CHALLENGE_MODIFIERS[0];
}
