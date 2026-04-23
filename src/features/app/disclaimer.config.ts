/**
 * App-level disclaimer & legal configuration.
 *
 * iOS/Android clients fetch this at launch via GET /app-disclaimer and display
 * (a) a first-launch modal (non-dismissible until accepted) and (b) inline
 * footer notices on any screen showing simulated market data.
 *
 * Apple review hitlerini kapsayan hükümler:
 *   - 3.1.5(a) crypto: "no real trading, transfer, custody, or mining"
 *   - 3.1.1 subscription: auto-renewal + cancellation path açık
 *   - 1.4.1 misleading financial: "not financial advice" explicit
 *   - 5.3.x simulated gambling: "virtual-only" explicit
 *
 * Dinamik override için Configuration table'ında key `app_disclaimer`
 * altında aynı şekilde JSON konulur; yoksa bu statik default döner.
 *
 * @module disclaimer.config
 */

export const DISCLAIMER_CONFIG_KEY = 'app_disclaimer' as const;

/**
 * Statik default disclaimer paylaşımı. Legal-grade düzenlemeler bu dosyadan
 * yapılır; prod override için Configuration table satırı eklenebilir.
 */
export const DEFAULT_DISCLAIMERS: DisclaimerPayload = {
  firstLaunch: {
    title: 'Welcome to Laser Focus Again',
    body: [
      'Laser Focus Again (LFA) is a simulated sci-fi focus-training game. Before you continue, please review these important notices:',
      '• All in-game currencies (P1X, Gold) and items are entirely virtual. They have no real-world monetary value, cannot be exchanged for real money, cryptocurrency, or any real-world asset, and cannot be transferred outside this app.',
      '• Cryptocurrency names and price data (such as BTC, ETH) are sourced from public APIs and shown only as aesthetic context for simulated gameplay. No real trading, transfer, custody, or mining takes place in this app.',
      '• Subscriptions unlock in-game items that carry cosmetic passive effects. Subscriptions auto-renew at the price and interval shown in the App Store unless cancelled at least 24 hours before the end of the current period. You can cancel anytime in Settings → Apple ID → Subscriptions.',
      '• This app is intended for entertainment and focus-training purposes only. Nothing shown here constitutes financial advice, an investment recommendation, or a guarantee of real-world trading performance.',
      '• By continuing, you confirm that you understand this is a game with no real-world monetary value and accept these terms.',
    ].join('\n\n'),
    acceptLabel: 'I Understand',
  },

  tradingFooter: {
    text: 'Simulated prices for gameplay only. No real transactions are executed.',
  },

  priceTag: 'Simulated',
  currencySymbol: 'P1X',
  currencyName: 'P1X',
};

/** GET /app-disclaimer yanıt şeması. iOS `DisclaimerData` ile birebir. */
export interface DisclaimerPayload {
  firstLaunch: {
    title: string;
    body: string;
    acceptLabel: string;
  };
  tradingFooter: {
    text: string;
  };
  priceTag: string;
  currencySymbol: string;
  currencyName: string;
}
