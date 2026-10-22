/**
 * KÜNYE — ÜÇ BLOK · SÖZLEŞME TİPLERİ
 * ═══════════════════════════════════════════════════════════════════════════
 * 21.6 · içerik hattı · 2026-09-10 · yeni dosya (hiçbir canlı dosyaya
 * dokunulmadı — çakışma listesi: storefront-guard · teklif rayı · tests/store ·
 * tests/purchase · tests/faz1 · Reforge bedel ekranları · Boost Scroll).
 *
 * ═══ NE ÜRETİR ════════════════════════════════════════════════════════════
 * Bir eşyanın kartı bir REKLAM değil bir SÖZLEŞMEDİR. Üç blok:
 *
 *   ① NE YAPAR  — cümle ELLE YAZILMAZ, **bağlı etkiden türetilir**. Dalı
 *                 olmayan eşya stat cümlesi BASMAZ; dürüst sessizlik gösterir.
 *   ② KADEME    — bu eşya hangi basamakta ve bir sonrakinin ŞARTI ne. Kilitli
 *                 satır SİLİNMEZ, şartıyla görünür durur.
 *   ③ DEĞER     — kaç kopya, ikinci kopya ne işe yarar, hangi sette yeri var,
 *                 ve bu kopya KAZANILDI mı SATIN mı ALINDI (rozet kararı).
 *
 * ═══ NEDEN AYRI BİR "DAL OKUMASI" ALANI VAR ═══════════════════════════════
 * 🔴 ÖLÇÜLDÜ (2026-09-10): `ITEM_BLUEPRINTS`in bastığı sayı ile motorun
 * OKUDUĞU sayı HER ZAMAN AYNI DEĞİL.
 *
 *   `applyItemEffect` (lfa.service.ts) yalnız İKİ item için `calculateItemStats`
 *   sonucunu kullanır (ATACK_MASTER · ULTIMATE_MASTER). Diğer dördü ham
 *   `level` okur:
 *       APS_MASTER      → cpsMasterLimit      = level          (base 0 ⇒ eşit)
 *       FIRE_MASTER     → fireStackLimit      = level          (base 0 ⇒ eşit)
 *       PRISM_REFRACTOR → phaseMultiplierBonus= level          (base 0 ⇒ eşit)
 *       OMEGATSU_MASTER → mugetsuMultiplier   = level          (base 1 ⇒ AYRIK)
 *
 *   OMEGATSU_MASTER'ın blueprint'i `baseStats.omegatsuMultiplier = 1.0`
 *   taşıyor ⇒ `calculateItemStats` **level + 1** üretir, motor ise
 *   `Math.max(1, level)` okur (lfa.redis.ts `omegatsuItemMulBN`). +5'te vitrin
 *   6 der, motor 5 çarpar. **BİR BASAMAK FARK, her seviyede.**
 *
 * ✅ KAPANDI (Blok 313, orkestra kararı · KARAR 108 emsali): gösterim MOTORA
 *   hizalandı — blueprint taban 0 + `minStats` 1 ⇒ `calculateItemStats` =
 *   max(1, level). Motor değişmedi. Aşağıdaki paragraf tarihçedir.
 *
 * ⚠ BU BİR HATA RAPORU DEĞİL VE BURADA DÜZELTİLMEZ: LFA mekaniği DONUK
 *   (combo · drop · tier · sıralama · quantum · pasif). Künye o farkı
 *   düzeltmez — **motorun okuduğu sayıyı basar**. Vitrin motora uyar, motor
 *   vitrine değil. Fark ayrıca aşağıdaki nöbetle DONDURULUR: blueprint ile
 *   dal okuması ayrışırsa nöbet bunu bilinen-ayrık listesinde arar.
 *   ([[feedback_dolu_alan_dogru_deger_degil]] — alan GELDİ ama değer başkaydı.)
 */

import type { ItemTier, RefinementPreview } from '../../refinement/refinement.types';

// ═══════════════════════════════════════════════════════════════════════════
// GİRDİ — künye HİÇBİR ŞEY SORGULAMAZ. Telde ZATEN olan iki paketi okur:
//   · `UserItemView`  (user.item.service.ts — origin/acquisition/level/quantity)
//   · `RefinementPreview` (GET /refinement/preview/:userItemId — app.ts:364)
// Yeni uç YOK, yeni sorgu YOK, yeni tel maliyeti YOK. Künye bir GÖRÜŞTÜR.
// ═══════════════════════════════════════════════════════════════════════════

export interface KunyeGirdi {
  itemCode: string;
  /** Ham iç seviye (0 = +0). Tier gösterimi bundan TÜRETİLİR, ayrı alan değil. */
  level: number;
  quantity: number;
  availableQuantity: number;
  /** `ItemAcquisition` — rozet YALNIZ `EARNED_*` iken basar. */
  acquisition: string;
  /** "Sıralama · Ancient" gibi; `UNKNOWN` izde GÖSTERİLMEZ. */
  sourceLabel: string | null;
  /** `UserItem.origin` — para güvenliği ekseni (`PURCHASE` hediye edilemez). */
  origin: string;
  /** Takılı mı — kurban rolünü etkiler (takılı parça kurban EDİLEMEZ). */
  equipped: boolean;
  /**
   * Tüketilir mi. Kanalı BELİRLER, süs değil: `resolveTieredDrop` ve
   * `grantRewardItem` havuzu `consumable: false` ile kurar; tüketilirler
   * yalnız Basic havuzundan (%1,00 taban) ve rütbe 26-100'den gelir.
   */
  consumable: boolean;
  /**
   * Reforge önizlemesi. `null` = bu eşya merdivene GİRMİYOR (uç 400
   * `NOT_REFINEABLE` döner: `buildPreview` `ITEM_BLUEPRINTS` anahtarı ister).
   * Künye o 400'ü bir hata gibi göstermez — bir GERÇEK gibi gösterir.
   */
  onizleme: RefinementPreview | null;
  /** Kimlik seti kodu (BUSHIDO/TEMPEST/TETSU) — kozmetik parçalar için. */
  setKodu: string | null;
}

