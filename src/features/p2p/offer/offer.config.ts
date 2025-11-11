import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const P2POFFER_SORT_CFG: SortFieldConfig[] = [
  { key: 'unitPrice', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const P2POFFER_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'unitPrice', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];
