import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const STORE_SALE_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const STORE_SALE_CURSOR_DEFAULTS: OrderSpec[] = [{ key: 'id', dir: 'desc' }];
