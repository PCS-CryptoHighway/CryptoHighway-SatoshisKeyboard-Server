# Feature: LFA (Laser Focus. AGAIN.)

## Overview
LFA is a 24/7 real-time, combo-based focus game powered entirely by a WebSocket state machine. Players tap to generate biological APS (Actions Per Second), accumulate combo, spend combo on Ultimate for P1X rewards, and enter Omegatsu boss phases for Score + Drop opportunities. The system is anti-cheat enforced and uses BigInt arithmetic for infinite scaling.

## Configuration
Key settings from `lfa.config.ts`:
- `DECAY_WINDOW_MS`: 1900ms — combo decays -1 every 1.9s without input
- `OMEGATSU_PHASE_MS`: 3700ms — boss phase duration
- `DROP_BONUS_SCALAR`: 0.000001 — +0.0001% drop bonus per combo
- `BASE_DROP_RATES`: Primal 0.00009%, Ancient 0.0009%, Paragon 0.0099%, Normal 0.0999%, Basic 1%

## Core Mechanics (Actions)
| Action | APS | Combo | Damage | Special |
|--------|-----|-------|--------|---------|
| Normal | +1 | +1 (10x in Omega) | 1 | Mid Tap |
| Dash | +3 | +3 (30x in Omega) | 3 | Swipe |
| Onegetsu | +1 | +10 | 10 | Costs 1M P1X |
| Ultimate | +1 | ALL consumed → 2 left | 2 | Earns consumed_combo × 1 P1X |
| Omegatsu | +1 | — | — | 3.7s Boss Phase |
| Passive | +1 | +1 (10x in Omega) | 1 | Triggered by 3x Dash streak |

## Endpoints (WebSocket)
- `lfa:action` → `{ action: "Normal"|"Dash"|"Onegetsu"|"Ultimate"|"Omegatsu"|"Passive", timestamp: number }`
- `lfa:state_update` ← `{ rawCombo, displayCombo, rawScore, displayScore, isOmegatsuActive, isOmegatsuTriggered, p1xEarned }`
- `lfa:omegatsu_result` ← `{ score, displayScore, peakAPS, dropTier, drop: { itemName, itemCode, imageUrl, level, tierDisplay } }`
- `lfa:action_rejected` ← `{ reason: "INSUFFICIENT_P1X_FOR_ONEGETSU" }`

## Data Structures
### Redis State (`lfa:state:{userId}`)
- `combo`: BigInt string — current combo count
- `score`: BigInt string — Omegatsu biological APS score
- `last_damage_ts`: timestamp — decay reference
- `omegatsu_end_ts`: timestamp ("0" if inactive)
- `peak_aps`: peak APS during current Omegatsu
- `consumed_combo`: combo burned by last Ultimate
- `dash_streak`: consecutive Dash count for Passive trigger
- `aps_history`: JSON array of timestamps for rolling APS
- `flatline_streak`: anti-cheat macro detection counter
- `last_aps`: previous APS value for variance detection

## Async Architecture (Crucial)

### 1. Decay Engine
- **Queue Name:** N/A (uses `setInterval` at 500ms)
- **Trigger:** Every 500ms, sweeps all `ws:online_users`
- **Worker:** `src/workers/lfa-decay.worker.ts`
- **Process:** Checks if 1900ms elapsed since last damage. If so, atomically decrements combo by 1 using WATCH/MULTI. Advances `last_damage_ts` by exactly 1900ms to maintain ruthless cadence.

### 2. Drop Waterfall
- **Trigger:** Omegatsu ends (setTimeout after 3700ms)
- **Worker:** `src/features/lfa/lfa.socket.ts` (inline)
- **Process:** Calculates drop tier via RNG waterfall, resolves to actual item via `lfa.drop.ts`, grants to user, sends `lfa:omegatsu_result`.

### 3. Leaderboard Reward Distribution ⚡
- **Trigger:** Cron schedules (Daily 00:00, Weekly Monday 00:00, Monthly 1st 00:00 UTC)
- **Worker:** `src/workers/lfa-leaderboard-reward.worker.ts`
- **Process:** Reads lexicographic leaderboard from Redis. Top 100 get items based on rank tier. Leaderboard then reset.

## Item Integration
- Equipped items query: `UserItemEquipment` where `gameSlug: 'lfa'`
- `ITM_014 Multiplier`: Adds `comboDamageBonus` equal to item's internal level (e.g. Primal +0 = +11010 combo per tap)
- APS is NEVER affected by items — only combo/damage

## P1X Economy
- **Onegetsu Cost:** 1,000,000 P1X withdrawn from ACTIVITY pool per activation
- **Ultimate Reward:** consumed_combo × 1 P1X deposited to ACTIVITY pool instantly
- Both transactions are logged via `MemoryCoreTransaction`

## Anti-Cheat
- APS flatline detection: >200 consecutive identical APS values → flagged
- Biological limit: >35 APS → flagged
- Flagged users stored in `lfa:flagged_users` Redis set
