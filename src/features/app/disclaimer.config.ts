/**
 * App-level disclaimer & legal configuration.
 *
 * iOS/Android clients fetch this at launch to display the required
 * simulation disclaimer and trading-screen footer notice.
 *
 * @module disclaimer.config
 */

/** Unique key used in the Configuration table for dynamic overrides. */
export const DISCLAIMER_CONFIG_KEY = 'app_disclaimer' as const;

/**
 * Static fallback disclaimers served when no dynamic override exists in DB.
 * Update these whenever the legal/compliance team requests changes.
 */
export const DEFAULT_DISCLAIMERS = {
  /** Shown once on first launch (non-dismissible modal). */
  firstLaunch: {
    title: 'Simulation Notice',
    body: 'CryptoHighway is a simulation game that does not use real cryptocurrency. All assets are virtual and have no real-world value. No real trading, deposits, or withdrawals take place.',
  },

  /** Persistent footer shown on every trading screen. */
  tradingFooter: {
    text: 'Simulation — No real transactions are being executed',
  },

  /** Short badge/tag shown next to prices. */
  priceTag: 'Simulated',

  /** In-game currency display symbol. */
  currencySymbol: '$',

  /** In-game currency display name (never "USD" or "USDT"). */
  currencyName: 'Dollars',
} as const;

/** Response shape returned by GET /app-disclaimer. */
export interface DisclaimerPayload {
  firstLaunch: {
    title: string;
    body: string;
  };
  tradingFooter: {
    text: string;
  };
  priceTag: string;
  currencySymbol: string;
  currencyName: string;
}
