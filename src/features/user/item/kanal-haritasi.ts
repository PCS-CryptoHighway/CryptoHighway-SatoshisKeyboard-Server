/**
 * ENVANTER HARİTASI — KANAL DEFTERİ.
 *
 * Envanter bugün bir DEPO: sahip olunan satırları listeler, geri kalan her şey
 * yoktur. Bu modül onu bir HARİTAYA çevirir: sahip OLUNMAYAN kalem GİZLENMEZ,
 * görünür durur ve **şartını söyler** — "bu parça hangi yollardan gelir".
 *
 * ═══ TEK CÜMLELİK YASA ════════════════════════════════════════════════════
 * **Her eşya kendi KANALINI kendi künyesinde yazar.** Kanalı olmayan içerik
 * ölü içeriktir ([[feedback_icerik_kazanimla_gelir]]); kanalı olmayan bir
 * KART da bir ölü vaattir. Bu yüzden liste ELLE YAZILMAZ — canlı config'lerden
 * TÜRETİLİR. Yeni bir kalem eklendiğinde harita sessizce ayrışamaz.
 *
 * ═══ NEDEN BU DOSYA SAF (prisma/redis/flag servisi İMPORT ETMEZ) ══════════
 * Kanal kararı bir İÇERİK kararıdır ve DB olmadan sınanabilmelidir. DB'ye
 * bağlı bir karar, mutasyonu "seed eksik" gürültüsünün altında saklar
 * ([[feedback_vakum_basari]]: aracın başarısızlığı başarısıyla aynı şekle
 * sahip olabilir). Buradaki her fonksiyon ÖLÇÜLEN GERÇEKLERİ parametre olarak
 * alır; onları toplamak `envanter-haritasi.fetch.ts`in işidir.
 *
 * ═══ KANALLARIN KANITI — HEPSİ ÖLÇÜLDÜ (2026-09-10) ═══════════════════════
 * Her satırın `uretici` alanı, o izi GERÇEKTEN yazan kod noktasını SEMBOLLE
 * çapalar ([[feedback_satir_referansi_curur]]: satır numarası sessizce kayar).
 *   · EARNED_DROP     → `lfa.drop.ts` · `resolveBasicDrop`/`resolveTieredDrop`
 *   · EARNED_RANK     → `lfa-leaderboard-reward.worker.ts` · `grantRewardItem`
 *   · EARNED_EVENT    → `early-user-reward.service.ts` · `EARLY_USER_REWARD_ITEMS`
 *   · PURCHASED_GOLD  → `caravan-official.service.ts` (CARAVAN · OFFICIAL, h.50) ve
 *                       `matching.engine.ts` (oyuncudan oyuncuya alım)
 *   · GRANT_SUB       → `subscription-grant.service.ts` · `applyGrantContent`
 *   · PURCHASED_CASH  → `purchase.service.ts` · `PurchaseType.ITEM` dalı
 * Sözlükte üreticisi ÖLÇÜLMEMİŞ bir kanal YOKTUR. Bir kanal eklemek isteyen,
 * önce onu yazan kodu göstermek zorundadır (nöbet: YASA-8).
 *
 * ═══ KARANLIK KANALLAR — VAAT EDİLMEZ ════════════════════════════════════
 * `SEASON_ENABLED` · `QUESTS_ENABLED` · `EVENTS_ENABLED` bugün `false` doğuyor
 * (`feature-flag.service.ts` · `PHASE_FLAG_SEED`). Bayrağı kapalı bir kanal
 * karta YAZILMAZ: tamamlanamaz bir vaat, boş bir hücreden daha pahalıdır.
 * Deftere yine de GİRERLER — bayrak açıldığı gün satır kendiliğinden belirir,
 * kimse "haritayı güncellemeyi" hatırlamak zorunda kalmaz
 * ([[feedback_hatirlamak_mekanizma_degil]]).
 *
 * ═══ İKİ GÖRSEL DİL — TEK KAYNAK ══════════════════════════════════════════
 * *"KAZANILAN ve SATIN ALINAN asla aynı görsel dili paylaşmaz."* Bu dosyada o
 * hüküm bir YORUM değil bir TÜRETMEDİR: `renkRolu` elle yazılmaz,
 * `kazanimYolu`ndan ÇIKAR. Kartta ikinci bir renk alanı YOKTUR; rengi
 * yalanlamanın tek yolu yolun cinsini yalanlamaktır ve orada YASA-2A durur.
 *
 * ═══ 🔴 ÖLÇÜMÜN AÇTIĞI KAPI — YASA-2A ════════════════════════════════════
 * Kanalın İKİ ayrı gerçeği var ve bunları tek alana sıkıştırmak bir yalan
 * üretiyordu:
 *   · `kazanimYolu` — yol yürünerek mi geçiliyor (TASARIM gerçeği)
 *   · `izYazar`     — teslim ederken hangi izi yazıyor (ÖLÇÜLEN gerçek)
 * Ölçüm (2026-09-10): görev · sezon · etkinlik ödülleri `applyMutationTx`
 * geçidinden akıyor ve o katman **`UNKNOWN`** yazıyor — yani kazanılmış bir
 * parça KANITSIZ teslim ediliyor. Kart brandGold bir söz verse, teslimat o
 * sözü tutmazdı.
 * ⇒ YASA-2A: `talep === 'ACIK'` olan her kanalda `kazanimYolu ===
 *   kazanilmisMi(izYazar)`. Çelişen kanal CANLIYA ÇIKAMAZ; `izKusuru` yazmak
 *   zorundadır. Böylece bir doktrin bulgusu bir YORUM değil bir KAPI olur
 *   ([[feedback_hatirlamak_mekanizma_degil]]).
 *
 * ═══ ORAN İDDİASI YOK ═════════════════════════════════════════════════════
 * Kart yalnız KANAL söyler, ORAN söylemez. `resolveTieredDrop` her item'ı her
 * kademede düşürebiliyor; "bu eşya Ancient'ten gelir" cümlesi BUGÜN YANLIŞ
 * olur. Yüzde, kademe adı, geri sayım ve "son şans" dili metinlerde YASAKTIR
 * ve nöbet (YASA-7) bunu metin metin sınar.
 */

