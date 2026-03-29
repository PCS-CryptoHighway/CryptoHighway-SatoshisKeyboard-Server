/**
 * Badge durumu API yanıtı — frontend'e gönderilecek veri.
 */
export interface BadgeStatusView {
  /** Set tamamlandı mı? */
  setComplete: boolean;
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
}
