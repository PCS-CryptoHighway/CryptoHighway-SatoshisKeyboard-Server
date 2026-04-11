import { OrderSpec, SortFieldConfig } from '../../utils/keyset-helpers';

export const MEMORY_CORE_USD_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'p1xBalance', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const MEMORY_CORE_USD_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'p1xBalance', dir: 'desc' },
  { key: 'createdAt', dir: 'desc' },
];
