import { LFA_CONFIG } from "./lfa.config";
import logger from "../../core/config/logger";

type DropTier = "Primal" | "Ancient" | "Paragon" | "Normal" | "Basic" | "None";

export class LFAWaterfallService {

    /**
     * Drop Waterfall — combo başına +%0.0001 bonus drop rate (ÇARPAN).
     *
     * Base rates (yüzde cinsinden, roll 0-100):
     *   Primal  = 0.00009  → %0.00009
     *   Ancient = 0.0009   → %0.0009
     *   Paragon = 0.0099   → %0.0099
     *   Normal  = 0.0999   → %0.0999
     *   Basic   = 1.00     → %1
     *
     * 25M combo örneği:
     *   bonusMultiplier = 25,000,000 × 0.0001 = 2500
     *   Primal  = 0.00009 × 2500 = 0.225   → %0.225
     *   Ancient = 0.0009  × 2500 = 2.25    → %2.25
     *   Paragon = 0.0099  × 2500 = 24.75   → %24.75
     *   Normal  = 0.0999  × 2500 = 249.75  → %100 (cap)
     *   Basic   = 1.00    × 2500 = 2500    → %100 (cap)
     *
     * Waterfall yukarıdan aşağı: ilk geçen tier kazanır.
     * Combo biriktirerek Basic şansını %100'e çıkarsan dahi Primal'i ENGELLEMEZ!
     */
    static calculateDrop(consumedCombo: string): DropTier {
        const comboBI = BigInt(consumedCombo);

        // Her combo başına +%0.0001 bonus → çarpan olarak
        let bonusMultiplier: number;

        if (comboBI > 1000000000n) {
            // 1B+ combo → tüm tier'lar maxlanır
            bonusMultiplier = 1000000;
        } else if (comboBI === 0n) {
            bonusMultiplier = 1;
        } else {
            // bonusMultiplier = combo × 0.0001
            bonusMultiplier = Number(comboBI) * 0.0001;
            if (bonusMultiplier < 1) bonusMultiplier = 1;
        }

        // Her tier'ın son şansı = base × bonusMultiplier (cap 100)
        const dPrimal  = Math.min(LFA_CONFIG.BASE_DROP_RATES.Primal  * bonusMultiplier, 100);
        const dAncient = Math.min(LFA_CONFIG.BASE_DROP_RATES.Ancient * bonusMultiplier, 100);
        const dParagon = Math.min(LFA_CONFIG.BASE_DROP_RATES.Paragon * bonusMultiplier, 100);
        const dNormal  = Math.min(LFA_CONFIG.BASE_DROP_RATES.Normal  * bonusMultiplier, 100);
        const dBasic   = Math.min(LFA_CONFIG.BASE_DROP_RATES.Basic   * bonusMultiplier, 100);

        // Roll the RNG (0.0 to 100.0)
        const roll = Math.random() * 100;

        // Waterfall: kümülatif eşikler — yukarıdan aşağı, ilk geçen kazanır
        let threshold = 0;
        threshold += dPrimal;  if (roll < threshold) return "Primal";
        threshold += dAncient; if (roll < threshold) return "Ancient";
        threshold += dParagon; if (roll < threshold) return "Paragon";
        threshold += dNormal;  if (roll < threshold) return "Normal";
        threshold += dBasic;   if (roll < threshold) return "Basic";

        return "None";
    }
}
