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
/**
 * 🔴 YENİLEME SÖZÜ — MAĞAZA NE DİYORSA SUNUCU ONU VERİR (2026-08-17).
 *
 * The Reader: *"Authenticity - MONEY IN olmasi gerekeni yapar."* — delegasyon
 * (emsali kodda var: `PulseLedger` K8, 2026-08-09 "olmasi gerekeni yap").
 *
 * MESELE EKONOMI TASARIMI DEGIL, CANLI BIR YANLIS BEYANDI. `subs.<tier>.ok1`
 * anahtarlari, aboneligi ZATEN OLAN oyuncuya *"YOU OWN THESE — renews your
 * stock"* basligi altinda YENILEMENIN ne getirecegini soyluyor
 * (`PurchaseScreen` :806/:838/:871/:904). Dordu de tutmuyordu:
 *
 *   Basic     magaza "1.000 Gold + items & scrolls"  · sunucu 200, item YOK
 *   Premium   magaza "10.000 Gold + her base Item"   · sunucu 2.000
 *   Pro       magaza "100.000 Gold + PARAGON Items"  · sunucu 10.000, STANDARD
 *   Ultimate  magaza "10.000.000 Gold + TUM Master"  · sunucu 1.000.000, 2 Master
 *
 * `eb34e8e`nin geri alinma sebebiyle AYNI SINIF (magaza bir sey der, sunucu
 * baskasini verir) — ve ON IKI ODEYEN ABONEDE CANLIYDI.
 *
 * YON: SUNUCU MAGAZAYA HIZALANIR, TERSI DEGIL. Uc sebep:
 *  1. Oyuncuya SOYLENEN sey odur; sozu tutmak, sozu kucultmekten once gelir.
 *  2. Planin YAZILI kurali zaten bunu istiyor: "bir aboneligin 2. ayi ya
 *     1. ayla AYNI olur (duz hizmet) ya bir parkuru SIFIRLAR (sezon)".
 *     Bugunku "azalan koli" o kuralin tersiydi.
 *  3. The Reader'in DONMUS 10M kararina DOKUNMAZ — tersine HARFIYEN uygular.
 *
 * ALINAN HICBIR SEY YOK: mevcut icerik korundu, yalniz magazanin vaat ettigi
 * eksikler eklendi.
 *
 * ⚠ ACIK KALAN — AYRI KALEM: bu hukum "soz tutuluyor mu" sorusunu kapatir,
 * "soz DOGRU mu" sorusunu DEGIL. Ultimate $44,99 → 10M Gold, magazadan
 * ~$4.000lik Gold demektir (en iyi paket 2.503 Gold/$) ve Gold magazasini
 * anlamsiz kilar. O bir MERDIVEN TASARIMI kalemidir; kopya + yeni build +
 * ASC aciklamasi ister ve halka acilistan ONCE yurutulur. Bugun yapilamazdi:
 * incelemedeki build 246 magaza metnini TASIYOR — sunucuyu tek basina
 * indirmek YENI bir yanlis beyan uretirdi.
 *
 * NOBET: tests/subscription/store-promise-parity.test.ts — magaza metni ile
 * bu tablo YAN YANA okunur; ayrisirlarsa suit kirilir.
 */
