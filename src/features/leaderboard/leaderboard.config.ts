import { OrderSpec, SortFieldConfig } from '../../utils/keyset-helpers';

export const ACTIVE_LEADERBOARDS = ['minerift', 'fightarena', 'mergefall', 'market', 'lfa'];

export const MINERIFT_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'bestScoreMs', type: 'number', allowCursor: true, defaultDir: 'asc' },
  { key: 'bestScoredAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
  { key: 'bestRankInRoom', type: 'number', allowCursor: true, defaultDir: 'asc' },
];

export const MINERIFT_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'bestScoreMs', dir: 'asc' },
  { key: 'bestScoredAt', dir: 'asc' },
  { key: 'bestRankInRoom', dir: 'asc' },
];

// FightArena → winRate DESC, matches DESC, lastMatchAt ASC
export const FIGHT_ARENA_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'winRate', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'matches', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'lastMatchAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
];

export const FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'winRate', dir: 'desc' },
  { key: 'matches', dir: 'desc' },
  { key: 'lastMatchAt', dir: 'asc' },
];

// Mergefall → bestScore DESC, bestFinishedAt ASC
export const MERGEFALL_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'bestScore', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'bestFinishedAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
];

export const MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'bestScore', dir: 'desc' },
  { key: 'bestFinishedAt', dir: 'asc' },
];

// Market → avgPnlPercent DESC, positionsCount DESC, lastPositionClosedAt ASC
export const MARKET_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'avgPnlPercent', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'positionsCount', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'lastPositionClosedAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
];

export const MARKET_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'avgPnlPercent', dir: 'desc' },
  { key: 'positionsCount', dir: 'desc' },
  { key: 'lastPositionClosedAt', dir: 'asc' },
];

// LFA → bestScore DESC, mr DESC, bestScoredAt ASC
export const LFA_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'bestScore', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'mr', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'bestScoredAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
];

export const LFA_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'bestScore', dir: 'desc' },
  { key: 'mr', dir: 'desc' },
  { key: 'bestScoredAt', dir: 'asc' },
];
