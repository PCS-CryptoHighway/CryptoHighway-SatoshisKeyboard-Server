import { OrderSpec, SortFieldConfig } from '../../../utils/keyset-helpers';

export const LEADERBOARD_SCORE_SORT_CFG: SortFieldConfig[] = [
  {
    key: 'score',
    type: 'number',
    allowCursor: true,
    defaultDir: 'desc',
  },
  {
    key: 'updatedAt',
    type: 'date',
    allowCursor: true,
    defaultDir: 'desc',
  },
];

export const LEADERBOARD_SCORE_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'score', dir: 'desc' },
  { key: 'updatedAt', dir: 'desc' },
];