import { doktrinReligiMi } from '../../lfa/relik-onekleri';
import { ItemAcquisition, kazanilmisMi } from './kazanim';
import { GOLD_PRICES } from '../../marketplace/vendor/vendor-liquidity.config';
import { TIER_GRANTS } from '../../subscription/grant/tier-grant.config';

/* ══════════════════════════════════════════════════════════════════════════
 * 1) HAVUZLAR — LFA düşüşünün ve sıralama ödülünün AYNI iki havuzu
 * ═════════════════════════════════════════════════════════════════════════*/

/**
 * Temel (Basic) havuzun kodları. `lfa.drop.ts` ve
 * `lfa-leaderboard-reward.worker.ts` bu listeyi KENDİ dosyalarında ayrı ayrı
 * tutuyor — yani kural bugün ÜÇ yerde duruyor ve iki tanesi donuk LFA
 * yüzeyinde ([[feedback_mutasyon_yesil_kalirsa]]: kural iki yerdeyse mutasyon
 * yeşil kalır). Donuk yüzeye dokunmadan tek yapılabilecek şey, üç kopyanın
 * DEĞER olarak aynı kalmasını bir kapıya bağlamaktır — nöbet YASA-6 tam olarak
 * bunu yapar ve kaynak metninden okur (emsal: `tests/lfa/lfa-freeze.test.ts`,
 * export edilmeyen sabiti kaynak metni olarak ölçer).
 */
export const TEMEL_HAVUZ_KODLARI: readonly string[] = [
  'GOLD',
  'REFINEMENT_BOOST_SCROLL',
  'REFINEMENT_COPY_SCROLL',
] as const;

/**
 * Havuz sorgularının DONUK İMZASI — aynaya çakılmış hâli.
 *
 * Havuz üyeliği bir kod listesinden İBARET DEĞİLDİR; sorgunun YÜKLEMİ de
 * havuzu tanımlar. `consumable: false` bir gün düşerse, tüketilebilir bir
 * kalem kademeli havuza sızar ve bu harita SESSİZCE yalan söylemeye başlar —
 * kart "LFA düşüşü" der, kod başka bir şey yapar. İmza değişirse nöbet
 * KIRMIZI yanar ve düzeltmek testi güncellemek DEĞİL, haritayı da birlikte
 * taşımaktır.
 */
export const TEMEL_HAVUZ_FILTRE_IMZASI =
  "where: { itemCode: { in: BASIC_CONSUMABLE_CODES }, status: 'ACTIVE' }";
export const KADEMELI_HAVUZ_FILTRE_IMZASI =
  "where: { status: 'ACTIVE', consumable: false, itemCode: { notIn: BASIC_CONSUMABLE_CODES } }";
/**
 * LFA DÜŞÜŞ havuzunun imzası — kademeli havuz EKSİ doktrin relikleri (R2 "çıkar", T23 2026-09-11).
 * `RELIK_DISLAMA` = `DOKTRIN_RELIK_ONEKLERI.map(onek => ({ itemCode: { startsWith: onek } }))`
 * (`relik-onekleri.ts`, saf). Sıralama ödülü işçisi ESKİ imzayı taşımaya devam eder: relik
 * KAZANILIR (rank) ama düşmez — iki havuz bilerek farklıdır ve harita ikisini ayrı okur.
 */
export const LFA_DROP_HAVUZ_FILTRE_IMZASI =
  "where: { status: 'ACTIVE', consumable: false, itemCode: { notIn: BASIC_CONSUMABLE_CODES }, NOT: RELIK_DISLAMA }";

