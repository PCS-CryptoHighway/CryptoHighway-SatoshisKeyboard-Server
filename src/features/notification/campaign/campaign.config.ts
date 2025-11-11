import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const NOTIFICATION_CAMPAIGN_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const NOTIFICATION_CAMPAIGN_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];

export const NOTIFICATION_CAMPAIGN_RUN_SORT_CFG: SortFieldConfig[] = [
  { key: 'plannedAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const NOTIFICATION_CAMPAIGN_RUN_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'plannedAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];
