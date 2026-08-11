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
    title: 'Welcome to CryptoHighway',
    body: [
      'CryptoHighway is a simulated sci-fi world. Its heart is Laser Focus Again (LFA), a focus-training game. Before you continue, please review these important notices:',
      // N-01 (2026-08-11): "virtual USD used in simulated trade pairs" ibaresi
      // SÖKÜLDÜ. Oyuncunun tuttuğu iki para birimi vardır — P1X ve Gold.
      // Simüle çiftlerin USD ile fiyatlanması bir PARA BİRİMİ değil, piyasa
      // verisinin birimidir ve zaten aşağıdaki kripto maddesi kapsıyor.
      // Üçüncü bir "USD" saymak, uygulamanın dolar tuttuğu izlenimi veriyordu.
      '• All in-game currencies (P1X and Gold) and items are entirely virtual. They have no real-world monetary value, cannot be exchanged for real money, cryptocurrency, or any real-world asset, and cannot be transferred outside this app.',
      '• P1X is the primary in-game reward currency and is earned ONLY through gameplay (LFA combo loops, Omegatsu rewards). P1X is NEVER sold and is NOT included in any subscription or in-app purchase.',
      '• Gold is a secondary in-game currency that can be earned through gameplay or purchased as virtual content. It is used inside the game for the Quantum Forge upgrade system.',
      '• Cryptocurrency names and price data (such as BTC, ETH, SOL) are sourced from the Binance public WebSocket API and shown only as aesthetic context for simulated gameplay. Price data is provided via public market data feeds (e.g. Binance) — no real trading, transfer, custody, or mining takes place in this app.',
      '• Binance is a trademark of its owner. CryptoHighway is not affiliated with, endorsed by, sponsored by, or licensed by Binance. We only read their publicly available market data.',
      '• Prices update live and in real time, and the simulated trading mechanics mirror those of a real exchange — so the focus, decision-making and skills you practice here are authentic. Everything remains a simulation played with virtual currency: there is no real money, no real trades, and no deposits or withdrawals.',
      '• The Quantum Forge upgrade system shows the exact success probability before every attempt. Committing maximum resources (equal-level sacrifice + 5 Boost Scrolls) yields a deterministic 100% guaranteed upgrade — there is always a non-random path forward.',
      '• Subscriptions unlock in-game content — Gold, equipment and items — some of which carry ongoing in-game effects. P1X is never included. Subscriptions auto-renew at the price and interval shown in the App Store unless cancelled at least 24 hours before the end of the current period. You can cancel anytime in Settings → Apple Account → Subscriptions.',
      '• This app is intended for entertainment and focus-training purposes only. Nothing shown here constitutes financial advice, an investment recommendation, or a guarantee of real-world trading performance.',
      '• By continuing, you confirm that you understand this is a game with no real-world monetary value and accept these terms.',
    ].join('\n\n'),
    acceptLabel: 'I Understand',
  },

  tradingFooter: {
    text: 'Simulated prices for gameplay only. No real transactions are executed. Price data via public market data feeds (e.g. Binance).',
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
