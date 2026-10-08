/**
 * LFA Badge Blueprint — Diablo 3 Kanai's Cube Mekaniği
 *
 * Herhangi 3 LFA eşyası kuşanılınca badge aktifleşir (canlı kural
 * `v3-badge/badge.service.ts REQUIRED_ITEMS`; aşağıdaki `BADGE_SETS` üçlüsü
 * çalışma zamanında okunmaz). KARAR 67 (2026-10-07): pasif yalnız oyuncunun
 * SAHİP OLDUĞU bir eşyadan seçilir ve o eşyanın sahip olunan en yüksek
 * kopyasının seviyesinde çalışır; paragon rozetin rütbesi ve çerçevesidir,
 * eşya seviyesi yerine geçmez. Kopya yoksa pasif uyur (silinmez).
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
        'Equip any 3 LFA items to unlock this badge; Paragon 1000 is its rank and frame. The passive comes only from an item you own and runs at your highest owned copy\'s level (no copy: it sleeps). ULTIMATE_MASTER pays its bonus as Gold, up to 1,000 Gold a day.',
    },
  },
];
