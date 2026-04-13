# Feature: App Disclaimer & Currency Config

## Overview

Provides **App Store compliance** by serving simulation disclaimers and
currency display configuration to mobile clients.  This feature ensures
CryptoHighway clearly communicates to users that it is a simulation game
with no real cryptocurrency transactions.

## Configuration

| Key | Source | Description |
|-----|--------|-------------|
| `app_disclaimer` | `Configuration` table (optional) | Dynamic override for all disclaimer texts |
| `DEFAULT_DISCLAIMERS` | `disclaimer.config.ts` (static) | Fallback when no DB override exists |

### Currency Display

| Setting | Value | Notes |
|---------|-------|-------|
| `currencySymbol` | `$` | Shown in prices & balances. Never "USD" or "USDT". |
| `currencyName` | `Dollars` | Human-readable label for the in-game currency |

## Endpoints

| Method | URL | Auth | Description |
|--------|-----|------|-------------|
| `GET` | `/app-disclaimer` | ❌ Public | Returns disclaimer texts & currency config |

### Response Example

```json
{
  "data": {
    "firstLaunch": {
      "title": "Simulation Notice",
      "body": "CryptoHighway is a simulation game that does not use real cryptocurrency. All assets are virtual and have no real-world value. No real trading, deposits, or withdrawals take place."
    },
    "tradingFooter": {
      "text": "Simulation — No real transactions are being executed"
    },
    "priceTag": "Simulated",
    "currencySymbol": "$",
    "currencyName": "Dollars"
  }
}
```

## Data Structures

### `DisclaimerPayload` (from `disclaimer.config.ts`)

```typescript
interface DisclaimerPayload {
  firstLaunch: { title: string; body: string };
  tradingFooter: { text: string };
  priceTag: string;
  currencySymbol: string;
  currencyName: string;
}
```

## Dynamic Overrides

Admins can override the static defaults by creating a `Configuration`
record with key `app_disclaimer`.  The `data` JSON field must conform to
the `DisclaimerPayload` shape.  When present, the dynamic value takes
priority over the static fallback.

## iOS Integration Guide

1. Call `GET /app-disclaimer` at app launch (no auth needed).
2. Cache the response — it rarely changes.
3. Show `firstLaunch` as a **non-dismissible modal** on the user's first session.
4. Show `tradingFooter.text` as a permanent footer on every trading screen.
5. Use `currencySymbol` (`$`) when rendering prices & balances.

## Symbol Format Reference

The backend accepts multiple symbol formats for price resolution:

| Format | Example | Status |
|--------|---------|--------|
| `USD` | `BTCUSD` | ✅ Primary |
| `USDT` | `BTCUSDT` | ✅ iOS Compat |
| `P1X` | `BTCP1X` | ✅ Legacy |

All formats resolve to the same CoinGecko price feed internally.