/** Haritanın karar verebilmesi için gereken ÖLÇÜLEN item gerçekleri. */
export interface ItemGercegi {
  itemCode: string;
  /** `Item.consumable` — kademeli havuzun yüklemi buna bakar. */
  consumable: boolean;
  /** `Item.status` — iki havuz da yalnız `'ACTIVE'` okur. */
  status: string;
}

export type HavuzUyeligi = 'TEMEL' | 'KADEMELI' | 'YOK';

/**
 * Item hangi havuzda? İki dal da yukarıdaki imzaların TÜRKÇESİDİR.
 *
 * ⚠ ÜÇÜNCÜ DAL BİR KUSURUN AYNASIDIR: `consumable === true` ama kodu temel
 * havuzda DEĞİLSE, o kalem HİÇBİR havuza giremez — temel havuz onu koduyla
 * seçmez, kademeli havuz `consumable: false` ile eler. Bugün seed'de böyle
 * bir kalem YOK; yarın bir "scroll" eklenirse SESSİZCE yolsuz doğar. Harita
 * bunu gizlemez, `YOK` der ve kart dürüst boş durumu gösterir.
 */
export function havuzUyeligi(item: ItemGercegi): HavuzUyeligi {
  if (item.status !== 'ACTIVE') return 'YOK';
  if (TEMEL_HAVUZ_KODLARI.includes(item.itemCode)) return 'TEMEL';
  if (item.consumable) return 'YOK';
  return 'KADEMELI';
}

export type LfaDropUyeligi = HavuzUyeligi | 'RELIK';

/**
 * LFA DÜŞÜŞ havuzu üyeliği — `LFA_DROP_HAVUZ_FILTRE_IMZASI`nın Türkçesi.
 * Kademeli havuzun üyesi olup doktrin reliği olan kalem `RELIK` döner: LFA'da DÜŞMEZ
 * (kart "LFA düşüşü" yazmaz) ama sıralama dilimi havuzunda kalır (`havuzUyeligi` → KADEMELI).
 */
export function lfaDropUyeligi(item: ItemGercegi): LfaDropUyeligi {
  const uyelik = havuzUyeligi(item);
  if (uyelik === 'KADEMELI' && doktrinReligiMi(item.itemCode)) return 'RELIK';
  return uyelik;
}

/* ══════════════════════════════════════════════════════════════════════════
 * 2) KANAL DEFTERİ — içerik + rol + kanıt
 * ═════════════════════════════════════════════════════════════════════════*/

export type KanalId =
  | 'LFA_DROP'
  | 'RANK_SLICE'
  | 'EARLY_ARRIVAL'
  | 'QUEST_REWARD'
  | 'SEASON_TIER'
  | 'EVENT_TRACK'
  | 'TERMINAL_CARAVAN'
  | 'SUB_DELIVERY'
  | 'CASH_SKU';

/**
 * Kanalın BUGÜNKÜ alınabilirliği.
 *  · `ACIK`          — oyuncu şu an gidip alabilir. Karta yazılır.
 *  · `BAYRAK`        — kod canlı ama bayrak kapalı. Bayrak açılınca yazılır.
 *  · `KAPALI_KOHORT` — kapı bir daha açılmayacak (kapasitesi dolmuş kohort).
 *                      KART A ASLA YAZILMAZ: kapanmış bir kapı bir YOL DEĞİLDİR.
 *                      Deftere yalnız KANIT tarafı için girer — sahip olunan
 *                      kopyada `sourceLabel` onu zaten söylüyor.
 */
export type KanalTalebi = 'ACIK' | 'BAYRAK' | 'KAPALI_KOHORT';

/** Üyelik nereden türetilir. */
export type UyelikKaynagi =
  /** İki LFA havuzundan biri (`havuzUyeligi`) — sıralama ödülü işçisinin havuzu. */
  | 'HAVUZ'
  /** LFA DÜŞÜŞ havuzu (`lfaDropUyeligi`) — kademeli havuz EKSİ doktrin relikleri (R2 "çıkar"). */
  | 'LFA_HAVUZ'
  /** `vendor-liquidity.config.ts` · `GOLD_PRICES` anahtarları. */
  | 'VENDOR_FIYAT'
  /** `tier-grant.config.ts` · `TIER_GRANTS` gövdesi. */
  | 'TIER_GRANT'
  /** Config'te DEĞİL, veritabanı ödül tablosunda — çağıran ÖLÇER ve verir. */
  | 'VERI';

/** Kartın dokunulduğunda gideceği YÜZEY. iOS kendi rotasına kendi eşler. */
export type VarisYuzeyi =
  | 'LFA'
  | 'LEADERBOARD'
  | 'TERMINAL'
  | 'SUBSCRIPTION'
  | 'STORE'
  | 'QUESTS'
  | 'SEASON'
  | 'EVENTS'
  | 'YOK';

export interface KanalMetni {
  /** Kanalın adı. EN kanonik. */
  ad: string;
  /** Tek satır MEKANİZMA. Oran/kademe/aciliyet iddiası YASAK. */
  satir: string;
}

