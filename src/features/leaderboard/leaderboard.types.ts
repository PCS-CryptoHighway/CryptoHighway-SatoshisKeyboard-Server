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

/**
 * F25.6 — ÜSTÜNDEKİ İNSAN. Liste zarfına yalnız İLK sayfada ve KİMLİKLİ çağrıda
 * eklenir: oyuncunun kendi sırası/skoru ve hemen üstündeki GERÇEK oyuncu +
 * aradaki fark (çiğ tık — `scoreBN += 1n` kanonu, çarpan yok).
 * `above: null` ⇒ oyuncu 1. sırada. Zarfta `me` yoksa/`null` ise oyuncu bu
 * dönem tahtada değil — istemci satır ÇİZMEZ (uydurma sayı yasak).
 */
export interface SiraDurumu {
  rank: number;
  score: number;
  /**
   * İÇ-A4 (2026-09-04) — yalnız MARKET tahtasında: skor Decimal'dır
   * (`avgPnlPercent`, ölçek 4). `score` yuvarlanmadan sayıya çevrilir; bu alan
   * listenin `score` metniyle BİREBİR aynı dizedir — iki yüzey iki sayı
   * anlatamaz. LFA/streak/mindleague'de gönderilmez (LFA Int sözleşmesi aynen).
   */
  scoreText?: string;
  above: {
    username: string;
    name: string | null;
    avatarUrl: string;
    score: number;
    /** `above.score − score`; 0 ⇒ eşit tık, üstteki tie-break ile önde. */
    gap: number;
    identityTitle?: string;
    /**
     * F25.8 — RAKİP: bu hafta (WEEKLY dönem penceresi) kaç GÜNLÜK dönemde bu
     * kişi önümdeydi, bugün dahil. Mevcut `LfaLeaderboard` satırlarından
     * türetilir — yeni tablo yok, uydurma yok. ≥2 ⇒ oyun onu ADLANDIRIR.
     */
    rivalDays: number;
  } | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarUrl: string;
  score: string;
}
