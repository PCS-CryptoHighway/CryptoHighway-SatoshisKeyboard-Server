import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const CARAVAN_TOPUP_SORT_CFG: SortFieldConfig[] = [
  { key: 'StoreProduct.fiatAmount', type: 'string', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const CARAVAN_TOPUP_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'StoreProduct.fiatAmount', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];
