/**
 * Subscription Tier Grant Config — LFA Launch Economy Spec (plan §10.5 + §19.7).
 *
 * 4 tier (Basic/Premium/Pro/Ultimate) × 2 grant tipi (first-grant + monthly) +
 * Starter Pack one-time. Her satır `TierGrantContent` şeması ile serbest piyasa
 * içerik paketi tanımlar. Kullanıcı oyun ekonomisini live repo'da bu config'ten
 * tune eder; PR review + type-check otomatik.
 *
 * "Dönüştür, silme" prensibi: Early adopter welcome set (3.000 GOLD + 3 master)
 * bu tablodan BAĞIMSIZ — eski davranış korunur. Bu tablo tier purchase'larını
 * yönetir; early-adopter legacy additive hediye olarak kalır.
 *
 * Level encoding:
 *   0       = Standard +0
 *   10      = Paragon +0   (10..1009 = Paragon +0..+999)
 *   1010    = Ancient +0   (1010..11009 = Ancient +0..+9999)
 *   11010   = Primal Ancient
 */

export interface GrantItemLine {
  /** Seed'den bilinen itemCode (schema.prisma Item.itemCode unique). */
  itemCode: string;
  /** Level encoding (yukarı). */
  level: number;
  quantity: number;
}

export interface TierGrantContent {
  /** MemoryCore.p1xBalance'a eklenecek P1X miktarı (Decimal string). "0" = no-op. */
  p1x: string;
  /** "GOLD" itemCode'lu UserItem quantity'sine eklenecek. 0 = no-op. */
  gold: number;
  /** REFINEMENT_BOOST_SCROLL quantity. */
  boostScrolls: number;
  /** REFINEMENT_COPY_SCROLL quantity. */
  copyScrolls: number;
  /** Equipment grant'ları. Empty array = no-op. */
  equipment: GrantItemLine[];
  /** Master item grant'ları (APS_MASTER, OMEGATSU_MASTER, FIRE_MASTER, ATACK_MASTER, ULTIMATE_MASTER). */
  masters: GrantItemLine[];
}

export interface TierGrantBundle {
  firstGrant: TierGrantContent;
  monthly: TierGrantContent;
}

/**
 * Tüm equipment itemCode'ları — "all equipment" formüllerinde kullanılır.
 * Launch'ta non-master, non-function equipment: ITM_001..ITM_015 arası seride.
 * Function-carrying (Keyboard, Refine, Momentum, Prism, Critical, AttackMaster)
 * ayrıca ekleniyor — Pro+ tier'lar Paragon seviyesinde alır.
 */
export const ALL_BASE_EQUIPMENT_CODES = [
  'ITM_001',
  'ITM_002',
  'ITM_003',
  'ITM_004',
  'ITM_005',
  'ITM_006',
  'ITM_007',
  'ITM_008',
  'ITM_009',
  'ITM_010',
  'ITM_011',
  'ITM_013',
  'ITM_015',
] as const;

export const ALL_FUNCTION_EQUIPMENT_CODES = [
  'REFINE_MASTER',
  'KEYBOARD',
  'MOMENTUM_LENS',
  'PRISM_REFRACTOR',
  'CRITICAL_OVERDRIVE',
  'ATACK_MASTER',
] as const;

export const ALL_MASTER_CODES = [
  'APS_MASTER',
  'OMEGATSU_MASTER',
  'FIRE_MASTER',
  'ULTIMATE_MASTER',
] as const;

// Helper — tek seviye, tek adet ile tüm listeyi GrantItemLine'a çevirir.
function bundle(codes: readonly string[], level: number, quantity: number): GrantItemLine[] {
  return codes.map(itemCode => ({ itemCode, level, quantity }));
}

/**
 * Tier grant tablosu — plan §19.7.
 *
 * Kullanıcı onay: 2026-04-23 "ornek iyi MONEY IN" → Basic first-grant ve
 * Ultimate first-grant örnek satırları baseline; diğer 7 satır linear/geometric
 * extrapolation + free-market oyun ekonomisi mantığı. Revize: bu config dosyası.
 *
 * P1X compliance kuralı (2026-04-25 user kararı):
 *   P1X PARAYLA SATIN ALINAMAZ. Sadece LFA biological click/Omegatsu ile kazanılır.
 *   Tüm subscription grant satırları ve Starter Pack p1x='0'. Apple compliance:
 *   "P1X is earned exclusively through gameplay (LFA combo loops). It cannot be
 *   purchased with real money." (PurchaseScreen.swift mevcut copy birebir).
 *   Subs/Gold/Items/Scrolls satılır; P1X ASLA.
 *
 * Ekonomi özeti:
 *   - Basic     → entry-level: forge scroll + Standard equipment
 *   - Premium   → orta seviye: tüm Standard equipment + monthly forge tempo
 *   - Pro       → ciddi oyuncu: Paragon equipment + 2 master
 *   - Ultimate  → endgame: Paragon tüm envanter + tüm master'lar (Gold + Items)
 *   - Starter   → IAP bir kerelik boost; Basic first'ün minik versiyonu
 */
