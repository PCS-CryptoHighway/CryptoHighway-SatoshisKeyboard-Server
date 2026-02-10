export interface RefinementResult {
  success: boolean;
  newLevel: number;
  consumedMaterials: string[]; // IDs of consumed items
  costPaid: {
    currency: string;
    amount: number;
  };
  message: string;
  isParagon: boolean;
  /** Number of boost scrolls consumed in this attempt */
  boostItemsUsed: number;
  /** The effective chance after boost was applied (%) */
  effectiveChance: number;
}
