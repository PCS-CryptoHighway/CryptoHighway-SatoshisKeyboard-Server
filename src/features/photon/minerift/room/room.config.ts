import { Decimal } from '@prisma/client/runtime/library';
import { OrderSpec, SortFieldConfig } from '../../../../utils/keyset-helpers';

export const ROOM_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const ROOM_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];

export const TIER_BASE_REWARD_USD: Record<'TIER_1' | 'TIER_2' | 'TIER_3', Decimal> = {
  TIER_1: new Decimal(1), // örnek
  TIER_2: new Decimal(2),
  TIER_3: new Decimal(5),
};
