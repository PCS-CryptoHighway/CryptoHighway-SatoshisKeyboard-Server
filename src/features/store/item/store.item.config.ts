import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const STORE_ITEM_SORT_CFG: SortFieldConfig[] = [
  { key: 'price', type: 'number', allowCursor: true, defaultDir: 'asc' },
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const STORE_ITEM_CURSOR_DEFAULTS: OrderSpec[] = [{ key: 'id', dir: 'asc' }];