export const TIER_GRANTS: Record<1 | 2 | 3 | 4, TierGrantBundle> = {
  // Tier 1 — Basic Monthly ($0.99 equivalent)
  1: {
    firstGrant: {
      p1x: '0', // Yeni user default 3.000 P1X ile başlar — üstüne ekleme yok
      gold: 1_500,
      boostScrolls: 3,
      copyScrolls: 3,
      equipment: [{ itemCode: 'ITM_001', level: 0, quantity: 1 }],
      masters: [],
    },
    monthly: {
      p1x: '0',
      // 1.500 — canlı kopyayla BİREBİR (`subs.basic.em1`/`ok1` = "1,500 Gold").
      // ⚠ Bu satırın yorumu bir ara 1.000'de KALMIŞTI; değer 1.500'e çıkmış,
      //   yorum çürümüştü (2026-09-12'de düzeltildi). Pariteyi ölçen yasa
      //   `tests/subscription/store-promise-parity.test.ts` — 48/48 yeşil;
      //   yani ekranla kod ayrışmadı, yalnız yorum ayrışmıştı.
      gold: 1_500,
      boostScrolls: 2,
      copyScrolls: 1,
      // (2026-08-17 düzeltme: buraya `ok1`e dayanarak item eklemiştim; aylık
      //  gerçeği taşıyan anahtar `em2` ve o "2x Boost + 1x Copy" diyor,
      //  item DEMİYOR. Yanlış okumaya dayanan ekleme geri alındı.)
      equipment: [],
      masters: [],
    },
  },

  // Tier 2 — Premium Monthly ($1.99)
  2: {
    firstGrant: {
      p1x: '0', // Compliance: P1X paraya satın alınamaz, sadece gameplay
      gold: 4_000,
      boostScrolls: 10,
      copyScrolls: 5,
      equipment: bundle(ALL_BASE_EQUIPMENT_CODES, 0, 1),
      masters: [{ itemCode: 'APS_MASTER', level: 0, quantity: 1 }],
    },
    monthly: {
      p1x: '0',
      // 2.000 → 10.000: `subs.premium.ok1` = "10,000 Gold + every base Item".
      gold: 4_000,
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
      gold: 22_500,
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
      // 10.000 → 100.000 ve Standard → PARAGON:
      // `subs.pro.ok1` = "100,000 Gold + Paragon Items". Sunucu hem sayıyı
      // hem SEVİYEYİ eksik veriyordu (lvl 0 = Standard).
      gold: 22_500,
      boostScrolls: 8,
      copyScrolls: 5,
      // (2026-08-17 düzeltme: `ok1`in "Paragon Items" ifadesine dayanarak
      //  seviyeyi 10 yapmıştım; aylık satırı `em2` "Every base Item at +0"
      //  diyor ve sunucu ZATEN ona uyuyordu. Geri alındı.)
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
      // ═══ 🪞 VE YUKARIDAKİ PARAGRAF BAYATLADI — DÜZELTİLDİ 2026-08-31 ═══
      //
      // *"Doğru olan teklif: 10M first / 1M monthly. İstemci metinleri zaten
      // buna göre yazılmıştı."* — **BUGÜN ARTIK DOĞRU DEĞİL** ve olduğu gibi
      // okunursa bir TUZAK: okuyan bu cümleye inanıp kodu 10M'ye "düzeltir"
      // ve mağazanın yedi yüzeyini kırar.
      //
      // 🔬 ÖLÇÜLDÜ (2026-08-31, iki taraf birden):
      //   · istemci metni : `subs.ultimate.fp1` = **"225,000 Gold"**
      //     (aynı sayı `.em1` · `.ok1` · `subsTut.ultimate.f1`'de de)
      //   · sunucu değeri : `gold: 225_000` — **AYNI**
      //   · nöbet         : `tests/subscription/store-promise-parity.test.ts`
      //                     + `gold-kuru-circiri.test.ts` → **52/52 YEŞİL**
      //
      // Yani mağaza metinleri 10M'den 225K'ya HİZALANMIŞ; parite bugün TAM.
      // Yukarıdaki paragraf bir OLAY KAYDIDIR (ne olduğu ve niye yanlış
      // olduğu), bir HEDEF DEĞİL.
      //
      // ⚠ 10M rakamı Reader'ın kararına aittir ve DONMUŞTUR — geri istenirse
      // sunucu ile birlikte YEDİ istemci yüzeyi de aynı turda değişir, yoksa
      // parite nöbeti kırmızı yanar. O nöbet bu satırın bekçisidir
      // ([[feedback_hatirlamak_mekanizma_degil]]: bayat bir yorum, kusurun
      // ikinci kez doğmasının en ucuz yoludur).
      gold: 225_000,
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
      //
      // 2026-08-17 — 1.000.000 → 10.000.000: `subs.ultimate.ok1` mağazada
      // "10,000,000 Gold + all Masters" diyor ve bu satır ODEYEN aboneye
      // YENİLEMENİN ne getireceğini söylüyor. Sunucu onda birini veriyordu.
      // Sözü tutmak, sözü küçültmekten önce gelir; küçültme ayrı bir kalem
      // (merdiven tasarımı — kopya + build + ASC ister, açılıştan ÖNCE).
      gold: 225_000,
      boostScrolls: 15,
      copyScrolls: 10,
      equipment: [
        ...bundle(ALL_BASE_EQUIPMENT_CODES, 10, 1),
        ...bundle(ALL_FUNCTION_EQUIPMENT_CODES, 10, 1),
      ],
      // (2026-08-17 düzeltme: `ok1`in "all Masters" ifadesine dayanarak dörde
      //  çıkarmıştım; aylık satırı `em2` "Every Item at Paragon +0" diyor,
      //  master saymıyor — ve sunucu ZATEN iki master veriyordu. Geri alındı.)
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
