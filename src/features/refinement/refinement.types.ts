export type ItemTier = 'STANDARD' | 'PARAGON' | 'ANCIENT' | 'PRIMAL_ANCIENT';

export interface TierInfo {
  tier: ItemTier;
  displayLevel: number;
}

export interface RefinementResult {
  success: boolean;
  newLevel: number;
  tier: ItemTier;
  displayLevel: number;
  consumedMaterials: string[];
  costPaid: {
    p1xAmount: number;
    goldAmount: number;
  };
  message: string;
  boostItemsUsed: number;
  effectiveChance: number;
  equalLevelBonus: boolean;
}

export interface RefinementPreview {
  currentLevel: number;
  nextLevel: number;
  currentTier: ItemTier;
  nextTier: ItemTier;
  currentDisplayLevel: number;
  nextDisplayLevel: number;
  baseChance: number;
  p1xCost: number;
  goldCost: number;
  requiresSacrifice: boolean;
  copyScrollAllowed: boolean;
  refineFireRequired: number;
  minSacrificeLevel: number;
  minSacrificeTier: ItemTier;
  // Plan §35 — Apple gambling defense: deterministic-path preview.
  // Reflects the requested boostCount + equalSacrifice scenario so the
  // client can show the player the exact success rate BEFORE committing
  // resources. `isGuaranteed` becomes true when `effectiveChance >= 100`.
  equalBonus: number;       // 0 or EQUAL_LEVEL_BONUS (50)
  boostBonus: number;       // boostCount × 5 (capped at MAX_BOOST_SCROLLS × 5)
  effectiveChance: number;  // min(baseChance + equalBonus + boostBonus, 100)
  isGuaranteed: boolean;    // effectiveChance >= 100
}
