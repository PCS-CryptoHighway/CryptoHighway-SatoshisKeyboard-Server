import z from 'zod';
import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const POSITION_SORT_CFG: SortFieldConfig[] = [
  { key: 'openedAt', type: 'date', allowCursor: true, defaultDir: 'desc' },
  { key: 'id', type: 'uuid', allowCursor: true, defaultDir: 'desc', forceTieBreaker: true },
];

export const POSITION_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'openedAt', dir: 'desc' },
  { key: 'id', dir: 'desc' },
];
