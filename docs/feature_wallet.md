# Wallet Feature (4-Pool System)

## Overview

The Wallet service manages user funds, acting as the central ledger for the application. Following the 4-Pool Refactor, the system has evolved from a simple flat balance to a sophisticated multi-pool architecture with explicit modes and distribution strategies. This is designed to support the distinct economies of the Main App, Activity, Terminal, and Marketplace.

Key Concepts:

- **USD-Only**: The wallet natively operates only in USD. All legacy currencies (e.g., PCS) and Gold have been removed from the wallet balances. (Gold is now managed via the Item subsystem).
- **4 Pools**: MAIN, ACTIVITY, TERMINAL, MARKET.
- **Wallet Modes**: CROSS (Shared Balance) vs. ISOLATED (Separate Balances).
- **Distribution Strategies**: MANUAL vs. AUTOMATIC (Only active in Isolated mode).

---

## 1. Wallet Pools

Funds can conceptually belong to one of four pools:

1. **MAIN**: The default pool for general deposits/withdrawals.
2. **ACTIVITY**: Used specifically for in-app activities (e.g., Click, Reward).
3. **TERMINAL**: Used specifically for leverage trading margin and PnL.
4. **MARKET**: Used specifically for spot market orders.

---

## 2. Wallet Modes

### CROSS Mode (Default)

In Cross mode, the walls between pools do not exist. All funds reside in the user's primary `usdBalance` and `usdReserved` fields on the `Wallet` model.

- **Behavior**: When a user attempts to spend funds (e.g., in the Terminal), the system looks at the total accumulated balance.
- **Backward Compatibility**: Because this is the default mode, existing feature calls that do not specify a pool will use `MAIN` implicitly, which in Cross mode just targets the shared global balance.

### ISOLATED Mode

In Isolated mode, each pool acts as an independent vault. The funds in one pool cannot be automatically used by another.

- **Behavior**: If a user is in the Terminal, they can ONLY spend funds that are explicitly in the `TERMINAL` pool. The `MAIN` pool's balance is inaccessible to the Terminal.
- **Data Structure**: Balances are tracked in individual `WalletPoolBalance` rows.

---

## 3. Distribution Strategies (Isolated Mode Only)

When a user is in ISOLATED mode, how do external income/deposits get routed to the various pools?

### MANUAL Distribution

All incoming funds (unless explicitly targeted at a specific pool by the caller) go directly into the `MAIN` pool. The user must manually use the internal **Pool Transfer** feature to move funds to Activity, Terminal, or Market pools.

### AUTOMATIC Distribution

Incoming funds are intercepted and automatically divided among the 4 pools based on user-defined percentages.

- **Requirements**: The user must define a `WalletDistribution` profile where the percentages of all 4 pools sum exactly to 100%.
- **Behavior**: If $100 is deposited, and the distribution is {MAIN: 50%, TERMINAL: 50%}, the system will automatically deposit $50 into the Main `WalletPoolBalance` and $50 into the Terminal `WalletPoolBalance`. Re-evaluations occur after major wallet transactions to ensure target ratios.

---

## 4. Endpoints

| Method | Route                   | Description                                                                                                     | Requires  |
| ------ | ----------------------- | --------------------------------------------------------------------------------------------------------------- | --------- |
| GET    | `/users/me/wallet`      | Retrieves the user's wallet, including all 4 pool balances and current distribution settings.                   | User Auth |
| PATCH  | `/wallet/mode`          | Toggles the wallet mode between `CROSS` and `ISOLATED`. Can optionally set the distribution type (Manual/Auto). | User Auth |
| PUT    | `/wallet/distribution`  | Sets the automatic distribution percentages (Must sum to 100).                                                  | User Auth |
| POST   | `/wallet/pool-transfer` | Moves funds from one pool to another (Only works in `ISOLATED` mode).                                           | User Auth |

---

## 5. Developer Guide: Interacting with the Wallet

When a feature (e.g., Leverage, Photon) wants to interact with the wallet, it should use the core commands:

- `depositFunds(tx, amount, pool?, source?)`
- `withDrawFunds(tx, amount, pool?, source?)`
- `reserveFunds(tx, amount, pool?)`
- `releaseFunds(tx, amount, pool?)`

**The `pool` parameter:**
The `pool` parameter is **optional**. If you do not provide it, it defaults to `MAIN`.

- If the user is in **CROSS** mode, passing a pool does not matter (everything hits the global balance).
- If the user is in **ISOLATED** mode, passing the pool is critical. For example, the Leverage Service _must_ pass `pool: 'TERMINAL'` when reserving margin, so the transaction correctly hits the user's isolated Terminal balance.

**Legacy Note**: The `currency` parameter was completely removed in the v2 Refactor. The wallet is exclusively USD. Fees that used to be paid in legacy currencies (PCS, Gold) are now handled by consuming Items via the `store.item.service`.