export interface KanalTanimi {
  id: KanalId;
  /**
   * Bu kanal teslim ederken GERÇEKTEN hangi izi yazıyor — ÖLÇÜLDÜ, tasarlanmadı.
   * Bir dilek değil bir gözlem: `uretici` alanındaki kod noktasında ne yazıyorsa
   * o. Üç kanalda bu `UNKNOWN`dır ve sebebi `izKusuru`da yazılıdır.
   */
  izYazar: ItemAcquisition;
  /**
   * Bu yol YÜRÜNEREK mi geçiliyor (kazanım) yoksa ÖDENEREK mi. Rengin tek
   * dayanağı budur — çünkü "KAZANILAN ve SATIN ALINAN asla aynı görsel dili
   * paylaşmaz" hükmü YOLUN CİNSİ hakkındadır, veritabanı kolonunun değeri
   * hakkında değil.
   */
  kazanimYolu: boolean;
  /**
   * 🔴 `kazanimYolu` ile `izYazar` ÇELİŞİYORSA sebebi BURAYA yazılır ve kanal
   * `ACIK` OLAMAZ (YASA-2A). Yani "kazanılan ama kanıt basmayan" bir yol
   * canlıya çıkamaz: kart brandGold bir söz verirken teslimat rozetsiz gelirdi
   * ve oyuncu kazandığı şeyin kanıtını göremezdi ([[user_zorluk_gece_bekcisi]]:
   * zorluk GİZLENEMEZ).
   */
  izKusuru?: string;
  talep: KanalTalebi;
  uyelik: UyelikKaynagi;
  /** `BAYRAK` ise hangi bayrak; değilse `null`. */
  bayrak: string | null;
  /** İzi yazan kod noktası — SEMBOLLE çapalanmış (satır numarası değil). */
  uretici: string;
  yuzey: VarisYuzeyi;
  /** Kazanım grubu İÇİNDEKİ sıra. Gruplar arası sıra YASA-4'tür, bu değil. */
  sira: number;
  en: KanalMetni;
  tr: KanalMetni;
}

/**
 * TEK DEFTER. Bir kanal buraya girmeden ne karta çıkabilir ne de test edilebilir.
 *
 * Ton: TME. Zorluk bir bedel değil bir MÜLKİYET KANITIDIR
 * ([[user_zorluk_gece_bekcisi]]). Bu yüzden satırlar teselli etmez, ŞART söyler:
 * "kapanan her Omegatsu bir zar atar" bir davet değil bir mekanizmadır.
 */
