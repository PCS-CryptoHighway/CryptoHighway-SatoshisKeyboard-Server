import { OrderSpec, SortFieldConfig } from '../../utils/keyset-helpers';

export const WALLET_USD_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'usdBalance', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const WALLET_USD_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'usdBalance', dir: 'desc' },
  { key: 'createdAt', dir: 'desc' },
];
