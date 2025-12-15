import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const CARAVAN_TOPUP_SORT_CFG: SortFieldConfig[] = [
  { key: 'amount', type: 'string', allowCursor: true, defaultDir: 'asc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const CARAVAN_TOPUP_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'amount', dir: 'asc' },
  { key: 'id', dir: 'desc' },
];