export const KANAL_DEFTERI: Readonly<Record<KanalId, KanalTanimi>> = {
  LFA_DROP: {
    id: 'LFA_DROP',
    izYazar: 'EARNED_DROP',
    kazanimYolu: true,
    talep: 'ACIK',
    uyelik: 'LFA_HAVUZ',
    bayrak: null,
    uretici: 'lfa.drop.ts · resolveBasicDrop / resolveTieredDrop',
    yuzey: 'LFA',
    sira: 1,
    en: {
      ad: 'LFA Drop',
      satir: 'Every Omegatsu you close rolls once. The chain decides, not the wallet.',
    },
    tr: {
      ad: 'LFA Düşüşü',
      satir: 'Kapattığın her Omegatsu bir kez zar atar. Kararı zincir verir, cüzdan değil.',
    },
  },
  RANK_SLICE: {
    id: 'RANK_SLICE',
    izYazar: 'EARNED_RANK',
    kazanimYolu: true,
    talep: 'ACIK',
    uyelik: 'HAVUZ',
    bayrak: null,
    uretici: 'lfa-leaderboard-reward.worker.ts · grantRewardItem',
    yuzey: 'LEADERBOARD',
    sira: 2,
    en: {
      ad: 'Rank Slice',
      satir: 'Hold a place in the standings when the board closes. This one cannot be bought.',
    },
    tr: {
      ad: 'Sıralama Dilimi',
      satir: 'Tablo kapanırken sıralamada bir yer tut. Bu satın alınamaz.',
    },
  },
  QUEST_REWARD: {
    id: 'QUEST_REWARD',
    // ✅ İZ BAĞLANDI (2026-09-12). Eskiden `UNKNOWN` idi ve `izKusuru` alanı
    //    sebebini itiraf ediyordu: geçit kazanımın cinsini bilmiyordu. Çözüm
    //    geçide tahmin ettirmek değil BİLENİN söylemesi oldu —
    //    `applyMutationTx` artık `acquisition` alanı taşıyor ve quest yolu
    //    `EARNED_QUEST` geçiyor. Ön koşul kalktı; bayrak iz borcu OLMADAN
    //    açılabilir.
    izYazar: 'EARNED_QUEST',
    kazanimYolu: true,
    talep: 'BAYRAK',
    uyelik: 'VERI',
    bayrak: 'QUESTS_ENABLED',
    uretici: 'quest.service.ts · rewardItems(def.rewardItemsJson)',
    yuzey: 'QUESTS',
    sira: 3,
    // KARAR 65 c (Blok 366): şeridin adı Daily Quests / Günlük Görevler; cüzdan etiketi ailesi
    // "Daily Quests reward" / «Günlük Görevler ödülü» (iOS 8041f2a3 · web 642364c).
    en: { ad: 'Daily Quests Reward', satir: 'Paid out when one of your Daily Quests closes.' },
    tr: { ad: 'Günlük Görevler Ödülü', satir: 'Günlük Görevlerinden biri kapandığında ödenir.' },
  },
  SEASON_TIER: {
    id: 'SEASON_TIER',
    // ✅ İZ BAĞLANDI (2026-09-12). Kademe TIRMANILARAK kazanılır ve teslimat
    //    artık rozetsiz gelmiyor: `season.service.ts` claim yolunda
    //    `acquisition: 'EARNED_SEASON'` geçiyor.
    //    ⚠ KAVŞAK HARİTASI'nın Y16 ön koşulu buydu — RELIC ROAD'un canlıya
    //      çıkabilmesi için önce bu izin yazılması gerekiyordu. O borç KAPANDI;
    //      kalan engel eşikler (nüfus ölçümü, karne 2026-09-12).
    izYazar: 'EARNED_SEASON',
    kazanimYolu: true,
    talep: 'BAYRAK',
    uyelik: 'VERI',
    bayrak: 'SEASON_ENABLED',
    uretici: 'season.service.ts · rt.itemsJson',
    yuzey: 'SEASON',
    sira: 4,
    en: { ad: 'Season Tier', satir: 'Rides up with the tiers you climb this season.' },
    tr: { ad: 'Sezon Kademesi', satir: 'Bu sezon tırmandığın kademelerle birlikte gelir.' },
  },
  EVENT_TRACK: {
    id: 'EVENT_TRACK',
    izYazar: 'UNKNOWN',
    kazanimYolu: true,
    izKusuru:
      'Etkinlik ödül hattı da aynı geçidi kullanır → `UNKNOWN`. `EARNED_EVENT` ' +
      'bugün YALNIZ erken-varış kohortunda yazılıyor (ölçüldü: tek üretici).',
    talep: 'BAYRAK',
    uyelik: 'VERI',
    bayrak: 'EVENTS_ENABLED',
    uretici: 'events — LiveOps ödül tablosu (EARNED_EVENT)',
    yuzey: 'EVENTS',
    sira: 5,
    en: { ad: 'Event Track', satir: 'Handed over on the event track, to whoever finishes it.' },
    tr: { ad: 'Etkinlik Hattı', satir: 'Etkinlik hattında, onu bitirene teslim edilir.' },
  },
  EARLY_ARRIVAL: {
    id: 'EARLY_ARRIVAL',
    izYazar: 'EARNED_EVENT',
    kazanimYolu: true,
    talep: 'KAPALI_KOHORT',
    uyelik: 'VERI',
    bayrak: null,
    uretici: 'early-user-reward.service.ts · EARLY_USER_REWARD_ITEMS',
    yuzey: 'YOK',
    sira: 6,
    en: { ad: 'Early Arrival', satir: 'Given to the first ten thousand. That door is behind you.' },
    tr: { ad: 'Erken Varış', satir: 'İlk on bine verildi. O kapı artık arkanda.' },
  },
  TERMINAL_CARAVAN: {
    id: 'TERMINAL_CARAVAN',
    izYazar: 'PURCHASED_GOLD',
    kazanimYolu: false,
    talep: 'ACIK',
    uyelik: 'VENDOR_FIYAT',
    bayrak: null,
    uretici: 'caravan-official.service.ts · PURCHASED_GOLD (CARAVAN · OFFICIAL, h.50)',
    yuzey: 'TERMINAL',
    sira: 7,
    en: {
      ad: 'Terminal Caravan',
      satir: 'CARAVAN · OFFICIAL sells it for a fixed Gold price. Gold changes hands; no proof is minted.',
    },
    tr: {
      ad: 'Terminal Kervanı',
      satir: 'CARAVAN · OFFICIAL onu sabit Gold fiyatına satar. Gold el değiştirir; kanıt basılmaz.',
    },
  },
  SUB_DELIVERY: {
    id: 'SUB_DELIVERY',
    izYazar: 'GRANT_SUB',
    kazanimYolu: false,
    talep: 'ACIK',
    uyelik: 'TIER_GRANT',
    bayrak: null,
    uretici: 'subscription-grant.service.ts · applyGrantContent',
    yuzey: 'SUBSCRIPTION',
    sira: 8,
    en: { ad: 'Subscription Delivery', satir: 'Arrives inside a delivery. Delivered, not earned.' },
    tr: { ad: 'Abonelik Teslimi', satir: 'Bir teslimatın içinde gelir. Teslim edilir, kazanılmaz.' },
  },
  CASH_SKU: {
    id: 'CASH_SKU',
    izYazar: 'PURCHASED_CASH',
    kazanimYolu: false,
    talep: 'ACIK',
    uyelik: 'VERI',
    bayrak: null,
    uretici: 'purchase.service.ts · PurchaseType.ITEM',
    yuzey: 'STORE',
    sira: 9,
    en: { ad: 'Store Purchase', satir: 'Bought outright. No proof badge follows it.' },
    tr: { ad: 'Mağaza Alımı', satir: 'Doğrudan satın alınır. Ardından kanıt rozeti gelmez.' },
  },
} as const;

