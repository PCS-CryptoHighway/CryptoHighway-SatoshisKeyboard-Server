import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const CARAVAN_ROTATION_CURRENT_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'string', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const CARAVAN_ROTATION_CURRENT_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];
