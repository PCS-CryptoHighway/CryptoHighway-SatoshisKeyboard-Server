export interface LeaderboardListView {
  id: string;
  name: string | null;
  username: string;
  avatarUrl: string;
  score: string;
  /// Sergi sahnesi (Ryu Etkisi B5) — sahip olunan kimlik hatları
  /// ('bushido' | 'tempest' | 'tetsu'). SATIR KOZMETİĞİ: skor/sıralamaya
  /// asla etki etmez (guardrail #4). Yalnız LFA leaderboard'unda doldurulur.
  identityBadges?: string[];
  /// Dalga 5 — kazanılmış set unvanı (STILL HAND / STORMBORN / UNBROKEN):
  /// hattın 5 parçasının TAMAMINA sahip kullanıcıda döner; birden fazla
  /// tam set varsa kanonik sıra (bushido > tempest > tetsu). Kozmetik.
  identityTitle?: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string;
  score: string;
}
