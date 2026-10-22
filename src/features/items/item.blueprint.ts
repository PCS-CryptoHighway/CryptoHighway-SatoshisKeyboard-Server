export interface ItemStatBlueprint {
  itemCode: string;
  baseStats: Record<string, number>;
  standardScaling: number;
  paragonScaling: number;
  translationKey?: string;
  /**
   * Add-only (Blok 313, KARAR 106 S3): stat başına TABAN. `calculateItemStats`
   * sonucu bundan aşağı inmez — motor bir büyüklüğü `Math.max(taban, level)`
   * okuyorsa gösterim aynı sayıyı basar. Yalnız gereken blueprint taşır.
   */
  minStats?: Record<string, number>;
}

export const ITEM_BLUEPRINTS: Record<string, ItemStatBlueprint> = {
  // UltimateMaster: Ultimate ödemesinin ÜSTÜNE Gold bonusu (KARAR 66).
  // ✅ `usdMultiplier` ARTIK İŞLENİYOR (2026-08-22, Reader kararı).
  //
  // 2026-08-22 sabahına kadar bu stat istemciye gidiyor ve *"P1X Multiplier"*
  // diye basılıyordu ama `lfa.service.ts`te HİÇBİR dalı yoktu — $44.99'luk
  // Ultimate aboneliğin verdiği masterın statı işlevsizdi. Reader kararı:
  // *"işlensin, gösterimden kalkmasın"*. KARAR 66 (2026-10-07): bonus sanal $
  // yerine aynı yüzdeyle GOLD öder — satın alınan hiçbir şey sanal $
  // ödemesini çarpmaz. Kod adı `usdMultiplier` KALIR (göç yok).
  //
  // ⚖ ÖLÇEK YÜZDE OLARAK OKUNUR, düz çarpan olarak değil. Formül
  // `20 + min(lvl,10)×5 + max(0,lvl−10)×1` level 0'da **20** üretir; bir
  // çarpanın tabanı 1 olmalıdır, 20 nötr değildir. Yüzde okumasıyla:
  // level 0 → +%20 Gold · level 10 → +%70 Gold. Pasif olarak paragon değil,
  // sahip olunan en yüksek kopyanın seviyesiyle çalışır (KARAR 67).
  // Uygulama yeri `lfa.service.ts#applyItemEffect`; gerekçe orada tam yazılı.
  ULTIMATE_MASTER: {
    itemCode: 'ULTIMATE_MASTER',
    baseStats: { usdMultiplier: 20.0 },
    standardScaling: 5.0,
    paragonScaling: 1.0,
    translationKey: 'item_stats.usd_multiplier',
  },
  // APSMaster: her APS vuruşun kombosuna +%100 ekler, tavan = item level (motor kombo ekler, hasar yok — Blok 318)
  APS_MASTER: {
    itemCode: 'APS_MASTER',
    baseStats: { apsBonus: 0 },
    standardScaling: 1.0,
    paragonScaling: 1.0,
    translationKey: 'item_stats.aps_bonus',
  },
  // OmegatsuMaster: Omegatsu'da level kadar çarpan (10x Omega × level = toplam)
  // GÖSTERİM = MOTOR (Blok 313, orkestra kararı · KARAR 108 emsali · CLAUDE kural 7):
  // motor `max(1, level)` okur (`lfa.service.ts` `mugetsuMultiplier = max(…, level)`
  // → `lfa.redis.ts` `BigInt(Math.max(1, omegatsuItemMul))`). Eski taban 1.0
  // gösterimi `level + 1` bastırıyordu (+5'te vitrin 6, motor 5). Taban 0 +
  // `minStats` 1 ⇒ `calculateItemStats` = max(1, level). Motor DEĞİŞMEDİ.
  OMEGATSU_MASTER: {
    itemCode: 'OMEGATSU_MASTER',
    baseStats: { omegatsuMultiplier: 0 },
    standardScaling: 1.0,
    paragonScaling: 1.0,
    translationKey: 'item_stats.omegatsu_multiplier',
    minStats: { omegatsuMultiplier: 1 },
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
  // KeyboardMaster: Crypto leverage key — level + 1 = multiplier (ceiling 11011x at level 11010, resolveKeyboardMultiplier)
  KEYBOARD: {
    itemCode: 'KEYBOARD',
    baseStats: { leverageMultiplier: 1 },
    standardScaling: 1.0,
    paragonScaling: 1.0,
    translationKey: 'item_stats.leverage_multiplier',
  },
  // PrismRefractor: Omegatsu phase combo multiplier base bonus (Blok 318: motor kombo çarpar, hasar yok).
  // Literal scaling — her +1 level = +1 multiplier, NO cap (user direktifi).
  // Phase combo multiplier = (10 + bonus) × streakMul. L11010 → 11020× phase.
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
 * Formül: Base + (StandardLevel * StandardScale) + (ParagonLevel * ParagonScale),
 * `minStats` varsa o tabandan aşağı inmez (Blok 313).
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
    const deger = Number((baseValue + standardGain + paragonGain).toFixed(4));
    const taban = blueprint.minStats?.[stat];
    finalStats[stat] = taban === undefined ? deger : Math.max(taban, deger);
  }

  return finalStats;
};
