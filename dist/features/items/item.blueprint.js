"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateItemStats = exports.ITEM_BLUEPRINTS = void 0;
exports.ITEM_BLUEPRINTS = {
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
    // MUGETSU_MASTER: 3.7s içindeki tıklama çarpanı. (UI)
    // +0: 2x | +10: 10x | +11: 10.5x ...
    MUGETSU_MASTER: {
        itemCode: 'MUGETSU_MASTER',
        baseStats: { mugetsuMultiplier: 2.0 }, // Base 2x
        standardScaling: 0.8, // +10'da 10x olur (2 + 10*0.8)
        paragonScaling: 0.5, // Paragon'da her level +0.5x ekler
        translationKey: 'item_stats.mugetsu_multiplier',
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
const calculateItemStats = (itemCode, level) => {
    const blueprint = exports.ITEM_BLUEPRINTS[itemCode];
    if (!blueprint)
        return null;
    const standardLevels = Math.min(level, 10);
    const paragonLevels = Math.max(0, level - 10);
    const finalStats = {};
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
exports.calculateItemStats = calculateItemStats;
//# sourceMappingURL=item.blueprint.js.map