import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const P2PTRADE_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const P2PTRADE_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'id', dir: 'desc' },
  { key: 'createdAt', dir: 'desc' },
];
