/**
 * Badge durumu API yanıtı — frontend'e gönderilecek veri.
 */
export interface BadgeStatusView {
  /** Set tamamlandı mı? */
  setComplete: boolean;
  /**
   * KİLİDİN SAYACI — takılı eşya sayısı.
   *
   * 🔴 2026-09-11 ölçümü (sessiz kayıp): bu alan yanıtta YOKTU ama iOS
   * `LFABadge.swift` onu `let equippedCount: Int` (opsiyonel DEĞİL) diye
   * bekliyordu. Swift `JSONDecoder` eksik anahtarda `keyNotFound` atar ve
   * hatayı TEK ALANA değil TÜM yanıta yayar; `LFAViewModel.fetchBadgeStatus`
   * ise hatayı `if case .failure = completion` dalında sessizce yutuyordu.
   * Sonuç: `badgeStatus` hep `nil`, `LFABadgeSection` HİÇBİR ŞEY çizmiyordu —
   * yani kilidin X/Y çubuğu kodda VARDI, ekranda YOKTU. Kilit gizlenemez.
   */
  equippedCount: number;
  /**
   * Kilidin EŞİĞİ — `v3-badge/badge.service.ts REQUIRED_ITEMS` (tek kaynak).
   * İstemci "/3" yazmasın diye gönderilir: kopyalanan eşik, iki defterin
   * sessizce ayrıştığı yerdir.
   */
  requiredCount: number;
  /** Set'teki item'ların durumu */
  setItems: SetItemStatus[];
  /** Aktif badge (set tamamlanmamışsa null) */
  activeBadge: ActiveBadgeView | null;
}

export interface SetItemStatus {
  itemCode: string;
  /** Kullanıcı bu item'ı equipped mı? */
  equipped: boolean;
}

export interface ActiveBadgeView {
  setId: string;
  itemCode: string;
  displayName: string;
  description: string;
  /** Badge'in sağladığı pasif efektler */
  passives: Record<string, number>;
  /**
   * KARAR 67 (2026-10-07): pasifin ÇALIŞTIĞI seviye = sahip olunan en yüksek
   * kopyanın seviyesi (paragon değil). Kopya yoksa `null` ve `passiveState`
   * `DORMANT` (pasif uyur: seçim durur, etki 0; edinilince uyanır).
   */
  passiveLevel: number | null;
  passiveState: 'ACTIVE' | 'DORMANT';
}
