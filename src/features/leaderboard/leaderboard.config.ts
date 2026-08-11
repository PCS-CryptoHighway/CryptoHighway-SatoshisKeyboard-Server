import { OrderSpec, SortFieldConfig } from '../../utils/keyset-helpers';

export const ACTIVE_LEADERBOARDS = ['minerift', 'fightarena', 'mergefall', 'market', 'lfa'];

export const MINERIFT_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'bestScoreMs', type: 'number', allowCursor: true, defaultDir: 'asc' },
  { key: 'bestScoredAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
  { key: 'bestRankInRoom', type: 'number', allowCursor: true, defaultDir: 'asc' },
];

export const MINERIFT_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'bestScoreMs', dir: 'asc' },
  { key: 'bestScoredAt', dir: 'asc' },
  { key: 'bestRankInRoom', dir: 'asc' },
];

// FightArena → winRate DESC, matches DESC, lastMatchAt ASC
export const FIGHT_ARENA_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'winRate', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'matches', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'lastMatchAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
];

export const FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'winRate', dir: 'desc' },
  { key: 'matches', dir: 'desc' },
  { key: 'lastMatchAt', dir: 'asc' },
];

// Mergefall → bestScore DESC, bestFinishedAt ASC
export const MERGEFALL_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'bestScore', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'bestFinishedAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
];

export const MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'bestScore', dir: 'desc' },
  { key: 'bestFinishedAt', dir: 'asc' },
];

// Market → avgPnlPercent DESC, positionsCount DESC, lastPositionClosedAt ASC
export const MARKET_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'avgPnlPercent', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'positionsCount', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'lastPositionClosedAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
];

export const MARKET_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'avgPnlPercent', dir: 'desc' },
  { key: 'positionsCount', dir: 'desc' },
  { key: 'lastPositionClosedAt', dir: 'asc' },
];

// LFA → bestScore DESC, mr DESC, bestScoredAt ASC
export const LFA_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'bestScore', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'mr', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'bestScoredAt', type: 'date', allowCursor: true, defaultDir: 'asc' },
];

export const LFA_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'bestScore', dir: 'desc' },
  { key: 'mr', dir: 'desc' },
  { key: 'bestScoredAt', dir: 'asc' },
];

/**
 * MIND LEAGUE (TME) → mindScore DESC, userId ASC.
 *
 * İkinci kademe BENZERSİZ bir alandır (`TmeState.userId` @unique) — keyset
 * sayfalaması bu yüzden satır atlayamaz/tekrarlayamaz. Sıralama TEK ve
 * ALL-TIME'dır: TME'de dönem (period) kavramı yoktur, `periodType` token'ı
 * ayıklanıp ATILIR.
 *
 * `ACTIVE_LEADERBOARDS`'a KASITLI OLARAK EKLENMEZ: o liste ödül dağıtım
 * cron'unu besler ve TME hiçbir Gold/P1X/HXP/item vermez (kalıcı yasak).
 */
/**
 * STREAK TAHTASI — `GET /leaderboards/streak`.
 *
 * 2026-08-11: bu slug MIND LEAGUE'e (TmeState) gidiyordu ve TME_ENABLED kapalı
 * olduğu için oyuncu "Streak" seçtiğinde BOŞ bir liste görüyordu. Gerçek streak
 * defteri `/intel/leaderboard/streak` ucunda ayrı yaşıyordu — yani aynı ad
 * altında iki defter vardı ve ana ekran yanlış olanı gösteriyordu.
 *
 * Ölçü CANLI seridir (`currentStreak`), rekor değil: serisi kırılmış rekortmen,
 * serisi yaşayan oyuncunun üstünde duramaz. Eşitlik bozucu longestStreak →
 * userId (deterministik; keyset sayfalama satır atlamaz/tekrarlamaz).
 *
 * ÖDÜLSÜZ: `ACTIVE_LEADERBOARDS`'a KASITLI OLARAK EKLENMEZ — o liste ödül
 * dağıtım cron'unu besler. Streak ödülü ayrı bir karar kalemidir (milestone
 * tasarımı); tahtanın görünür olması ödül dağıtmak anlamına gelmez.
 */
export const STREAK_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'currentStreak', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'longestStreak', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'userId', type: 'string', allowCursor: true, defaultDir: 'asc' },
];

export const STREAK_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'currentStreak', dir: 'desc' },
  { key: 'longestStreak', dir: 'desc' },
  { key: 'userId', dir: 'asc' },
];

export const TME_LEADERBOARD_SORT_CFG: SortFieldConfig[] = [
  { key: 'mindScore', type: 'number', allowCursor: true, defaultDir: 'desc' },
  { key: 'userId', type: 'string', allowCursor: true, defaultDir: 'asc' },
];

export const TME_LEADERBOARD_CURSOR_DEFAULTS: OrderSpec[] = [
  { key: 'mindScore', dir: 'desc' },
  { key: 'userId', dir: 'asc' },
];