export const TIER_GRANTS: Record<1 | 2 | 3 | 4, TierGrantBundle> = {
  // Tier 1 — Basic Monthly ($0.99 equivalent)
  1: {
    firstGrant: {
      p1x: '0', // Yeni user default 3.000 P1X ile başlar — üstüne ekleme yok
      gold: 1_000,
      boostScrolls: 3,
      copyScrolls: 3,
      equipment: [{ itemCode: 'ITM_001', level: 0, quantity: 1 }],
      masters: [],
    },
    monthly: {
      p1x: '0',
      gold: 200,
      boostScrolls: 2,
      copyScrolls: 1,
      equipment: [],
      masters: [],
    },
  },

  // Tier 2 — Premium Monthly ($1.99)
  2: {
    firstGrant: {
      p1x: '0', // Compliance: P1X paraya satın alınamaz, sadece gameplay
      gold: 10_000,
      boostScrolls: 10,
      copyScrolls: 5,
      equipment: bundle(ALL_BASE_EQUIPMENT_CODES, 0, 1),
      masters: [{ itemCode: 'APS_MASTER', level: 0, quantity: 1 }],
    },
    monthly: {
      p1x: '0',
      gold: 2_000,
      boostScrolls: 5,
      copyScrolls: 3,
      equipment: bundle(ALL_BASE_EQUIPMENT_CODES, 0, 1),
      masters: [],
    },
  },

  // Tier 3 — Pro Monthly ($8.99)
  3: {
    firstGrant: {
      p1x: '0',
      gold: 100_000,
      boostScrolls: 15,
      copyScrolls: 8,
      equipment: [
        ...bundle(ALL_BASE_EQUIPMENT_CODES, 10, 1), // Paragon +0
        ...bundle(ALL_FUNCTION_EQUIPMENT_CODES, 10, 1),
      ],
      masters: [
        { itemCode: 'APS_MASTER', level: 10, quantity: 1 },
        { itemCode: 'OMEGATSU_MASTER', level: 10, quantity: 1 },
      ],
    },
    monthly: {
      p1x: '0',
      gold: 10_000,
      boostScrolls: 8,
      copyScrolls: 5,
      equipment: bundle(ALL_BASE_EQUIPMENT_CODES, 0, 1),
      masters: [{ itemCode: 'APS_MASTER', level: 0, quantity: 1 }],
    },
  },

  // Tier 4 — Ultimate Monthly ($44.99)
  4: {
    firstGrant: {
      p1x: '0',
      gold: 10_000_000,
      boostScrolls: 20,
      copyScrolls: 10,
      equipment: [
        ...bundle(ALL_BASE_EQUIPMENT_CODES, 10, 1),
        ...bundle(ALL_FUNCTION_EQUIPMENT_CODES, 10, 1),
      ],
      masters: [
        { itemCode: 'APS_MASTER', level: 10, quantity: 1 },
        { itemCode: 'FIRE_MASTER', level: 10, quantity: 1 },
        { itemCode: 'OMEGATSU_MASTER', level: 10, quantity: 1 },
        { itemCode: 'ULTIMATE_MASTER', level: 10, quantity: 1 },
      ],
    },
    monthly: {
      p1x: '0',
      gold: 1_000_000,
      boostScrolls: 15,
      copyScrolls: 10,
      equipment: [
        ...bundle(ALL_BASE_EQUIPMENT_CODES, 10, 1),
        ...bundle(ALL_FUNCTION_EQUIPMENT_CODES, 10, 1),
      ],
      masters: [
        { itemCode: 'APS_MASTER', level: 10, quantity: 1 },
        { itemCode: 'FIRE_MASTER', level: 10, quantity: 1 },
      ],
    },
  },
};

/**
 * Starter Pack (non-consumable IAP, com.cryptohighway.pack.starter).
 * One-time purchase — ayrı bir ürün, subscription tier'larıyla çakışmaz.
 */
export const STARTER_PACK_GRANT: TierGrantContent = {
  p1x: '0', // Default 3.000 üzerine ek yok
  gold: 100,
  boostScrolls: 3,
  copyScrolls: 3,
  equipment: [{ itemCode: 'ITM_001', level: 0, quantity: 1 }],
  masters: [],
};