/* ══════════════════════════════════════════════════════════════════════════
 * 3) RENK ROLÜ — türetilir, yazılmaz
 * ═════════════════════════════════════════════════════════════════════════*/

/** iOS token adı. `brandGold` = kanıt; `notr` = satın alınan (Color.swift). */
export type RenkRolu = 'brandGold' | 'notr';

/**
 * Kanalın rengi. TEK dayanak `kazanimYolu` — kartta ikinci bir renk alanı
 * YOKTUR. "KAZANILAN ve SATIN ALINAN asla aynı görsel dili paylaşmaz" hükmü
 * burada bir veri alanı değil, bir TÜRETME olarak yaşar.
 */
export function renkRolu(kanal: KanalTanimi): RenkRolu {
  return kazanimYolu(kanal) ? 'brandGold' : 'notr';
}

/** Yolun cinsi — tek okuma noktası (ikinci bir `=== true` yazılmaz). */
export function kazanimYolu(kanal: KanalTanimi): boolean {
  return kanal.kazanimYolu;
}

/**
 * YASA-2A'nın kod hâli: canlı bir kazanım yolu KANIT BASMAK ZORUNDADIR.
 * `false` dönen bir kanal `ACIK` olamaz; nöbet bunu sınar ve bayrak açılışını
 * bu kapıya bağlar.
 */
export function izTutarliMi(kanal: KanalTanimi): boolean {
  return kanal.kazanimYolu === kazanilmisMi(kanal.izYazar);
}

/* ══════════════════════════════════════════════════════════════════════════
 * 4) ÇÖZÜCÜ
 * ═════════════════════════════════════════════════════════════════════════*/

export interface HaritaBaglami {
  /**
   * `evaluateFlagsForUser` çıktısının sadeleştirilmiş hâli: kapalı ya da
   * EKSİK bayrak `false` sayılır (fail-closed — bilinmeyen bayrak vaat açmaz).
   */
  bayraklar: Readonly<Record<string, boolean>>;
  /**
   * `uyelik: 'VERI'` olan kanallar için ÖLÇÜLEN üyelik. Anahtar yoksa o kanal
   * hiç çıkmaz: veri gelmediyse vaat de yoktur.
   */
  veriUyelikleri?: Partial<Record<KanalId, ReadonlySet<string>>>;
}

export interface KanalSatiri {
  id: KanalId;
  ad: string;
  satir: string;
  adTr: string;
  satirTr: string;
  renkRolu: RenkRolu;
  yuzey: VarisYuzeyi;
  /** Kazanım kanalı mı — istemci rozet/ikon kararını buna bağlar. */
  kazanim: boolean;
}

function uyeMi(tanim: KanalTanimi, item: ItemGercegi, ctx: HaritaBaglami): boolean {
  switch (tanim.uyelik) {
    case 'HAVUZ':
      return havuzUyeligi(item) !== 'YOK';
    case 'LFA_HAVUZ': {
      const uyelik = lfaDropUyeligi(item);
      return uyelik === 'TEMEL' || uyelik === 'KADEMELI';
    }
    case 'VENDOR_FIYAT':
      return Object.prototype.hasOwnProperty.call(GOLD_PRICES, item.itemCode);
    case 'TIER_GRANT':
      return TIER_GRANT_KODLARI.has(item.itemCode);
    case 'VERI':
      return ctx.veriUyelikleri?.[tanim.id]?.has(item.itemCode) === true;
  }
}

/**
 * Bu item'ın BUGÜN açık kanalları — sıralı.
 *
 * Sıra YASA-4'tür: önce KAZANIM (brandGold), sonra ÖDEME (nötr). Referans
 * uygulama 'Shop' satırını kazanım satırlarıyla aynı listede ve aynı dille
 * gösteriyor; ALMADIĞIMIZ tam olarak budur.
 */
export function kanallariCoz(item: ItemGercegi, ctx: HaritaBaglami): KanalSatiri[] {
  const secilen = Object.values(KANAL_DEFTERI).filter(tanim => {
    // Kapanmış kohort bir YOL değildir — karta asla çıkmaz.
    if (tanim.talep === 'KAPALI_KOHORT') return false;
    // Bayrağı kapalı/eksik kanal tamamlanamaz bir vaattir.
    if (tanim.talep === 'BAYRAK' && ctx.bayraklar[tanim.bayrak ?? ''] !== true) return false;
    return uyeMi(tanim, item, ctx);
  });

  return secilen
    .sort((a, b) => {
      const ak = kazanimYolu(a) ? 0 : 1;
      const bk = kazanimYolu(b) ? 0 : 1;
      return ak !== bk ? ak - bk : a.sira - b.sira;
    })
    .map(tanim => ({
      id: tanim.id,
      ad: tanim.en.ad,
      satir: tanim.en.satir,
      adTr: tanim.tr.ad,
      satirTr: tanim.tr.satir,
      renkRolu: renkRolu(tanim),
      yuzey: tanim.yuzey,
      kazanim: kazanimYolu(tanim),
    }));
}

