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

/**
 * 🆕 F25.9 — KAPANIŞ MÜHRÜ. Kapanmış bir dönemdeki sıra + skor + mühür anı.
 * `sealedAt` = o dönemin ödül dağıtım defteri satırı (`LeaderboardRewardDistribution`,
 * COMPLETED*) `processedAt`ı — mühür SUNUCUDAN gelir; istemci tarih basamaz.
 * `null` ⇒ dönem kapandı ama dağıtım kaydı yok (henüz mühürlenmedi / boş tahta).
 */
export interface SealedRankEntry {
  periodType: string;
  periodStart: string;
  rank: number;
  score: string;
  sealedAt: string | null;
}

export interface UserLeaderboardStatistics {
  daily: PeriodBestRanks;
  weekly: PeriodBestRanks;
  monthly: PeriodBestRanks;
  allTime: AllTimeRankInfo;
  /** F25.9 — yalnız LFA: son kapanan dönemler, yeniden eskiye (en çok 12). */
  sealed?: SealedRankEntry[];
}
