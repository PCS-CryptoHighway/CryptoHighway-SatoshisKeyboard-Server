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
  // CPS_MASTER: Sliding window ile ölçülen combo hızını (CPC) cap'ler.
  // +0: max 5 CPC | +10: max 25 CPC | +11: 26 CPC ...
  CPS_MASTER: {
    itemCode: 'CPS_MASTER',
    baseStats: { cpsMaxLimit: 5 }, // Başlangıçta max CPC = 5
    standardScaling: 2.0, // +10'da limit 25 olur (5 + 10*2)
    paragonScaling: 1, // Paragon'da limit her level +1 artar
    translationKey: 'item_stats.cps_limit',
  },
  // ONEGETSU_MASTER: 3.7s içindeki tıklama çarpanı. (UI)
  // +0: 2x | +10: 10x | +11: 10.5x ...
  ONEGETSU_MASTER: {
    itemCode: 'ONEGETSU_MASTER',
    baseStats: { onegetsuMultiplier: 2.0 }, // Base 2x
    standardScaling: 0.8, // +10'da 10x olur (2 + 10*0.8)
    paragonScaling: 0.5, // Paragon'da her level +0.5x ekler
    translationKey: 'item_stats.onegetsu_multiplier',
  },
  // ITM_104 (Fire): Her N tıklamada CPS artışı sağlar. (Frontend trigger, session CPS)
  // +0: her 10 tap'te +1 CPS | +10: +6 CPS | +11: +6.2 CPS ...
  ITM_104: {
    itemCode: 'ITM_104',
    baseStats: {
      cpsPerTrigger: 1.0, // Her tetiklemede kazanılan CPS miktarı
      triggerEveryNClicks: 10, // Kaç tıklamada bir tetiklenir (sabit, scaling yok)
    },
    standardScaling: 0.5, // +10'da 6 CPS olur (1 + 10*0.5)
    paragonScaling: 0.2, // Paragon'da her level +0.2 CPS ekler
    translationKey: 'item_stats.fire_cps',
  },
};

/**
 * Bir eşyanın seviyesine göre güncel statlarını hesaplar.
 * Formül: Base + (StandardLevel * StandardScale) + (ParagonLevel * ParagonScale)
 * Not: triggerEveryNClicks sabit kalır, scaling uygulanmaz.
 */
export const calculateItemStats = (itemCode: string, level: number) => {
  const blueprint = ITEM_BLUEPRINTS[itemCode];
  if (!blueprint) return null;

  const standardLevels = Math.min(level, 10);
  const paragonLevels = Math.max(0, level - 10);

  const finalStats: Record<string, number> = {};

  for (const [stat, baseValue] of Object.entries(blueprint.baseStats)) {
    // triggerEveryNClicks sabit kalır, scaling uygulanmaz
    if (stat === 'triggerEveryNClicks') {
      finalStats[stat] = baseValue;
      continue;
    }
    const standardGain = standardLevels * blueprint.standardScaling;
    const paragonGain = paragonLevels * blueprint.paragonScaling;

    finalStats[stat] = Number((baseValue + standardGain + paragonGain).toFixed(4));
  }

  return finalStats;
};
