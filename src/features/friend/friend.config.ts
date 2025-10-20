import { OrderSpec, SortFieldConfig } from '../../utils/keyset-helpers';

export const FRIEND_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
];

export const FRIEND_CURSOR_DEFAULTS: OrderSpec[] = [{ key: 'createdAt', dir: 'desc' }];
