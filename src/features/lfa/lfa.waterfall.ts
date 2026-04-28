import { LFA_CONFIG } from "./lfa.config";
import logger from "../../core/config/logger";

type DropTier = "Primal" | "Ancient" | "Paragon" | "Normal" | "Basic" | "None";

export class LFAWaterfallService {

    /**
     * Drop Waterfall — Plan §60 PASS 26 (PASS 25 REVERT).
     *
     * PASS 25'te additive yorum (`base + combo × 0.0001`) yapmıştım — spec'in
     * literal okunuşundan geliyordu ama 1M combo'da Primal %100 sonucu veriyordu.
     * User feedback: "1 milyon combo hiçbir zaman %100 şans vermiyor — sallıyorsun".
     * → additive yorum YANLIŞ, eski multiplicative formula restore.
     *
     * Multiplicative formül (eski kod):
     *   bonusMultiplier = max(1, combo × 0.0001), cap 1_000_000
     *   effective = base × bonusMultiplier
     *
     * 1M combo → multiplier=100 → Primal = 0.00009 × 100 = 0.009%
     * 1B combo → multiplier=100000 → Primal = 0.00009 × 100000 = 9%
     * 10B+ combo → multiplier=1M (cap) → Primal = 0.00009 × 1M = 90%
     *
     * Streak günü drop rate'e DOĞRUDAN etki etmez. OmegatsuMaster pasifi gibi:
     * Omegatsu fazı sırasında her tap'in combo çarpanını streakDays ile çarpar.
     * Yüksek streak → fazda daha çok combo → consumedCombo daha yüksek →
     * comboMultiplier büyür → tier şansı artar (dolaylı yoldan).
     *
     * Base rates (yüzde, roll 0-100):
     *   Primal  = 0.00009  → %0.00009
     *   Ancient = 0.0009   → %0.0009
     *   Paragon = 0.0099   → %0.0099
     *   Normal  = 0.0999   → %0.0999
     *   Basic   = 1.00     → %1
     *
     * Waterfall: kümülatif eşikler — yukarıdan aşağı, ilk geçen tier kazanır.
     * Spec: "Combo Basic %100 olsa bile Primal ENGEL DEĞİL" → kümülatif başında
     * Primal pencere her zaman ilk taranır.
     *
     * @param consumedCombo Omegatsu sırasında harcanan combo string (BigInt-safe).
     *                       Streak amplification zaten bu sayıya yansımış olarak gelir.
     */
    static calculateDrop(consumedCombo: string): DropTier {
        const comboBI = BigInt(consumedCombo);

        // Her combo başına +%0.0001 bonus → çarpan olarak (multiplicative).
        let comboMultiplier: number;

        if (comboBI > 1000000000n) {
            // 1B+ combo → tüm tier'lar maxlanır
            comboMultiplier = 1000000;
        } else if (comboBI === 0n) {
            comboMultiplier = 1;
        } else {
            // comboMultiplier = combo × 0.0001 (combo 10K'da multiplier=1, base etkisi yok)
            comboMultiplier = Number(comboBI) * 0.0001;
            if (comboMultiplier < 1) comboMultiplier = 1;
        }

        const bonusMultiplier = comboMultiplier;

        // Her tier'ın son şansı = base × bonusMultiplier (cap 1.000.000)
        const dPrimal  = Math.min(LFA_CONFIG.BASE_DROP_RATES.Primal  * bonusMultiplier, 1_000_000);
        const dAncient = Math.min(LFA_CONFIG.BASE_DROP_RATES.Ancient * bonusMultiplier, 1_000_000);
        const dParagon = Math.min(LFA_CONFIG.BASE_DROP_RATES.Paragon * bonusMultiplier, 1_000_000);
        const dNormal  = Math.min(LFA_CONFIG.BASE_DROP_RATES.Normal  * bonusMultiplier, 1_000_000);
        const dBasic   = Math.min(LFA_CONFIG.BASE_DROP_RATES.Basic   * bonusMultiplier, 1_000_000);

        // Roll the RNG (0.0 to 100.0)
        const roll = Math.random() * 100;

        // Waterfall: kümülatif eşikler — yukarıdan aşağı, ilk geçen kazanır.
        let threshold = 0;
        threshold += dPrimal;  if (roll < threshold) return "Primal";
        threshold += dAncient; if (roll < threshold) return "Ancient";
        threshold += dParagon; if (roll < threshold) return "Paragon";
        threshold += dNormal;  if (roll < threshold) return "Normal";
        threshold += dBasic;   if (roll < threshold) return "Basic";

        return "None";
    }
}
