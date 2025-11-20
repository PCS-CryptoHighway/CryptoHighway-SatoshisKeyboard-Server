import { Decimal } from '@prisma/client/runtime/library';
import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const FIGHT_ARENA_USD_REWARD = new Decimal(100);

export const FIGHT_ARENA_SORT_CFG: SortFieldConfig[] = [
  { key: 'createdAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const FIGHT_ARENA_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'createdAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];
