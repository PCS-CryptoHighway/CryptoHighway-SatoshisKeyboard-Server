import { LFA_CONFIG } from "./lfa.config";
import logger from "../../core/config/logger";

type DropTier = "Primal" | "Ancient" | "Paragon" | "Normal" | "Basic" | "None";

export class LFAWaterfallService {

    /**
     * Drop Waterfall — Plan §60 PASS 25 spec compliance fix.
     *
     * User'ın LFACore Drop Mechanics spec'i:
     *   - Bonus Drop Rate: `+0.0001% bonus drop rate per combo` (ADDITIVE, çarpan değil)
     *   - "Combo biriktirerek Basic şansını %100'e çıkarsan dahi bu senin Primal
     *      drop bulmani ENGELLEMEZ!" → waterfall yukarıdan başlar (Primal first scan)
     *
     * Eski sürüm hata: bonusMultiplier = combo × 0.0001 → base × multiplier (multiplicative).
     *   Combo 1M → Primal effective = 0.00009% × 100 = 0.009% (spec'te 100% olmalı)
     *   100× ila 10000× az drop rate veriyordu → "biriktir+amplify" ekonomisi bozuk.
     *
     * Yeni sürüm: effective = base + (combo × 0.0001) % (additive, cap 100%).
     *   Combo 1.000     → Primal effective = 0.00009 + 0.1 = 0.10009%
     *   Combo 10.000    → Primal effective = 0.00009 + 1 = 1.00009%
     *   Combo 100.000   → Primal effective = 0.00009 + 10 = 10.00009%
     *   Combo 1.000.000 → Primal effective = 0.00009 + 100 = ~100%
     *
     * Waterfall sıralama: Primal → Ancient → Paragon → Normal → Basic.
     * Yüksek combo'da Basic %100 olsa bile Primal pencere ilk taranır → spec compliance.
     *
     * @param consumedCombo Omegatsu sırasında harcanan combo string (BigInt-safe).
     *                       Streak amplification zaten bu sayıya yansımış olarak gelir.
     */
    static calculateDrop(consumedCombo: string): DropTier {
        const comboBI = BigInt(consumedCombo);

        // Spec: bonus drop rate = +0.0001% per combo (ADDITIVE).
        // Cap combo at 1B (Number-safe, beyond cap rate already maxed).
        const cappedCombo = comboBI > 1_000_000_000n ? 1_000_000_000 : Number(comboBI);
        const bonusRate = cappedCombo * 0.0001; // % cinsinden

        // Effective rate = base + bonus, cap %100.
        const dPrimal  = Math.min(LFA_CONFIG.BASE_DROP_RATES.Primal  + bonusRate, 100);
        const dAncient = Math.min(LFA_CONFIG.BASE_DROP_RATES.Ancient + bonusRate, 100);
        const dParagon = Math.min(LFA_CONFIG.BASE_DROP_RATES.Paragon + bonusRate, 100);
        const dNormal  = Math.min(LFA_CONFIG.BASE_DROP_RATES.Normal  + bonusRate, 100);
        const dBasic   = Math.min(LFA_CONFIG.BASE_DROP_RATES.Basic   + bonusRate, 100);

        // Roll the RNG (0.0 to 100.0)
        const roll = Math.random() * 100;

        // Waterfall: ilk geçen tier kazanır. Primal en üst → "Basic %100 olsa bile
        // Primal engel değil" spec garantisi: Primal pencere her zaman ilk taranır.
        if (roll < dPrimal)  return "Primal";
        if (roll < dAncient) return "Ancient";
        if (roll < dParagon) return "Paragon";
        if (roll < dNormal)  return "Normal";
        if (roll < dBasic)   return "Basic";

        return "None";
    }
}
