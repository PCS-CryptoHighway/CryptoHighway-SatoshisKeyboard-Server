export interface RefinementResult {
  success: boolean;
  newLevel: number;
  consumedMaterials: string[];
  costPaid: {
    usdAmount: number;
    goldAmount: number;
  };
  message: string;
  isParagon: boolean;
  boostItemsUsed: number;
  effectiveChance: number;
}

export interface RefinementPreview {
  currentLevel: number;
  nextLevel: number;
  baseChance: number;
  usdCost: number;
  goldCost: number;
  requiresMaterial: boolean;
  isParagon: boolean;
}
