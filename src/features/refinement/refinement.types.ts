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
}
