import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const NOTIFICATION_DELIVERY_SORT_CFG: SortFieldConfig[] = [
  {
    key: 'sentAt',
    type: 'date',
    allowCursor: true,
    defaultDir: 'desc',
  },
  {
    key: 'createdAt',
    type: 'date',
    allowCursor: true,
    defaultDir: 'desc',
  },
  {
    key: 'id',
    type: 'string',
    allowCursor: true,
    defaultDir: 'desc',
  },
];
export const NOTIFICATION_DELIVERY_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'sentAt', dir: 'desc' },
  { key: 'createdAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];
