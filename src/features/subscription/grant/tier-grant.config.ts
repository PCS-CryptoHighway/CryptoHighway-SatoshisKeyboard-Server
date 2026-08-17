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
  /**
   * 🔴 TİP-SEVİYESİ KAPI (2026-08-17): `'0'` LİTERAL tipi — `string` DEĞİL.
   *
   * NEDEN: *"P1X is never sold"* bu oyunun en çok tekrarladığı kamu iddiası —
   * en az BEŞ oyuncu yüzeyinde yazılı (`start_description` · `currency.rule.*`
   * · `currency.p1x.desc` · `carousel.trust.body` · Wallet satırı) VE Apple
   * inceleme notunda taahhüt: *"P1X is earned exclusively through gameplay
   * (LFA combo loops). It cannot be purchased."*
   *
   * AMA 2026-08-17'de ölçüldü: o iddiayı koruyan hiçbir KAPI yoktu.
   * `applyGrantContent` (`subscription-grant.service.ts:147-158`) P1X vermeye
   * TAM YETKİLİ; koruma yalnızca sekiz satırın `'0'` yazılı olmasıydı —
   * yani bir YORUM ve bir veri disiplini. Hiçbir test de çivilemiyordu.
   * Bir satır yanlışlıkla `'1000'` olsa oyun sessizce P1X satar ve beş
   * yüzeydeki cümle AYNI ANDA yalana döner (para yüzeyinde, inceleme
   * taahhüdüne karşı).
   *
   * Bu tip o kuralı DERLEYİCİYE devrediyor: `p1x: '1000'` yazan bir satır
   * artık `tsc`den GEÇMEZ. Kural artık bir dilek değil, bir kapı.
   * (İki katman daha: `applyGrantContent`te çalışma-zamanı reddi + testte
   * satır satır çivi. Üçü birden = savunma derinliği.)
   */
  p1x: '0';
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
      // GERİ ALINDI (2026-08-12): `eb34e8e` bunu 10_000_000 → 250_000 yaptı ve
      // gerekçe olarak "K1 skil kararı" yazdı. YETKİ HATASIYDI: planın kendi
      // yetki tablosu (§4.10.A) K1'i açıkça "skilin kapsamı DIŞINDA — F2P
      // ekonomisi, girdi Reader'ın" diye işaretliyor. Karar alınmadan uygulandı.
      //
      // Sonucu somuttu: mağazanın YEDİ yüzeyi (PurchaseScreen ×3,
      // SubscriptionCompareStrip ×2, PackRevealHost, SubscriptionTutorialView,
      // iki `.storekit` açıklaması) tasarlanmış teklifi — 10M — söylemeye devam
      // etti, sunucu 250K verdi. Yani benim değişikliğim, katalogdaki en pahalı
      // ürünü 40× yanlış beyan eden bir yüzey üretti.
      //
      // Doğru olan teklif: 10M first / 1M monthly. İstemci metinleri zaten
      // strategic-marketing turunda buna göre yazılmıştı.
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
      // Aynı geri alma — `eb34e8e` 1_000_000 → 120_000 yapmıştı.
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

// KALKAN §6-9 (2026-08-09) — STARTER_PACK_GRANT SÖKÜLDÜ: kullanılmayan bir
// "ikinci gerçek"ti (gold:100 derken canlı paket tanımı farklı diyordu).
// Paket içeriğinin TEK kaynağı PackDefinition satırıdır.
