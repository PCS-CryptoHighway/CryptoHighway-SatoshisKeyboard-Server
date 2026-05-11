export const LFA_CONFIG = {
  DECAY_WINDOW_MS: 1900, // 1.9s penalty window
  OMEGATSU_PHASE_MS: 3700, // 3.7s boss phase window
  
  // Naked LFA Core Mathematical Values (No Items)
  ACTIONS: {
    Normal: { aps: 1, damage: 1, combo: 1 },
    Dash: { aps: 3, damage: 3, combo: 3 },
    // 2026-05-11 — User spec direktifi: 1M P1X cost karşılığı dramatik income.
    // Eski 10/10 değerleri "laser beam" görsel kimliğine orantısızdı.
    // Streak/item bufflar phase'de mevcut formula üzerinden eklenir
    // (LFACore base + buff modeli, ek bonus). Phase içi Onegetsu yasak
    // invariant'ı korunur (UI overlay Right Tap → Normal'a dönüş).
    Onegetsu: { aps: 1, damage: 1000, combo: 1000 },
    Ultimate: { aps: 1, damage: 2, combo: 2 }, // Yields 2 combo upon processing
    Omegatsu: { aps: 1, damage: 0, combo: 0 },
    Passive: { aps: 1, damage: 1, combo: 1 }, // Simulates a Normal attack under the hood
  },

  // Waterfall Base Drop Percentages
  BASE_DROP_RATES: {
    Primal: 0.00009,
    Ancient: 0.0009,
    Paragon: 0.0099,
    Normal: 0.0999,
    Basic: 1.00 // 100%
  },

  // Drop Bonus per Combo Point: +0.0001%
  // Stored as string scalar: 0.0001% = 0.000001
  DROP_BONUS_SCALAR: "0.000001",

  // Visual Display Scale limits for Frontend
  ABBREVIATIONS: [
    { value: "1e33", symbol: "Dc" },
    { value: "1e30", symbol: "No" },
    { value: "1e27", symbol: "Oc" },
    { value: "1e24", symbol: "Sp" },
    { value: "1e21", symbol: "Sx" },
    { value: "1e18", symbol: "Qi" },
    { value: "1e15", symbol: "Qa" },
    { value: "1e12", symbol: "T" },
    { value: "1e9", symbol: "B" },
    { value: "1e6", symbol: "M" },
    { value: "1e3", symbol: "K" }
  ]
} as const;
