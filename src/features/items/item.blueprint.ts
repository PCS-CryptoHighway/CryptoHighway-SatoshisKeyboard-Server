export interface ItemStatBlueprint {
  itemCode: string;
  baseStats: Record<string, number>;
  standardScaling: number;
  paragonScaling: number;
  translationKey?: string;
}

export const ITEM_BLUEPRINTS: Record<string, ItemStatBlueprint> = {
  // UltimateMaster: P1X claim çarpanı (Badge passive olarak)
  ULTIMATE_MASTER: {
    itemCode: 'ULTIMATE_MASTER',
    baseStats: { usdMultiplier: 20.0 },
    standardScaling: 5.0,
    paragonScaling: 1.0,
    translationKey: 'item_stats.usd_multiplier',
  },
  // APSMaster: Mevcut APS kadar bonus hasar, limit = item level
  APS_MASTER: {
    itemCode: 'APS_MASTER',
    baseStats: { apsBonus: 0 },
    standardScaling: 1.0,
    paragonScaling: 1.0,
    translationKey: 'item_stats.aps_bonus',
  },
  // OmegatsuMaster: Omegatsu'da level kadar çarpan (10x Omega × level = toplam)
  OMEGATSU_MASTER: {
    itemCode: 'OMEGATSU_MASTER',
    baseStats: { omegatsuMultiplier: 1.0 },
    standardScaling: 1.0,
    paragonScaling: 1.0,
    translationKey: 'item_stats.omegatsu_multiplier',
  },
  // FireMaster: Alev yükü stack sistemi (10 APS = 1 stack, 0.1s'de 1 otokombo, 100s ömür)
  FIRE_MASTER: {
    itemCode: 'FIRE_MASTER',
    baseStats: { fireStackLimit: 0 },
    standardScaling: 1.0,
    paragonScaling: 1.0,
    translationKey: 'item_stats.fire_stacks',
  },
  // AttackMaster: Her tap'e +level kadar bonus combo ekler
  ATACK_MASTER: {
    itemCode: 'ATACK_MASTER',
    baseStats: { comboDamageBonus: 0 },
    standardScaling: 1.0,
    paragonScaling: 1.0,
    translationKey: 'item_stats.combo_damage',
  },
  // RefineMaster: Refinement level cap — bu item olmadan o seviyeye basılamaz
  REFINE_MASTER: {
    itemCode: 'REFINE_MASTER',
    baseStats: { refineCap: 0 },
    standardScaling: 1.0,
    paragonScaling: 1.0,
    translationKey: 'item_stats.refine_cap',
  },
  // KeyboardMaster: Crypto leverage key — level + 1 = multiplier (max 1000x)
  KEYBOARD: {
    itemCode: 'KEYBOARD',
    baseStats: { leverageMultiplier: 1 },
    standardScaling: 1.0,
    paragonScaling: 1.0,
    translationKey: 'item_stats.leverage_multiplier',
  },
  // PrismRefractor: Omegatsu phase damage multiplier bonus.
  // Literal scaling — her +1 level = +1 multiplier, NO cap (user direktifi).
  // Phase damage = (10 + bonus) × streakMul. L11010 → 11020× phase.
  PRISM_REFRACTOR: {
    itemCode: 'PRISM_REFRACTOR',
    baseStats: { phaseMultiplierBonus: 0 },
    standardScaling: 1.0,
    paragonScaling: 1.0,
    translationKey: 'item_stats.phase_multiplier_bonus',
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
