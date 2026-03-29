# Feature: LFA Badge System

## Overview

The LFA Badge system implements a Diablo 3 Kanai's Cube-style mechanic. When a user equips all 3 required items for LFA (`gameSlug: 'lfa'`), a badge automatically activates, granting a passive power equivalent to the badge item at Paragon 1000 level.

## Configuration

Defined in `src/features/lfa/badge/badge.blueprint.ts`:

- **Set:** `ITM_104` + `CPS_MASTER` + `MUGETSU_MASTER`
- **Badge:** `ULTIMATE_MASTER` at Paragon 1000 (usdMultiplier = 1060x)

## Endpoints

| Method | URL          | Description                                     |
| ------ | ------------ | ----------------------------------------------- |
| GET    | `/lfa/badge` | Badge durumu: equipped set items + aktif pasifler |
| GET    | `/lfa/debug` | Debug: wallet, items, badge, stats, blueprints    |

## Data Structures

### BadgeStatusView

```typescript
interface BadgeStatusView {
  setComplete: boolean;
  setItems: { itemCode: string; equipped: boolean }[];
  activeBadge: ActiveBadgeView | null;
}
```

### ActiveBadgeView

```typescript
interface ActiveBadgeView {
  setId: string;
  itemCode: string;
  displayName: string;
  description: string;
  passives: Record<string, number>; // e.g. { usdMultiplier: 1060 }
}
```

## Async Architecture

No async/queue processing. Badge is calculated at runtime from equipped items.

## Integration Points

- **`claimLfa()`** — Badge `usdMultiplier` is added on top of equipped item multiplier.
- **`getShowcase()`** — Returns badge status as slot 1 data.
