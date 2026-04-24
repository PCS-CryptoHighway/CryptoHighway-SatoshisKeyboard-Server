import { LFA_CONFIG } from "./lfa.config";
import logger from "../../core/config/logger";

type DropTier = "Primal" | "Ancient" | "Paragon" | "Normal" | "Basic" | "None";

export class LFAWaterfallService {

    /**
     * Drop Waterfall — combo başına +%0.0001 bonus drop rate (ÇARPAN).
     *
     * Streak günü drop rate'e DOĞRUDAN etki etmez. OmegatsuMaster pasifi gibi:
     * Omegatsu fazı sırasında her tap'in combo çarpanını streakDays ile çarpar
     * (lfa.redis.ts processBiologicalInput). Yüksek streak → fazda daha çok combo
     * birikir → consumedCombo daha yüksek → buradaki comboMultiplier büyür → tier
     * şansı artar. Yani streak indirekt yoldan drop rate'i yükseltir.
     *
     * Base rates (yüzde cinsinden, roll 0-100):
     *   Primal  = 0.00009  → %0.00009
     *   Ancient = 0.0009   → %0.0009
     *   Paragon = 0.0099   → %0.0099
     *   Normal  = 0.0999   → %0.0999
     *   Basic   = 1.00     → %1
     *
     * Cap: %1.000.000 (yüksek combo'da Primal kolayca aşar).
     * Waterfall yukarıdan aşağı: ilk geçen tier kazanır.
     *
     * @param consumedCombo Omegatsu sırasında harcanan combo string (BigInt-safe).
     *                       Streak amplification zaten bu sayıya yansımış olarak gelir.
     */
    static calculateDrop(consumedCombo: string): DropTier {
        const comboBI = BigInt(consumedCombo);

        // Her combo başına +%0.0001 bonus → çarpan olarak
        let comboMultiplier: number;

        if (comboBI > 1000000000n) {
            // 1B+ combo → tüm tier'lar maxlanır
            comboMultiplier = 1000000;
        } else if (comboBI === 0n) {
            comboMultiplier = 1;
        } else {
            // comboMultiplier = combo × 0.0001
            comboMultiplier = Number(comboBI) * 0.0001;
            if (comboMultiplier < 1) comboMultiplier = 1;
        }

        const bonusMultiplier = comboMultiplier;

        // Her tier'ın son şansı = base × bonusMultiplier (cap 1.000.000 — uzun vadede streak+combo katlanır)
        const dPrimal  = Math.min(LFA_CONFIG.BASE_DROP_RATES.Primal  * bonusMultiplier, 1_000_000);
        const dAncient = Math.min(LFA_CONFIG.BASE_DROP_RATES.Ancient * bonusMultiplier, 1_000_000);
        const dParagon = Math.min(LFA_CONFIG.BASE_DROP_RATES.Paragon * bonusMultiplier, 1_000_000);
        const dNormal  = Math.min(LFA_CONFIG.BASE_DROP_RATES.Normal  * bonusMultiplier, 1_000_000);
        const dBasic   = Math.min(LFA_CONFIG.BASE_DROP_RATES.Basic   * bonusMultiplier, 1_000_000);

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
