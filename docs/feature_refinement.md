# Feature: Item Refinement (Reforged)

## Overview

Allows users to upgrade items ("+ basma") to increase their stats/value. This system ("Reforged") introduces item levels (e.g., +1, +2... +10, Paragon).

**Key Mechanics:**

- **Stacking:** Items stack by ID AND Level. `Sword +0` and `Sword +1` are different stacks.
- **Materials:** Refinement requires a duplicate item of the same level OR a special "Copy Item" (Scroll).
- **Consumable:** The material item is consumed (burned) regardless of success/failure.
- **Safety:** The main item attempting the upgrade is SAFE on failure. Only the material is lost.
- **Paragon:** Levels beyond +10 are considered Paragon levels with fixed success rates.

## Configuration

See `src/features/refinement/refinement.config.ts`.

- **Standard Levels (0-10):**
  - Dynamic success rates (100% -> 10%).
  - Costs vary between Gold and USD.
- **Paragon Levels (11+):**
  - Fixed Success Rate: 33%.
  - Fixed Cost: USD.
  - Copy Items are NOT allowed.

## Endpoints

| Method | Endpoint             | Description                                      | Auth? |
| :----- | :------------------- | :----------------------------------------------- | :---- |
| POST   | `/refinement/refine` | Attempt to refine an item using material or copy | Yes   |

### POST `/refinement/refine`

**Payload:**

```json
{
  "userItemId": "uuid-of-target-item",
  "useCopyItem": false,
  "copyItemUserItemId": "uuid-of-copy-scroll" // Required if useCopyItem is true
}
```

**Response (Success):**

```json
{
  "status": "success",
  "data": {
    "success": true,
    "newLevel": 1,
    "consumedMaterials": ["uuid-of-burnt-material"],
    "costPaid": { "currency": "GOLD", "amount": 100 },
    "message": "Refinement Successful",
    "isParagon": false
  }
}
```

## Data Structures

### UserItem Update

The `UserItem` table has been updated with a `level` field.
Constraint: `@@unique([userId, itemId, level])`

## Async Architecture

Currently synchronous. No background jobs defined yet.
