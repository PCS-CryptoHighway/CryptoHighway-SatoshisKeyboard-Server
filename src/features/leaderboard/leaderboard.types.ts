export interface LeaderboardListView {
  id: string;
  username: string;
  avatarUrl: string;
  score: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string;
  score: string;
}

export interface UserPastRankEntry {
  periodStart: string;
  rank: number;
  score: string;
}

export interface PeriodBestRanks {
  periodType: string;
  bestRanks: UserPastRankEntry[];
}

export interface AllTimeRankInfo {
  periodType: 'ALL_TIME';
  rank: number | null;
  score: string | null;
}

export interface UserLeaderboardSummary {
  daily: PeriodBestRanks;
  weekly: PeriodBestRanks;
  monthly: PeriodBestRanks;
  allTime: AllTimeRankInfo;
}
