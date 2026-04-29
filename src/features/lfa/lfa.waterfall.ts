import { LFA_CONFIG } from "./lfa.config";
import logger from "../../core/config/logger";

type DropTier = "Primal" | "Ancient" | "Paragon" | "Normal" | "Basic" | "None";

export class LFAWaterfallService {

    /**
     * Drop Waterfall — Plan §60 PASS 27 (user spec netleştirme).
     *
     * User formula:
     *   new_rate = base + (bonus × base) = base × (1 + bonus)
     *   bonus = combo × 0.0001
     *
     * "+0.0001% bonus drop rate per combo" cümlesinin doğru yorumu:
     * combo × 0.0001 sonucu BASE rate'e çarpılan bir KATSAYI artışı.
     * Yani additive değil, base'i orantılı büyüten katsayı.
     *
     *   1.000 combo  → multiplier 1.1   → Primal 0.000099%
     *   9.000 combo  → multiplier 1.9   → Primal 0.000171%
     *   100.000 combo → multiplier 11   → Primal 0.00099%
     *   1M combo     → multiplier 101   → Primal 0.00909%
     *   100M combo   → multiplier 10001 → Primal 0.90009%
     *   1B combo     → multiplier 100001 → Primal 9.0%
     *   1T+ combo    → cap %100
     *
     * Waterfall: kümülatif eşikler — yukarıdan aşağı, ilk geçen tier kazanır.
     * Spec: "Combo Basic %100 olsa bile Primal ENGEL DEĞİL" → Primal pencere
     * her zaman kümülatif başında ilk taranır.
     *
     * @param consumedCombo Omegatsu sırasında harcanan combo string (BigInt-safe).
     */
    static calculateDrop(consumedCombo: string): DropTier {
        const comboBI = BigInt(consumedCombo);

        // Number-safe cap: combo > 1T (10^12) → effective rate saturates near 100% cap.
        const cappedCombo = comboBI > 1_000_000_000_000n ? 1_000_000_000_000 : Number(comboBI);

        // User spec formula (Plan §60 PASS 29 — literal yazım):
        //   drop rate = mevcut drop rate × combo × 0.0001 + mevcut drop rate
        //
        // Yani her tier'ın yeni rate'i = base × combo × 0.0001 + base. Cap %100.
        const applyComboBonus = (base: number): number =>
            Math.min(base * cappedCombo * 0.0001 + base, 100);

        const dPrimal  = applyComboBonus(LFA_CONFIG.BASE_DROP_RATES.Primal);
        const dAncient = applyComboBonus(LFA_CONFIG.BASE_DROP_RATES.Ancient);
        const dParagon = applyComboBonus(LFA_CONFIG.BASE_DROP_RATES.Paragon);
        const dNormal  = applyComboBonus(LFA_CONFIG.BASE_DROP_RATES.Normal);
        const dBasic   = applyComboBonus(LFA_CONFIG.BASE_DROP_RATES.Basic);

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
