/**
 * LFA Badge Blueprint — Diablo 3 Kanai's Cube Mekaniği
 *
 * Belirli bir item set'i equipped olunca badge otomatik aktifleşir.
 * Badge, ilgili item'in Paragon seviyesindeki gücünü pasif olarak verir.
 */

export interface BadgeSetDefinition {
  /** Bu set'in benzersiz kimliği */
  setId: string;
  /** Set'i tamamlamak için gerekli item kodları (hepsi equipped olmalı) */
  requiredItemCodes: string[];
  /** Set tamamlanınca otomatik aktifleşen badge */
  badge: BadgeDefinition;
}

export interface BadgeDefinition {
  /** Badge'in referans aldığı item kodu */
  itemCode: string;
  /** Badge'in verdiği paragon seviyesi (stat hesaplamada kullanılır) */
  paragonLevel: number;
  /** Badge görüntüleme ismi */
  displayName: string;
  /** Badge açıklaması */
  description: string;
}

/**
 * Tüm set tanımları.
 * Şu an tek bir set var; ileride yeni set'ler buraya eklenir.
 */
export const BADGE_SETS: BadgeSetDefinition[] = [
  {
    setId: 'LFA_CORE_SET',
    requiredItemCodes: ['FIRE_MASTER', 'APS_MASTER', 'OMEGATSU_MASTER'],
    badge: {
      itemCode: 'ULTIMATE_MASTER',
      paragonLevel: 1000,
      displayName: 'Ultimate Master Badge',
      description:
        'Equip all 3 core LFA items to unlock this badge. Grants ULTIMATE_MASTER passive at Paragon 1000 level.',
    },
  },
];