/** Hiç yolu olmayan kalem — kart boş kalmaz, DÜRÜST cümleyi gösterir. */
export function yolsuzMu(satirlar: readonly KanalSatiri[]): boolean {
  return satirlar.length === 0;
}

/** Yalnız ödeme yolu olan kalem — kazanım yokluğu SÖYLENİR, ima edilmez. */
export function yalnizOdemeMi(satirlar: readonly KanalSatiri[]): boolean {
  return satirlar.length > 0 && satirlar.every(s => s.renkRolu === 'notr');
}

/**
 * Boş/eksik durum metinleri. "Sakinleştirme" dili YASAK: cümle özür dilemez,
 * MEKANİZMA söyler. Boş bir hücre bir eksiklik değil, henüz yürünmemiş bir
 * yoldur — ve bunu söylemek onu gizlemekten dürüsttür.
 */
export const HARITA_METINLERI = {
  yolsuz: {
    en: { ad: 'No open road', satir: 'This piece sits outside every live pool today.' },
    tr: { ad: 'Açık yol yok', satir: 'Bu parça bugün hiçbir canlı havuzun içinde değil.' },
  },
  yalnizOdeme: {
    en: { ad: 'No earned road', satir: 'Only a paid road today. Nothing here mints proof.' },
    tr: { ad: 'Kazanım yolu yok', satir: 'Bugün yalnız ödeme yolu var. Burada kanıt basılmaz.' },
  },
  sahipOlunan: {
    en: { ad: 'How it came', satir: 'Its own record, written when it arrived.' },
    tr: { ad: 'Nasıl geldi', satir: 'Geldiği anda yazılan kendi kaydı.' },
  },
  /**
   * Sahip olunan ama izi `UNKNOWN` olan kopya. Göçten önce gelen satırların
   * NASIL geldiği hiçbir yerde kayıtlı değil; hepsine bir kanal yazmak KANIT
   * UYDURMAK olurdu ("sahte olamaz"). Kart bunu SÖYLER, boş bırakmaz.
   */
  kokensiz: {
    en: { ad: 'Origin unrecorded', satir: 'It arrived before the ledger did. Nothing is claimed.' },
    tr: { ad: 'Kökeni kayıtsız', satir: 'Defterden önce geldi. Burada bir iddia yok.' },
  },
} as const;

/* ══════════════════════════════════════════════════════════════════════════
 * 5) TÜRETİLMİŞ ÜYELİK KÜMELERİ — config'lerden, elle DEĞİL
 * ═════════════════════════════════════════════════════════════════════════*/

/**
 * Abonelik teslimatının kapsadığı item kodları — `TIER_GRANTS` GÖVDESİNDEN
 * yürünerek çıkarılır. Yeni bir tier içeriği eklendiğinde harita kendiliğinden
 * öğrenir; elle yazılmış bir liste ise sessizce bayatlardı.
 *
 * `p1x` BİLEREK okunmaz: P1X satılmaz ve tip seviyesinde `'0'`dur.
 */
export const TIER_GRANT_KODLARI: ReadonlySet<string> = (() => {
  const kume = new Set<string>();
  for (const paket of Object.values(TIER_GRANTS)) {
    for (const icerik of [paket.firstGrant, paket.monthly]) {
      if (icerik.gold > 0) kume.add('GOLD');
      if (icerik.boostScrolls > 0) kume.add('REFINEMENT_BOOST_SCROLL');
      if (icerik.copyScrolls > 0) kume.add('REFINEMENT_COPY_SCROLL');
      for (const satir of icerik.equipment) kume.add(satir.itemCode);
      for (const satir of icerik.masters) kume.add(satir.itemCode);
    }
  }
  return kume;
})();

/** Kervanın Gold fiyatı olan kodlar — `GOLD_PRICES` anahtarları. */
export const VENDOR_KODLARI: ReadonlySet<string> = new Set(Object.keys(GOLD_PRICES));

/* ══════════════════════════════════════════════════════════════════════════
 * 6) iOS YÜZEY SÖZLEŞMESİ — bu verinin ekranda neye dönüştüğü
 *    (uygulayan hat bunu okur; sözleşme veriyle AYNI dosyada durur ki
 *     ayrışmasın — ayrı bir doküman ilk turda bayatlar)
 * ═════════════════════════════════════════════════════════════════════════*/
