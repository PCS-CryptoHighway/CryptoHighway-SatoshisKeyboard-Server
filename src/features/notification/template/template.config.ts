import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const NOTIFICATION_TEMPLATE_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const NOTIFICATION_TEMPLATE_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];

export const NOTIFICATION_VARIANT_TEMPLATE_SORT_CFG: SortFieldConfig[] = [
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const NOTIFICATION_VARIANT_TEMPLATE_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'id', dir: 'desc' },
];
