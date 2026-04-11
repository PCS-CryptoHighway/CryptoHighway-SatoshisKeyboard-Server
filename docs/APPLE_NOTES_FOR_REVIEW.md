# Notes for App Review — P1xelcrafts

## What is P1xelcrafts?

P1xelcrafts is a sci-fi themed mobile game where players control a robot called P1XEL. The game features:

- **LFA (Laser Focus Again)**: A tapping/clicker game mode where players earn P1X (in-game currency) by tapping the screen with combos and skills
- **Missions**: Admin-published objectives that players can follow to deploy their robot to different technology networks
- **Grid Exchange**: A player-to-player marketplace for trading in-game items
- **Quantum Forge**: An item refinement system where players upgrade equipment using P1X and Gold
- **Tycoon Mode**: Offline passive income system
- **Badge System**: Item fusion mechanics (3 items → 1 badge)

## In-Game Currency

- **P1X**: Primary in-game currency earned through gameplay. Has NO real-world value.
- **GOLD**: Secondary in-game currency used for fees and upgrades. Has NO real-world value.

Neither currency can be withdrawn, exchanged for real money, or transferred outside the app.

## Price Data Usage

The app backend references cryptocurrency network names (BTC, ETH, SOL) as "technology networks" within the game's sci-fi narrative. The server uses CoinGecko API data internally to calculate PCS (P1xel Crafts Score) — a game score metric. **No price data, charts, or financial information is displayed to the user.** Users only see PCS scores (e.g., "PCS +25" or "PCS -12").

## In-App Purchases

- Uses Apple StoreKit v2 for all premium purchases
- Primary IAP item: TIME_REVERSAL_CORE (streak protection)
- All IAP items are virtual game items with no real-world value

## Age Rating

We have selected **17+** with "Frequent/Intense Simulated Gambling" due to the game's randomized refinement mechanics and competitive scoring systems.

## Test Account

- Email: [provided separately]
- Password: [provided separately]

## Disclaimer (shown in-app)

"All virtual assets in this game (P1X/Gold) have no real-world value. They cannot be converted to real money or transferred outside the application."
