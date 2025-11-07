import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const USER_NOTIFICATION_SORT_CFG: SortFieldConfig[] = [
  { key: 'sentAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const USER_NOTIFICATION_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'sentAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];
