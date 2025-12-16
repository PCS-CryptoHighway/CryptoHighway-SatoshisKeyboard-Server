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
