"use strict";
/**
 * Refinement System Configuration
 * Defines costs, success rates, and rules for upgrading items.
 *
 * Standard Levels: 1–10 (each with its own chance & cost)
 * Paragon Levels:  10+ (infinite, fixed 2.5% base chance)
 *   - Every 10 paragon levels = +1 standard level equivalent
 *   - Display format: +10(+33) meaning standard 10, paragon 33
 *   - Copy Item is NOT allowed for Paragon levels
 *
 * Boost Scroll: Consumable item that adds +5% chance per scroll (max 5 = +25%)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.REFINEMENT_CONFIG = void 0;
exports.REFINEMENT_CONFIG = {
    /** Max standard level before Paragon levels kick in */
    MAX_STANDARD_LEVEL: 10,
    /**
     * Copy Item's usage limit.
     * It can be used for levels 0 -> 9 (to reach 10).
     * It CANNOT be used to go from 10 -> 11 (Paragon).
     */
    COPY_ITEM_MAX_LEVEL_USAGE: 9,
    /** Refinement Rules per Level (Target Level = going from level-1 -> level) */
    LEVELS: {
        1: { chance: 100, cost: { currency: 'P1X', amount: 10_000 } },
        2: { chance: 90, cost: { currency: 'P1X', amount: 20_000 } },
        3: { chance: 80, cost: { currency: 'P1X', amount: 40_000 } },
        4: { chance: 55, cost: { currency: 'P1X', amount: 80_000 } },
        5: { chance: 37, cost: { currency: 'P1X', amount: 160_000 } },
        6: { chance: 28, cost: { currency: 'GOLD', amount: 20 } },
        7: { chance: 19, cost: { currency: 'GOLD', amount: 40 } },
        8: { chance: 10, cost: { currency: 'GOLD', amount: 80 } },
        9: { chance: 1, cost: { currency: 'GOLD', amount: 160 } },
        10: { chance: 0.1, cost: { currency: 'GOLD', amount: 320 } },
    },
    /**
     * Paragon System (levels beyond MAX_STANDARD_LEVEL).
     * Infinite levels, fixed base chance.
     * Every PARAGON_LEVELS_PER_STANDARD paragon levels = +1 standard level equivalent.
     */
    PARAGON: {
        /** Base success chance for every paragon upgrade (%) */
        BASE_CHANCE: 2.5,
        /** Cost per paragon upgrade attempt */
        BASE_COST: { currency: 'GOLD', amount: 1 },
        /** How many paragon levels equal 1 standard level (for display/stat calculation) */
        PARAGON_LEVELS_PER_STANDARD: 10,
    },
    /**
     * Boost Scroll — consumable item that increases refinement success chance.
     * Sold on SilkRoad, applied during refinement attempt.
     */
    BOOST: {
        /** The itemCode of the boost scroll in the Item table */
        ITEM_CODE: 'REFINEMENT_BOOST_SCROLL',
        /** Additive chance increase per scroll used (%) */
        CHANCE_PER_ITEM: 5,
        /** Maximum number of scrolls that can be used in a single attempt */
        MAX_PER_ATTEMPT: 5,
    },
    /**
     * Copy Scroll — consumable item that acts as a duplicate for refinement.
     */
    COPY_SCROLL: {
        /** The itemCode of the copy scroll in the Item table */
        ITEM_CODE: 'REFINEMENT_COPY_SCROLL',
    },
};
//# sourceMappingURL=refinement.config.js.map