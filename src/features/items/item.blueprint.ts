export interface ItemStatBlueprint {
  itemCode: string;
  baseStats: Record<string, number>;
  standardScaling: number; // +1 ile +10 arası artış katsayısı
  paragonScaling: number; // +10 sonrası artış katsayısı
  translationKey?: string; // Frontend localization key
}

export const ITEM_BLUEPRINTS: Record<string, ItemStatBlueprint> = {
  // ULTIMATE_MASTER: Claim edilen USD miktarını çarpar. (Backend-only)
  // +0: 20x | +10: 70x | +11: 71x ...
  ULTIMATE_MASTER: {
    itemCode: 'ULTIMATE_MASTER',
    baseStats: { usdMultiplier: 20.0 }, // Base 20x
    standardScaling: 5.0, // +10'da 70x olur (20 + 10*5)
    paragonScaling: 1.0, // Paragon'da her level +1x ekler
    translationKey: 'item_stats.usd_multiplier',
  },
  // CPS_MASTER: Tıklama başına kazanılan combonun üst limitini (CAP) belirler.
  // ClickValue = Previous_CPS (Max limit: cpsMaxLimit)
  CPS_MASTER: {
    itemCode: 'CPS_MASTER',
    baseStats: { cpsMaxLimit: 5 }, // Başlangıçta max 5x çarpan alabilir
    standardScaling: 2.0, // +10'da limit 25 olur (5 + 10*2)
    paragonScaling: 1, // Paragon'da limit her level +1 artar
    translationKey: 'item_stats.cps_limit',
  },
  // MUGETSU_MASTER: 3.7s içindeki tıklama çarpanı. (UI)
  // +0: 2x | +10: 10x | +11: 10.5x ...
  MUGETSU_MASTER: {
    itemCode: 'MUGETSU_MASTER',
    baseStats: { mugetsuMultiplier: 2.0 }, // Base 2x
    standardScaling: 0.8, // +10'da 10x olur (2 + 10*0.8)
    paragonScaling: 0.5, // Paragon'da her level +0.5x ekler
    translationKey: 'item_stats.mugetsu_multiplier',
  },
};

/**
 * Bir eşyanın seviyesine göre güncel statlarını hesaplar.
 * Formül: Base + (StandardLevel * StandardScale) + (ParagonLevel * ParagonScale)
 */
export const calculateItemStats = (itemCode: string, level: number) => {
  const blueprint = ITEM_BLUEPRINTS[itemCode];
  if (!blueprint) return null;

  const standardLevels = Math.min(level, 10);
  const paragonLevels = Math.max(0, level - 10);

  const finalStats: Record<string, number> = {};

  for (const [stat, baseValue] of Object.entries(blueprint.baseStats)) {
    const standardGain = standardLevels * blueprint.standardScaling;
    const paragonGain = paragonLevels * blueprint.paragonScaling;

    finalStats[stat] = Number((baseValue + standardGain + paragonGain).toFixed(4));
  }

  return finalStats;
};
