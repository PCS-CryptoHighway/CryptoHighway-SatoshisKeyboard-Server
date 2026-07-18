export interface LeaderboardListView {
  id: string;
  name: string | null;
  username: string;
  avatarUrl: string;
  score: string;
  /// Sergi sahnesi (Ryu Etkisi B5) — sahip olunan kimlik hatları
  /// ('bushido' | 'tempest'). SATIR KOZMETİĞİ: skor/sıralamaya asla
  /// etki etmez (guardrail #4). Yalnız LFA leaderboard'unda doldurulur.
  identityBadges?: string[];
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string;
  score: string;
}
