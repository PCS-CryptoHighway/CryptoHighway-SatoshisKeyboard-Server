import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const MARKET_TRADE_SORT_CFG: SortFieldConfig[] = [
  { key: 'executedAt', type: 'date', defaultDir: 'desc', allowCursor: true },
  { key: 'id', type: 'string', defaultDir: 'asc', allowCursor: true, forceTieBreaker: true },
];

export const MARKET_TRADE_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'executedAt', dir: 'desc' },
  { key: 'id', dir: 'asc' },
];
