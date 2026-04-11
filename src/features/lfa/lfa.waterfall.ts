import { LFA_CONFIG } from "./lfa.config";
import logger from "../../core/config/logger";

type DropTier = "Primal" | "Ancient" | "Paragon" | "Normal" | "Basic" | "None";

export class LFAWaterfallService {
    
    /**
     * Executes the Drop Waterfall algorithm using the BigInt combo scalar
     * @param consumedCombo The exact amount of combo spent during Ultimate
     */
    static calculateDrop(consumedCombo: string): DropTier {
        const comboBI = BigInt(consumedCombo);
        
        // Base Drop Rates
        let dPrimal = LFA_CONFIG.BASE_DROP_RATES.Primal;
        let dAncient = LFA_CONFIG.BASE_DROP_RATES.Ancient;
        let dParagon = LFA_CONFIG.BASE_DROP_RATES.Paragon;
        let dNormal = LFA_CONFIG.BASE_DROP_RATES.Normal;
        
        // Formula: 0.0001% bonus per combo
        // For simplicity in JS Float constraints (since drop % is below 1.0), 
        // we can cast reasonable combos to Number for percentage bonuses.
        // Wait, if combo is 33 digits long (Decillion), Number() will result in Infinity.
        // If combo is Decillion, drop chance is basically 100% for everything instantly.
        let bonusScalar = 0;
        
        // Safe cast check - if combo > 1 billion, drop rate is maxed out anyway.
        if (comboBI > 1000000000n) {
            bonusScalar = 1000000; // Overwhelming bonus
        } else {
            bonusScalar = Number(comboBI) * parseFloat(LFA_CONFIG.DROP_BONUS_SCALAR);
        }

        // Apply bonus
        dPrimal += bonusScalar;
        dAncient += bonusScalar;
        dParagon += bonusScalar;
        dNormal += bonusScalar;

        // Roll the RNG (0.0 to 100.0)
        const roll = Math.random() * 100;

        // Waterfall evaluation (highest to lowest)
        if (roll <= dPrimal) return "Primal";
        if (roll <= dAncient) return "Ancient";
        if (roll <= dParagon) return "Paragon";
        if (roll <= dNormal) return "Normal";
        
        return "Basic"; // Basic is capped as fallback
    }
}
