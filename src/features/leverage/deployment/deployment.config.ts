import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const ORDER_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const ORDER_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];
