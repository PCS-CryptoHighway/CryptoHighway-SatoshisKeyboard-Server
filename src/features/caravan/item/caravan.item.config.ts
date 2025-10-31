import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const CARAVAN_ITEM_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'string', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const CARAVAN_ITEM_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];
