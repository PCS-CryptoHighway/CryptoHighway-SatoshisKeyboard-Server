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
  /// FAZ-5 VIP satır kozmetiği — frame/renk. SKORA/SIRALAMAYA ASLA ETKİ ETMEZ
  /// (guardrail: pay-to-win yok; ayrı sayfa-boyutlu sorgu, VIP_ENABLED global).
  vipTier?: number;
  vipFrameMotif?: string | null;
  vipColor?: string | null;
  /// Community Order Crest sayısı (kazanılan zafer onuru). Satır kozmetiği;
  /// skora/sıralamaya asla etki etmez (ORDERS_ENABLED global).
  orderCrests?: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string;
  score: string;
}