/**
 * ── YÜZEY ─────────────────────────────────────────────────────────────────
 * `View/Main/Profile/ProfileSubViews/Inventory.swift` — mevcut liste; satır
 * bileşeni `Components/Inventory/InventoryPageItem.swift`. YENİ EKRAN AÇILMAZ
 * (RDL: "yeni overlay screen yok, mevcut UI nefes alır").
 * Kaç dokunuş: Profil → Envanter → kart = **2 dokunuş**; kanal satırına
 * dokunmak 3. ve SON dokunuştur (varış yüzeyine götürür).
 *
 * ── SAHİP OLUNMAYAN KART ──────────────────────────────────────────────────
 * Aynı `InventoryPageItem` geometrisi, ikon `.opacity(0.45)` + gri tonlama.
 * ⚠ KİLİT İKONU YOK: kilit "kapalı"yı söyler, bizim söylediğimiz şey ŞARTTIR.
 * Altında en çok İKİ kanal satırı görünür, kalanı "+N" ile açılır — kart bir
 * duyuru panosu değil bir künyedir.
 *
 * ── KANAL SATIRI ──────────────────────────────────────────────────────────
 * ·`kazanim == true`  → metin `.brandGold`, solda 2pt brandGold fitil
 * ·`kazanim == false` → metin `.colorTextDark.dimmed()`, fitil YOK, ayırıcı
 *   `hairlineDivider` ile listenin SONUNA konur.
 * İki dil ASLA karışmaz: nötr satır altın bir öğe taşımaz, altın satır nötr
 * bir öğe taşımaz. Renk `renkRolu`dan gelir, ekranda ikinci kez KARAR VERİLMEZ.
 * Dokunma hedefi: satır yüksekliği **≥44pt** (`contentShape(Rectangle())` ile
 * tüm satır); VoiceOver `.accessibilityAddTraits(.isButton)` + etiket
 * `"<ad>. <satir>"`, ipucu `"Opens <yuzey>"`.
 * `yuzey == 'YOK'` olan satır DOKUNULABİLİR DEĞİLDİR (trait de verilmez) —
 * gitmediği bir yeri düğme gibi göstermek yalandır.
 *
 * ── SAHİP OLUNAN KART ─────────────────────────────────────────────────────
 * Aynı hücre KÖKENİ gösterir: `sourceLabel` + `kanitRozeti` ise brandGold
 * mühür (mevcut mastery mührünün grameri — `InventoryPageItem` zaten
 * brandGold kanonunu taşıyor). `kanitRozeti == false` ise mühür BASILMAZ ve
 * `bosDurum == 'KOKENSIZ'` cümlesi düşer.
 *
 * ── ROZET BASKISI (referanstan ALMADIĞIMIZ) ───────────────────────────────
 * Referans tek ekranda 20'den fazla kırmızı "!" basıyor. ALINMADI: bekleyen-iş
 * rozeti bir bilgi değil bir DÜRTÜDÜR. Bu haritada kırmızı nokta YOKTUR —
 * hiçbir kanal satırı "yapılacak iş" olarak işaretlenmez.
 *
 * ── HAREKET ───────────────────────────────────────────────────────────────
 * 🔴 YENİ EFEKT YOK — ve bu bir eksiklik değil, ÖLÇÜMÜN HÜKMÜ.
 * `karne/perf-taban-2026-08-22/OLCUM.md`: dokuz okumanın DOKUZU `OLCULEMEDI`
 * ("TABAN ALINMADI"). Taban yokken görsel maliyet EKLENMEZ.
 * Kullanılan hareket YALNIZ mevcut RDL token'larıdır — yeni sayı icat edilmez:
 *   · "+N" açılışı → `RDLMotion.akici(.reveal) { … }` (220 ms, akordiyon)
 *   · satır varışı → `RDLMotion.staggerDelay(index)` (tavanlı: 6×35 ms = 210 ms)
 *   · basılı-bırak → `RDLMotion.tapIn` / `tapOut`
 * `withAnimation(.easeInOut(duration:))` DOĞRUDAN YAZILMAZ — Reduce Motion
 * kapısını atlar. Reduce Motion: `RDLMotion.honest` yol alan hareketi 120 ms
 * çapraz-geçişe indirir; satırlar KAYMADAN, tam opaklıkta ve TAM METİNLE
 * belirir — dürüst hâl boşluk değildir.
 * `repeatForever` YOKTUR (dolayısıyla `onDisappear` durdurma yükü de yok);
 * bir gün eklenirse `onDisappear` + `disablesAnimations` snap ZORUNLUDUR.
 * PARK EDİLEN: kanıt mührüne altın tarama (sweep). Kare bütçesi ölçülemiyor
 * (taban yok) ⇒ PARK-OLCUM. Taban alındığı gün önce/sonra HUD kanıtıyla
 * değerlendirilir.
 *
 * ── SAHTE ACİLİYET ────────────────────────────────────────────────────────
 * Kartta geri sayım, "son şans", stok sayacı YOKTUR. `CASH_SKU` penceresi
 * kapanınca satır sessizce düşer; ölüm saati bir dürtüye çevrilmez.
 */

