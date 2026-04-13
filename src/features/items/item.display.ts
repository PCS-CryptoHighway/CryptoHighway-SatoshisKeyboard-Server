import { ItemTier } from '../refinement/refinement.types';

// ─── Tier Boundaries (must match refinement.service.ts) ──────────────────────
const STANDARD_MAX = 10;
const PARAGON_MAX = 1010;
const ANCIENT_MAX = 11010;

// ─── Tier Colors ─────────────────────────────────────────────────────────────
/** Tier color hex codes for UI rendering */
export const TIER_COLORS: Record<ItemTier, string> = {
  STANDARD: '#FFFFFF',       // White
  PARAGON: '#3B82F6',        // Blue
  ANCIENT: '#F97316',        // Orange
  PRIMAL_ANCIENT: '#EF4444', // Orange-red
};

/**
 * Returns the tier for a given internal level.
 */
export function getTierFromLevel(level: number): ItemTier {
  if (level < STANDARD_MAX) return 'STANDARD';
  if (level < PARAGON_MAX) return 'PARAGON';
  if (level < ANCIENT_MAX) return 'ANCIENT';
  return 'PRIMAL_ANCIENT';
}

/**
 * Returns the tier color hex for a given internal level.
 *
 * @example
 * getTierColor(0)     → "#FFFFFF" (Standard)
 * getTierColor(10)    → "#3B82F6" (Paragon)
 * getTierColor(1010)  → "#F97316" (Ancient)
 * getTierColor(11010) → "#EF4444" (Primal Ancient)
 */
export function getTierColor(level: number): string {
  return TIER_COLORS[getTierFromLevel(level)];
}

/**
 * Returns the display name for an item at a given internal level.
 *
 * Display rules:
 *  - +0 items do NOT show a "+" prefix (player infers it from absence)
 *  - Tier name is prepended for Paragon+
 *  - Primal Ancient has NO sub-levels (it's THE max)
 *
 * @example
 * getItemDisplayName("APSMaster", 0)     → "APSMaster"
 * getItemDisplayName("APSMaster", 3)     → "+3 APSMaster"
 * getItemDisplayName("APSMaster", 9)     → "+9 APSMaster"
 * getItemDisplayName("APSMaster", 10)    → "Paragon APSMaster"
 * getItemDisplayName("APSMaster", 15)    → "Paragon +5 APSMaster"
 * getItemDisplayName("APSMaster", 1010)  → "Ancient APSMaster"
 * getItemDisplayName("APSMaster", 1033)  → "Ancient +23 APSMaster"
 * getItemDisplayName("APSMaster", 11010) → "Primal Ancient APSMaster"
 */
export function getItemDisplayName(itemName: string, level: number): string {
  if (level < STANDARD_MAX) {
    // Standard: no tier prefix. Show "+N" only if N > 0
    return level === 0 ? itemName : `+${level} ${itemName}`;
  }

  if (level < PARAGON_MAX) {
    const displayLevel = level - STANDARD_MAX;
    return displayLevel === 0
      ? `Paragon ${itemName}`
      : `Paragon +${displayLevel} ${itemName}`;
  }

  if (level < ANCIENT_MAX) {
    const displayLevel = level - PARAGON_MAX;
    return displayLevel === 0
      ? `Ancient ${itemName}`
      : `Ancient +${displayLevel} ${itemName}`;
  }

  // Primal Ancient = MAX, no sub-levels
  return `Primal Ancient ${itemName}`;
}

/**
 * Returns the tier label for display messages.
 */
export function getTierLabel(level: number): string {
  const tier = getTierFromLevel(level);
  switch (tier) {
    case 'STANDARD':
      return 'Standard';
    case 'PARAGON':
      return 'Paragon';
    case 'ANCIENT':
      return 'Ancient';
    case 'PRIMAL_ANCIENT':
      return 'Primal Ancient';
  }
}
