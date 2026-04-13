# Feature: Keyboard-Sealed Leverage

## Overview

The **Keyboard** is the gatekeeper item for all crypto trading in CryptoHighway.
Without a Keyboard equipped in **slot 3** of the `crypto` game module, a user
**cannot open any position** — the API will return `403 KEYBOARD_REQUIRED`.

The Keyboard's **enhancement level** directly determines the leverage multiplier:

| Keyboard Level | Power Multiplier | Description |
|----------------|-----------------|-------------|
| +0 | 1x | No leverage |
| +1 | 2x | 2× leverage |
| +2 | 3x | 3× leverage |
| … | … | … |
| +999 | 1000x | Maximum leverage |

**Formula:** `powerMultiplier = keyboardLevel + 1`

## Key Rules

1. **No keyboard = no trading.** The system throws `403 KEYBOARD_REQUIRED`.
2. **Users cannot manually select leverage.** It is 100% determined by the equipped keyboard.
3. **Multiple keyboards needed.** If a user wants to switch between 1x and 3x, they need two keyboards at different enhancement levels.
4. **Keyboard only goes in slot 3** of the `crypto` game module.
5. **Slot 1 is reserved exclusively for LFA items.** Any non-LFA equip attempt on slot 1 returns `403 SLOT_1_LFA_ONLY`.

## Configuration

| Setting | Value | File |
|---------|-------|------|
| `KEYBOARD_ITEM_CODE` | `KEYBOARD` | `deployment.service.ts` |
| `CRYPTO_GAME_SLUG` | `crypto` | `deployment.service.ts` |
| `KEYBOARD_EQUIP_SLOT` | `3` | `deployment.service.ts` |

## Endpoints Affected

| Method | URL | Change |
|--------|-----|--------|
| `POST` | `/processing-queue` | Now requires equipped keyboard; resolves multiplier from it |

### Error Responses

| Code | Error Code | When |
|------|-----------|------|
| `403` | `KEYBOARD_REQUIRED` | No keyboard equipped in crypto slot 3 |
| `403` | `SLOT_1_LFA_ONLY` | Attempt to equip non-LFA item in slot 1 |

## Data Structures

### Item Seed: KEYBOARD

```json
{
  "itemCode": "KEYBOARD",
  "gameId": "game-4",
  "name": "Keyboard",
  "consumable": false,
  "metadata": {
    "slot": 3,
    "maxLevel": 999,
    "type": "leverage_key"
  }
}
```

## Architecture

```
iOS sends POST /processing-queue
  ↓
deployment.controller → createOrder()
  ↓
resolveKeyboardMultiplier(userId)
  ↓
Query: UserItemEquipment WHERE userId + gameSlug=crypto + slot=3
  ↓
  ├── NOT FOUND → 403 KEYBOARD_REQUIRED
  └── FOUND → powerMultiplier = level + 1
        ↓
      Continue with order creation…
```

## Slot Map

| Slot | Game Module | Item Types | Badge |
|------|-------------|------------|-------|
| 1 | `lfa` | LFA items only | LFA Core |
| 2 | `prompt` | Prompt items | Prompt |
| 3 | `crypto` | **Keyboard** (leverage key) | Crypto |