// ═══════════════════════════════════════════════════════════════════════════
// ① NE YAPAR
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ÜÇ HÂL — ve üçüncüsü bu adayın varlık sebebi.
 *
 *   DOLU    — dal var, bu seviyede GERÇEKTEN bir şey yapıyor.
 *   UYUYAN  — dal var ama bu basamakta çıktısı YOK (FIRE +0 → 0 fire yığını,
 *             APS +0 → tavan 0, ATACK +0 → +0 combo, OMEGATSU +0 → ×1 no-op).
 *             🔴 Ölçüldü: 0. gün hediyesi `addUserItemByCode(..., level 0 ...)`
 *             ile gelir (early-user-reward.service.ts) ⇒ FIRE_MASTER hediyesi
 *             İLK GÜN UYUYANDIR. Bunu söylememek sessiz kayıptır.
 *   SESSIZ  — dal YOK. Stat cümlesi BASILMAZ. Ölçüldü: kademeli drop havuzunun
 *             23 non-consumable eşyasının 15'i bu hâldedir (%65).
 */
export type Blok1Hali = 'DOLU' | 'UYUYAN' | 'SESSIZ';

/** Sessizliğin SEBEBİ yazılır — sessizlik bir boşluk değil bir cevaptır. */
export type SessizlikSebebi = 'KOZMETIK_SET' | 'ISLEVSIZ_DONANIM';

export interface Blok1NeYapar {
  hal: Blok1Hali;
  /** Motorun KENDİ alan adı (`fireStackLimit` gibi) — vitrin adı değil. */
  statAnahtari: string | null;
  /** Motorun bu seviyede OKUDUĞU sayı. Blueprint'in bastığı sayı DEĞİL. */
  deger: number | null;
  cumleEN: string | null;
  cumleTR: string | null;
  /** Kanıt: hangi dosyadaki hangi sembol bu cümleyi ayakta tutuyor. */
  dalKaniti: { dosya: string; sembol: string } | null;
  sessizlikSebebi: SessizlikSebebi | null;
}

// ═══════════════════════════════════════════════════════════════════════════
// ② KADEME MERDİVENİ
// ═══════════════════════════════════════════════════════════════════════════

export interface KilitliSatir {
  /** Şart DETERMİNİSTİKTİR — "şansla açılır" diye bir satır yazılmaz. */
  sartEN: string;
  sartTR: string;
  /** %100'e giden yol: eşit-seviye kurban + kaç Boost Scroll. */
  garantiYolu: { esitKurban: boolean; boostScroll: number } | null;
}

export interface Blok2Kademe {
  merdivendeMi: boolean;
  tier: ItemTier | null;
  displayLevel: number | null;
  sonraki: {
    tier: ItemTier;
    displayLevel: number;
    p1xCost: number;
    goldCost: number;
    /** Reforge Fire (REFINE_MASTER) bu seviyede ≥ kaç olmalı. */
    refineMasterGereken: number;
    tabanSans: number;
    etkinSans: number;
    garantiliMi: boolean;
  } | null;
  kilitli: KilitliSatir | null;
  /** Merdivene girmiyorsa NİYE — ve bu bir kusur değil bir gerçektir. */
  merdivenDisiEN: string | null;
  merdivenDisiTR: string | null;
}

// ═══════════════════════════════════════════════════════════════════════════
// ③ DEĞER
// ═══════════════════════════════════════════════════════════════════════════

/** Rozet token'ı — KAZANILAN ile SATIN ALINAN aynı görsel dili PAYLAŞMAZ. */
export type RozetToken = 'brandGold' | 'notr';

export interface Blok3Deger {
  kopya: { toplam: number; kullanilabilir: number; rezerve: number };
  rozet: {
    basar: boolean;
    token: RozetToken;
    /** `EARNED_*` değilse etiket GÖSTERİLMEZ (uydurma köken yok). */
    etiket: string | null;
  };
  /**
   * İkinci kopya ne işe yarar. Kurban KENDİ TÜRÜNÜN merdivenine gider —
   * `refinement.service.ts` `sacrificeItem.itemId !== targetItem.itemId` ile
   * başka türe geçişi REDDEDER. Yani ikinci kopya bir "fazlalık" değil,
   * bir sonraki basamağın kendisidir.
   */
  kurbanRolu: 'KENDI_MERDIVENI' | 'YOK';
  kurbanCumlesiEN: string;
  kurbanCumlesiTR: string;
  set: { kod: string; kozmetikMi: true } | null;
}

// ═══════════════════════════════════════════════════════════════════════════
// KÜNYE
// ═══════════════════════════════════════════════════════════════════════════

export interface Kunye {
  itemCode: string;
  /** [K] — çevrilmez. Künyenin başlığındaki tek satır. */
  mantra: string;
  blok1: Blok1NeYapar;
  blok2: Blok2Kademe;
  blok3: Blok3Deger;
  /**
   * KAZANIM KANALLARI — bu eşyanın oyuncuya GELEBİLECEĞİ yollar. Kanalsız
   * içerik ÜRETİLMEZ: bu dizi boş kalamaz, nöbet onu kırar.
   */
  kanallar: string[];
}
