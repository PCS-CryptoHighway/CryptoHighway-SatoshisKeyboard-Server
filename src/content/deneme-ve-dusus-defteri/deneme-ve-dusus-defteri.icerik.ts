/**
 * ═══════════════════════════════════════════════════════════════════════════
 * THE PROVING — SINANMA DEFTERİ · İÇERİK BİLDİRİMİ (2026-09-11)
 * üretim adı (slug): `deneme-ve-dusus-defteri` · tür: yeni-sistem · hat 21.6
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok.
 *   Yalnız İÇERİK + KURAL bildirir ve
 *   `tests/icerik/deneme-ve-dusus-defteri-nobet.test.ts` tarafından okunur.
 *
 * İLKE — "Oran ödenmeden ÖNCE gösterildi; bu sayfa yalnız ikisinin
 *         tuttuğunu denetler."
 *   Her ıska, her likidasyon bir SATIR yazar. Oyuncu ilan edilen oranla
 *   kendi gerçekleşenini karşılaştırabildiği için kayıp ADİL hissedilir ve
 *   bir sonraki deneme tahminle değil KANITLA kurulur.
 *
 * ⚠ AD — ÜRETİM ADI ≠ OYUNCU ADI, İKİSİ AYNI MEKANİKTİR (T18 dersi).
 *   Slug `deneme-ve-dusus-defteri` yürütme planının kalem adıdır. Oyuncuya
 *   görünen ad TEK'tir ve iki dilde aynıdır: **THE PROVING / SINANMA DEFTERİ**.
 *   Ad ölçüldü (canlı `Localizable.strings`, 2026-09-11):
 *     "PROVING"  → EN 1 isabet ve o da KOD YORUMU (satır 1410), oyuncu dizesi 0
 *     "PROVEN"   → 0/0
 *     "TRIAL"    → EN 12 · TR 11 ve İKİSİ DE DOLU: `pulse.source.reforgeTrial`
 *                  = "REFORGE TRIAL" (canlı, ÜCRETLİ/HEDİYE hak mekaniği) +
 *                  `subs.trial.line` (abonelik denemesi) ⇒ "TRIAL" REDDEDİLDİ:
 *                  tek ada iki mekanik asılamaz.
 *     "LEDGER"   → EN 22 · TR 20 (kervan/görev defteri + `gun-defteri` hattının
 *                  DAY LEDGER'ı) ⇒ ikinci bir "… LEDGER" REDDEDİLDİ.
 *     "COUNT"    → EN 119 ⇒ alt toplam başlığı olarak REDDEDİLDİ; yerine
 *                  düz ifade: "SHOWN AND YOURS".
 *   Sonuç dili CANLIDAN alındı, icat EDİLMEDİ: `trade.trial.failed` =
 *   "THE REFORGE DID NOT ANSWER — TRY AGAIN" ve `quest.claim.failTitle` =
 *   "The ledger didn't answer" ⇒ başarı **ANSWERED**, ıska **DID NOT ANSWER**.
 *
 * ═══ İKİ KANAL — İKİSİ DE CANLI, İKİSİ DE BAYRAKSIZ ════════════════════════
 * ① QUANTUM REFORGE — ilan edilen ORANI üreten TEK canlı yer.
 *    `src/app.ts` → `app.use('/refinement', refinementRouter)`
 *    `src/features/refinement/refinement.route.ts` →
 *        `router.post('/refine', validator(RefineItemRequestSchema), refineItemHandler)`
 *        `router.get('/preview/:userItemId', getPreviewHandler)`
 *    Bayrak kapısı YOK — ÖLÇÜLDÜ: `grep -rn "flags\.|_ENABLED"
 *    src/features/refinement/` → **0 isabet** (bu depoda istisna; quest/sezon/
 *    TME/FightArena hepsi bayraklı).
 *    İLAN GERÇEKTEN İLAN EDİLİYOR ve ZAR TAM O SAYIYA ATILIYOR:
 *        `refinement.service.ts` → `calcBaseChance(level)` (:147) →
 *        `const effectiveChance = Math.min(baseChance + equalBonus + totalBoostChance, 100)`
 *        → `const success = zarTutar(effectiveChance)` → `rng() * 100 <= effectiveChance`
 *    Gizli ikinci oran yok; önizleme ile icra AYNI sayıyı kullanır ve sonuç
 *    yükünde `effectiveChance` geri döner (`RefinementResult`).
 *
 * ② TERMİNAL KAPANIŞI — düşüş satırlarını yazan ikinci besleyici.
 *    `prisma/schema.prisma` → `enum ActiveMissionCloseReason { TAKE_PROFIT
 *    STOP_LOSS LIQUIDATION MANUAL SIGNAL_CLOSE }` · `closeReason` · `closePrice`
 *    · `closedAt` · `failureThreshold` (İLAN EDİLEN likidasyon seviyesi)
 *    `src/features/leverage/activeMission/activeMission.service.ts` →
 *        `yuksekSuIsaretiYaz(userId, 'ceremony.firstFall', '1', 'server')`
 *        gerçek `LIQUIDATION` kapanışında (eşik YOK, olay tartışmasız).
 *
 * ═══ 🔴 ZEMİN EKSİK — VE GİZLENMİYOR ═══════════════════════════════════════
 * Reforge BUGÜN hiçbir DENEME KAYDI yazmıyor. Dokunduğu tabloların tamamı
 * (tekilleştirilmiş `tx.`/`prisma.` çağrı listesi): `item` · `userItem` ·
 * `userItemEquipment`. `effectiveChance` hesaplanıyor, zar atılıyor,
 * istemciye dönüyor ve ATILIYOR.
 *
 * TEK KALICI İZ — ve NİYE YETMEZ (ölçüldü, bu commit):
 *   P1X bedeli `withDrawFunds` üzerinden geçtiği için
 *   `model MemoryCoreTransaction` satırı doğuyor:
 *     type=`REFINEMENT_COST` · referenceId=`userItem.id` ·
 *     meta=`{ itemCode, level }` · createdAt
 *   Yani "kaç deneme, hangi seviyede, ne zaman" GERİYE DÖNÜK okunabilir.
 *   AMA `boostItemsUsed` ve `equalLevelBonus` HİÇBİR YERE yazılmıyor
 *   (scroll/kurban `burnItem` ile `userItem`den düşülüyor; eşya için işlem
 *   defteri YOK — şemada yalnız `SubscriptionGrantLog`/`UiErrorLog`/
 *   `MemoryCoreLedger`/`VipPointsLedger`/`VipPerkGrantLog` var, eşya yakma
 *   defteri yok).
 *   ⇒ Seviyeden `calcBaseChance` ile geri hesaplanan oran, scroll ya da
 *     eşit-seviye kurban kullanılmış her denemede GERÇEKTEN GÖSTERİLENDEN
 *     DÜŞÜK çıkar. Geriye dönük satır yazmak "o an sana şu oran gösterildi"
 *     cümlesini YALAN yapardı — tam da bu defterin var oluş sebebini.
 *   ⇒ HÜKÜM: `geriyeDonukYazim = false`. Defter ilk satırını YAZICI
 *     indiği gün yazar ve bunu ekranda SÖYLER (`proving.opened.on`).
 *
 * ⛔ KARANLIK KOMŞULAR (bu adayın ima ettiği üç kanal BUGÜN KAPALI —
 *    hiçbirine yaslanılmadı): `QUESTS_ENABLED` kapalı (`quest.service.ts` →
 *    `if (!flags.QUESTS_ENABLED?.enabled) return { available: false }`) ·
 *    `seed-season.ts` `active: false` + `SEASON_ENABLED` · `TME_ENABLED` +
 *    `TME_STAND_ENABLED` (ÇİFT KARANLIK) — ve tam bu adayın modeli orada
 *    duruyor: `model TmeStandAttempt` (`outcome PENDING|BARREN|RESULTED|VOID`,
 *    `chainIndex`, `heldMs`). "Deneme ve düşüş defteri"nin YARISI zaten
 *    yazılmış ama İKİ kapalı bayrağın arkasında. Bu bildirim ona BAĞLANMAZ:
 *    karanlık bir kapıya bağlanan içerik ölü içeriktir.
 */

// ═══════════════════════════════════════════════════════════════════════════
// 1. SÖZLÜK — kapalı kelime dağarcıkları
// ═══════════════════════════════════════════════════════════════════════════

/** Oyunun KAZANIM kanalları. Kapalı liste (kul-rafi/av-defteri ile aynı küme). */
export type KazanimKanali =
  | 'LFA_DROP'
  | 'LFA_COMBO'
  | 'ODUL'
  | 'ZINCIR'
  | 'STREAK'
  | 'SIRALAMA'
  | 'QUEST'
  | 'HIGHWAY_PASS'
  | 'VIP'
  | 'ETKINLIK'
  | 'REFORGE'
  | 'TERMINAL';

export const KANALLAR: readonly KazanimKanali[] = [
  'LFA_DROP', 'LFA_COMBO', 'ODUL', 'ZINCIR', 'STREAK', 'SIRALAMA',
  'QUEST', 'HIGHWAY_PASS', 'VIP', 'ETKINLIK', 'REFORGE', 'TERMINAL',
] as const;

/**
 * BU HATTIN KULLANDIĞI kanallar — ikisi de canlı ve bayraksız ÖLÇÜLDÜ.
 * Öteki on kanal sözlükte DURUR ama bu hat onlara yaslanmaz; yaslanmadığı
 * nöbetle çivilidir (YASA-2 yalnız bu ikisinin kanıtını arar, ötekileri
 * "kullanılmıyor" diye işaretler).
 */
export const KULLANILAN_KANALLAR: readonly KazanimKanali[] = ['REFORGE', 'TERMINAL'] as const;

/** Görsel dil ayrımı — anayasa: kazanılan ile satın alınan AYNI dili konuşmaz. */
export type GorselDil = 'KAZANIM' | 'SATIN_ALIM' | 'KAYIT';

/** KAZANIM tarafı. `brandGold` = Color.swift `static let brandGold` (FFD700). */
export const KAZANIM_TOKENLARI: readonly string[] = ['brandGold'] as const;

/** SATIN ALIM tarafı — NÖTR. Bu hatta HİÇBİR parça bu dili KULLANMAZ (satış yok). */
export const SATIN_ALIM_TOKENLARI: readonly string[] = ['brandMuted', 'colorTextDark'] as const;

/**
 * KAYIT tarafı — bu hattın gövdesi. Bir SATIR bir ödül DEĞİLDİR; olan şeyin
 * kaydıdır. Ödül gibi giyinirse defter bir vitrine döner.
 * ⚠ `colorTextDark` hem SATIN_ALIM hem KAYIT kümesinde görünür: ikisi de
 *   NÖTR demektir, kesişim ihlal değil ÖZDEŞLİKTİR. Kural şudur: KAYIT
 *   parçası ALTIN giyemez (YASA-3), satın alım parçası da giyemez.
 */
export const KAYIT_TOKENLARI: readonly string[] = ['colorTextDark', 'brandMuted', 'brandCyan'] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 2. KANAL KANITI — VARLIK değil ROL sorgusu
// ═══════════════════════════════════════════════════════════════════════════
/**
 * [[feedback_varlik_sorgusu_kordur]]: "X dosyada geçiyor mu" bir nöbet değil
 * bir süstür. Her kanal için TANIM rolü ve ÇAĞRI rolü AYRI aranır; yorum
 * satırları ayıklanır ([[feedback_yorum_kodu_taklit_eder]]).
 */
export interface KanalKaniti {
  readonly kanal: KazanimKanali;
  /** Kanalın tanımlandığı dosya (repo köküne göreli). */
  readonly tanimDosyasi: string;
  /** O dosyada TANIM rolüyle aranan sembol. */
  readonly tanimSembolu: string;
  /** Kanalın ÇAĞRILDIĞI dosya. */
  readonly cagriDosyasi: string;
  /** Çağrı rolüyle aranan kalıp (parantezli — bir ÇAĞRI olduğu görülsün). */
  readonly cagriKalibi: string;
  /** Bayrak kapısı var mı — ölçülerek doldurulur, iddia edilmez. */
  readonly bayrakli: boolean;
  /** Bayraksızlığın ölçüldüğü dizin (YASA-2 bu dizinde flag sayar). */
  readonly bayrakOlcumDizini: string;
}

export const KANAL_KANITI: readonly KanalKaniti[] = [
  {
    kanal: 'REFORGE',
    tanimDosyasi: 'src/features/refinement/refinement.service.ts',
    tanimSembolu: 'export function calcBaseChance',
    cagriDosyasi: 'src/features/refinement/refinement.service.ts',
    cagriKalibi: 'zarTutar(effectiveChance)',
    bayrakli: false,
    bayrakOlcumDizini: 'src/features/refinement',
  },
  {
    kanal: 'TERMINAL',
    tanimDosyasi: 'prisma/schema.prisma',
    tanimSembolu: 'enum ActiveMissionCloseReason',
    cagriDosyasi: 'src/features/leverage/activeMission/activeMission.service.ts',
    cagriKalibi: "yuksekSuIsaretiYaz(userId, 'ceremony.firstFall'",
    bayrakli: false,
    bayrakOlcumDizini: 'src/features/leverage/activeMission',
  },
] as const;

/** Rota montajı — kanalın CANLI olduğunun ikinci ayağı (route doğumda atanır). */
export const ROTA_KANITI = {
  dosya: 'src/app.ts',
  kalip: "app.use('/refinement', refinementRouter)",
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 3. İLAN TÜRÜ — ÖLÇEK SESSİZ YUVARLAR
// ═══════════════════════════════════════════════════════════════════════════
/**
 * Defterin iki besleyicisi AYNI ŞEKİLLİ ama AYNI BİRİMLİ DEĞİL:
 *   REFORGE  → o an gösterilen şey bir OLASILIK (`effectiveChance`, 0-100)
 *   TERMINAL → o an gösterilen şey bir FİYAT EŞİĞİ (`failureThreshold`)
 * İkisini tek ortalamaya sokmak "%X gösterildi, %Y yaşadın" cümlesini
 * ANLAMSIZ yapardı ([[feedback_olcek_sessiz_yuvarlar]]: farklı ölçekli iki
 * kolon arası geçiş sessiz bir para/anlam hareketidir).
 * ⇒ Alt toplam YALNIZ `ORAN` satırlarını toplar. `ESIK` satırları defterde
 *   TAM OLARAK görünür, ortalamaya GİRMEZ ve bunu ekranda söyler.
 */
export type IlanTuru = 'ORAN' | 'ESIK';

export interface SatirTuru {
  readonly kimlik: string;
  readonly kanal: KazanimKanali;
  readonly ilanTuru: IlanTuru;
  /** Alt toplama (SHOWN AND YOURS) girer mi. */
  readonly altToplamaGirer: boolean;
  /** O an gösterilen sayının sunucudaki kaynağı. */
  readonly ilanKaynagi: string;
  /** Sonucun sunucudaki kaynağı. */
  readonly sonucKaynagi: string;
  readonly adEN: string;
  readonly adTR: string;
  readonly token: string;
  readonly edinim: 'kayit';
  readonly satis: 'satilmaz';
}

export const SATIR_TURLERI: readonly SatirTuru[] = [
  {
    kimlik: 'satir.attempt',
    kanal: 'REFORGE',
    ilanTuru: 'ORAN',
    altToplamaGirer: true,
    ilanKaynagi: 'refinement.service.ts → effectiveChance (Math.min(baseChance + equalBonus + totalBoostChance, 100))',
    sonucKaynagi: 'refinement.service.ts → zarTutar(effectiveChance) → RefinementResult.success',
    adEN: 'ATTEMPT',
    adTR: 'DENEME',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
  },
  {
    kimlik: 'satir.fall',
    kanal: 'TERMINAL',
    ilanTuru: 'ESIK',
    altToplamaGirer: false,
    ilanKaynagi: 'prisma/schema.prisma → ActiveMission.failureThreshold (ilan edilen likidasyon seviyesi)',
    sonucKaynagi: 'prisma/schema.prisma → ActiveMission.closeReason + closePrice + closedAt',
    adEN: 'FALL',
    adTR: 'DÜŞÜŞ',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
  },
] as const;

/**
 * Terminal kapanış sebepleri — şemadaki enum'un BİREBİR aynası (YASA-5 karşılaştırır).
 * `TRAILING_STOP`: M1-D S1-a göçü (2026-09-27, yalnız ekleme) — SK_1 satırının trailing kapanışı.
 * `TRIAL_ENDED`: S2-b' göçü (2026-10-01, yalnız ekleme) — deneme klavyesi bitince SK_1 kapanışı.
 * `LEGEND_LOST`: efsane #8 göçü (2026-10-02, yalnız ekleme) — taht kaybında Satoshi's Keyboard'daki SK_1 kapanışı.
 */
export const KAPANIS_SEBEPLERI: readonly string[] = [
  'TAKE_PROFIT', 'STOP_LOSS', 'LIQUIDATION', 'MANUAL', 'SIGNAL_CLOSE', 'TRAILING_STOP',
  'TRIAL_ENDED', 'LEGEND_LOST',
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 4. ORAN TABLOSU — UYDURULMADI, `calcBaseChance` İLE TARANDI
// ═══════════════════════════════════════════════════════════════════════════
/**
 * Tarama: 0..11009 (refine edilebilir 11.010 iç seviye), bu commit.
 * Kaynak fonksiyon `refinement.service.ts:147` — sayı DEĞİŞMEDİ, okundu.
 */
export const ORAN_MERDIVENI = {
  /** `if (level < STANDARD_MAX) return 100` — STANDARD_MAX = 10. */
  ilkSatirIcSeviyesi: 10,
  /** Altında ıska MATEMATİKSEL OLARAK İMKÂNSIZ: 0..9 arası her reforge %100. */
  garantiliUstSinir: 9,
  /** Seviye 10'da ilan edilen ilk <100 oran. */
  ilkYuzAltiOran: 99,
  /** Tabana (Math.max(chance, 25)) ilk değen seviye — ölçüldü: 1001. */
  tabanaIlkDegenSeviye: 1001,
  tabanOran: 25,
  /** Ancient +0 ve Primal +0 düz %25 (ölçüldü). */
  ancientSifir: 1010,
  primalSifir: 11010,
} as const;

/**
 * GARANTİ MERDİVENİ — eşit-seviye kurbanla (+50) kaç Boost Scroll (+5 her biri)
 * %100'e ulaştırıyor. 11.010 seviyenin tamamı tarandı; ULAŞILAMAZ seviye 0.
 * Bu tablo `refinement.service.ts:30-45` mühürlü ölçümüyle BİREBİR aynıdır
 * (nöbet ikisini karşılaştırmaz — orada yorum, burada veri; ama sayılar
 * bağımsız olarak yeniden tarandı ve tuttu).
 */
export const GARANTI_MERDIVENI: readonly { scroll: number; seviyeSayisi: number }[] = [
  { scroll: 0, seviyeSayisi: 667 },
  { scroll: 1, seviyeSayisi: 66 },
  { scroll: 2, seviyeSayisi: 67 },
  { scroll: 3, seviyeSayisi: 67 },
  { scroll: 4, seviyeSayisi: 67 },
  { scroll: 5, seviyeSayisi: 10076 },
] as const;

export const GARANTI_TOPLAM_SEVIYE = 11010;
/** 5 scroll olmadan %100'e ulaşamayan seviyelerin payı — TÜM Ancient + TÜM Primal. */
export const BES_SCROLL_PAYI_YUZDE = 91.5;

// ═══════════════════════════════════════════════════════════════════════════
// 5. KAZANIM EĞRİSİ — DEFTER GÜNLE DEĞİL RİSKLE AÇILIR
// ═══════════════════════════════════════════════════════════════════════════
/**
 * ① İLK SATIR iç seviye 10'da mümkün olur. Yeni oyuncunun defteri BOŞ doğar
 *    ve bu DÜRÜSTTÜR: altında ıska imkânsız.
 * ② İLK ANLAMLI SAPMA seviye 1001'de (taban %25).
 * ③ SATIR KAÇINILMAZ OLUR: Ancient'a giren ve tam scroll stoğu olmayan
 *    oyuncu ıskayı SEÇMEZ, KARŞILAR (%91,5).
 * ④ ALT TOPLAM n merdiveniyle açılır — aşağıda.
 * ⑤ TERMİNAL tarafı EŞİKSİZ: ilk likidasyon ilk satırı yazar.
 */

/**
 * 🔴 ADAYIN EN BÜYÜK TUZAĞI — VE SAYIYLA KAPATILMASI.
 *
 * %25 ilan edilen oranda 4 denemede 0 başarı olasılığı **0,3164** — yani
 * DÜRÜST bir sistemde her üç oyuncudan biri. O oyuncu "gösterilen %25 ·
 * senin %0" satırını görürse defter kendi gerekçesini ("kayıp adil
 * hissedilir") TERSİNE çevirir: şeffaflık aleti bir kazık kanıtına dönüşür.
 *
 * ⇒ Alt toplam KÜÇÜK N'DE YÜZDE YAZMAZ. Eşikler binom %95 aralığının yarım
 *   genişliğinden (1,96·√(p(1−p)/n), p=0,25) TÜRETİLDİ, seçilmedi; nöbet
 *   formülü YENİDEN HESAPLAR ve buradaki n'in bandı sağlayan EN KÜÇÜK tam
 *   sayı olduğunu doğrular ([[feedback_ham_sayi_yaniltir]]).
 */
export interface SayimKademesi {
  readonly kimlik: string;
  readonly enAzDeneme: number;
  /** Binom %95 yarım genişliği (puan). Nöbet yeniden hesaplar. */
  readonly bantPuan: number;
  readonly yuzdeGoster: boolean;
  /** "kanıt" dilini kullanabilir mi. */
  readonly kanitDili: boolean;
  readonly enMetin: string;
  readonly trMetin: string;
  readonly kanal: KazanimKanali;
  readonly token: string;
  readonly edinim: 'kayit' | 'kazanilan';
  readonly satis: 'satilmaz';
}

export const SAYIM_MERDIVENI: readonly SayimKademesi[] = [
  {
    kimlik: 'sayim.ham',
    enAzDeneme: 1,
    bantPuan: 0,
    yuzdeGoster: false,
    kanitDili: false,
    enMetin: '%1$d attempts · %2$d answered. Too few to average — a percentage here would be noise, not a measurement.',
    trMetin: '%1$d deneme · %2$d karşılık. Ortalama için az — buradaki bir yüzde ölçüm değil gürültü olurdu.',
    kanal: 'REFORGE',
    token: 'brandMuted',
    edinim: 'kayit',
    satis: 'satilmaz',
  },
  {
    kimlik: 'sayim.okuma',
    enAzDeneme: 19,
    bantPuan: 20,
    yuzdeGoster: true,
    kanitDili: false,
    enMetin: 'Shown %1$d%% · yours %2$d%% · %3$d attempts. At this count the reading carries ±%4$d points.',
    trMetin: 'Gösterilen %%%1$d · senin %%%2$d · %3$d deneme. Bu sayıda okuma ±%4$d puan taşır.',
    kanal: 'REFORGE',
    token: 'brandCyan',
    edinim: 'kayit',
    satis: 'satilmaz',
  },
  {
    kimlik: 'sayim.daraltilmis',
    enAzDeneme: 33,
    bantPuan: 15,
    yuzdeGoster: true,
    kanitDili: false,
    enMetin: 'Shown %1$d%% · yours %2$d%% · %3$d attempts. ±%4$d points.',
    trMetin: 'Gösterilen %%%1$d · senin %%%2$d · %3$d deneme. ±%4$d puan.',
    kanal: 'REFORGE',
    token: 'brandCyan',
    edinim: 'kayit',
    satis: 'satilmaz',
  },
  {
    kimlik: 'sayim.kanit',
    enAzDeneme: 73,
    bantPuan: 10,
    yuzdeGoster: true,
    kanitDili: true,
    enMetin: 'Shown %1$d%% · yours %2$d%% · %3$d attempts. ±%4$d points — this is evidence now, not an impression.',
    trMetin: 'Gösterilen %%%1$d · senin %%%2$d · %3$d deneme. ±%4$d puan — bu artık izlenim değil kanıt.',
    kanal: 'REFORGE',
    token: 'brandGold',
    edinim: 'kazanilan',
    satis: 'satilmaz',
  },
  {
    kimlik: 'sayim.sicil',
    enAzDeneme: 289,
    bantPuan: 5,
    yuzdeGoster: true,
    kanitDili: true,
    enMetin: 'Shown %1$d%% · yours %2$d%% · %3$d attempts. ±%4$d points.',
    trMetin: 'Gösterilen %%%1$d · senin %%%2$d · %3$d deneme. ±%4$d puan.',
    kanal: 'REFORGE',
    token: 'brandGold',
    edinim: 'kazanilan',
    satis: 'satilmaz',
  },
] as const;

/** Nöbetin formülü yeniden hesaplarken kullandığı sabitler — ikinci kopya değil TEK kaynak. */
export const BANT_PARAMETRELERI = {
  /** Tabana oturmuş ilan edilen oran; en geniş belirsizlik ORADA. */
  p: 0.25,
  /** %95 iki yönlü normal yaklaşım. */
  z: 1.96,
} as const;

/** Küçük N'in neden yasaklandığının SAYISI — ekranda da geçer (`proving.why.small`). */
export const KUCUK_N_KANITI = {
  deneme: 4,
  ilanEdilenOran: 25,
  sifirBasariOlasiligi: 0.3164,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 6. GERİYE DÖNÜK YAZIM — YASAK, SEBEBİ YAZILI
// ═══════════════════════════════════════════════════════════════════════════
export const GECMIS_KURALI = {
  geriyeDonukYazim: false,
  /**
   * Defter AÇILMADAN önceki tek kalıcı iz. Bugün de duruyor; değişen şey,
   * yanına bir defterin eklenmiş olması.
   */
  mevcutIz: 'MemoryCoreTransaction type=REFINEMENT_COST · referenceId=userItem.id · meta={itemCode, level}',
  /**
   * 🔴 GERİYE DÖNÜK YAZIMI İMKÂNSIZ KILAN İKİ ALAN.
   *
   * ⚠ 2026-09-12'DE ANLAMI DEĞİŞTİ, ADI DEĞİL. Eskiden bu iki alan HİÇBİR
   *   YERE yazılmıyordu. Sınanma defteri (`UserReforgeAttempt`) inince
   *   BUGÜNDEN İTİBAREN yazılmaya başladılar — ama DEFTERİN AÇILIŞINDAN
   *   ÖNCEKİ denemeler için hâlâ hiçbir yerde YOKLAR ve asla olmayacaklar.
   *   Yasağın sebebi işte o geçmiştir; bugünü değil DÜNÜ anlatır.
   *
   * ⇒ Nöbet bu alanların TEK YAZICISININ defterin kendisi olduğunu ölçer.
   *   İkinci bir yazıcı doğarsa (bir backfill betiği, bir "onarım" işi)
   *   yasa KIRILIR — çünkü uydurulmuş bir geçmiş GERÇEK gibi görünür.
   */
  eksikAlanlar: ['boostItemsUsed', 'equalLevelBonus'] as readonly string[],
  /** O iki alanı yazabilen TEK yer. Başka bir yazıcı = uydurulmuş geçmiş. */
  tekYazici: 'userReforgeAttempt',
  sebep:
    'Seviyeden calcBaseChance ile geri hesaplanan oran, scroll ya da esit-seviye kurban ' +
    'kullanilmis her denemede gercekten gosterilenden DUSUK cikar. Geriye donuk satir ' +
    '"o an sana su oran gosterildi" cumlesini yalan yapardi. Defter 2026-09-12de acildi; ' +
    'o tarihten ONCEKI denemeler icin bu iki alan hicbir yerde YOK ve asla olmayacak.',
  /** Defterin kendi açılış tarihini söylemesi ZORUNLU. */
  acilisTarihiniSoyler: true,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 7. METİNLER — EN kanonik, TR paritesi tam
// ═══════════════════════════════════════════════════════════════════════════
export interface Metin {
  readonly kimlik: string;
  readonly anahtar: string;
  readonly enMetin: string;
  /** `null` yalnız [K] mantralarında: TR'de AYNEN EN kalır. */
  readonly trMetin: string | null;
  readonly kanal: KazanimKanali;
  readonly token: string;
  readonly edinim: 'kayit' | 'kazanilan';
  readonly satis: 'satilmaz';
  /** Defterin hiçbir parçası bir kapının ardına konamaz. */
  readonly kilit: 'kilitlenemez';
  /**
   * `edinim === 'kazanilan'` ise ZORUNLU: bu parça NASIL kazanılır.
   * Altın giyen her şey bir kazanım tarifi taşımak zorundadır; taşımayan
   * altın "kanalsız içerik"tir (YASA-3b).
   */
  readonly kazanimTarifiEN?: string;
}

export const METINLER: readonly Metin[] = [
  // ── başlık + kabuk ──────────────────────────────────────────────────────
  {
    kimlik: 'baslik',
    anahtar: 'proving.title',
    enMetin: 'THE PROVING',
    trMetin: 'SINANMA DEFTERİ',
    kanal: 'REFORGE',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'altbaslik',
    anahtar: 'proving.subtitle',
    enMetin: 'Every attempt and every fall, in the numbers you were shown.',
    trMetin: 'Her deneme ve her düşüş, sana gösterilen sayılarla.',
    kanal: 'REFORGE',
    token: 'brandMuted',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'acilis',
    anahtar: 'proving.opened.on',
    enMetin: 'This ledger opened on %@. Nothing before that date was recorded, so nothing before it is shown.',
    trMetin: 'Bu defter %@ tarihinde açıldı. O tarihten öncesi kaydedilmedi, o yüzden gösterilmiyor.',
    kanal: 'REFORGE',
    token: 'brandMuted',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  // ── satır grameri ───────────────────────────────────────────────────────
  {
    kimlik: 'satir.attempt.baslik',
    anahtar: 'proving.row.attempt',
    enMetin: '%1$@ · shown %2$d%% · %3$@ burned · %4$@',
    trMetin: '%1$@ · gösterilen %%%2$d · %3$@ yakıldı · %4$@',
    kanal: 'REFORGE',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'satir.sonuc.olumlu',
    anahtar: 'proving.result.answered',
    enMetin: 'ANSWERED',
    trMetin: 'KARŞILIK VERDİ',
    kanal: 'REFORGE',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'satir.sonuc.olumsuz',
    anahtar: 'proving.result.unanswered',
    enMetin: 'DID NOT ANSWER',
    trMetin: 'KARŞILIK VERMEDİ',
    kanal: 'REFORGE',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'satir.fall.baslik',
    anahtar: 'proving.row.fall',
    enMetin: '%1$@ · threshold %2$@ · closed at %3$@ · %4$@',
    trMetin: '%1$@ · eşik %2$@ · kapanış %3$@ · %4$@',
    kanal: 'TERMINAL',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  // ── alt toplam başlığı + ölçek uyarısı ──────────────────────────────────
  {
    kimlik: 'alttoplam.baslik',
    anahtar: 'proving.foot.title',
    enMetin: 'SHOWN AND YOURS',
    trMetin: 'GÖSTERİLEN VE SENİN',
    kanal: 'REFORGE',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'alttoplam.olcek',
    anahtar: 'proving.foot.scope',
    enMetin: 'Falls are listed but not averaged here: a liquidation threshold is a price, not a rate. Two scales do not share one average.',
    trMetin: 'Düşüşler listelenir ama buraya ortalanmaz: likidasyon eşiği bir fiyattır, bir oran değil. İki ölçek tek ortalamayı paylaşmaz.',
    kanal: 'TERMINAL',
    token: 'brandMuted',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'alttoplam.kucukn',
    anahtar: 'proving.why.small',
    enMetin: 'At a shown rate of %1$d%%, four attempts end with nothing answered about one time in three. That is the rate working, not failing.',
    trMetin: 'Gösterilen %%%1$d oranda, dört deneme yaklaşık üç kezden birinde hiç karşılık vermeden biter. Bu oranın çalışmasıdır, bozulması değil.',
    kanal: 'REFORGE',
    token: 'brandMuted',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  // ── DOSYA ───────────────────────────────────────────────────────────────
  {
    kimlik: 'dosya.baslik',
    anahtar: 'proving.file.title',
    enMetin: 'THE FILE',
    trMetin: 'DOSYA',
    kanal: 'TERMINAL',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'dosya.ne.bitirdi',
    anahtar: 'proving.file.ended',
    enMetin: 'What ended it: %@',
    trMetin: 'Bitiren şey: %@',
    kanal: 'TERMINAL',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'dosya.esik',
    anahtar: 'proving.file.threshold',
    enMetin: 'The threshold you were shown: %@',
    trMetin: 'Sana gösterilen eşik: %@',
    kanal: 'TERMINAL',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'dosya.sapma',
    anahtar: 'proving.file.drift',
    enMetin: 'How far past it went: %@',
    trMetin: 'Ne kadar aşıldı: %@',
    kanal: 'TERMINAL',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  // ── DÜZELTME (antrenman reçetesi) ───────────────────────────────────────
  {
    kimlik: 'duzeltme.baslik',
    anahtar: 'proving.correction.title',
    enMetin: 'THE CORRECTION',
    trMetin: 'DÜZELTME',
    kanal: 'TERMINAL',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'duzeltme.esik',
    anahtar: 'proving.correction.threshold',
    enMetin: 'The threshold was crossed by %@. The next one is set, not guessed: widen the distance or cut the size.',
    trMetin: 'Eşik %@ kadar aşıldı. Bir sonraki tahminle değil ölçüyle kurulur: mesafeyi aç ya da boyu kes.',
    kanal: 'TERMINAL',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'duzeltme.oran',
    anahtar: 'proving.correction.rate',
    enMetin: 'You committed at %1$d%%. The same item reaches 100%% with an equal-level sacrifice and %2$d boost scrolls — the preview says so before you pay.',
    trMetin: 'Bu denemeye %%%1$d ile girdin. Aynı parça eşit seviyeli bir kurban ve %2$d boost scroll ile %%100\'e ulaşır — önizleme bunu ödemeden önce söyler.',
    kanal: 'REFORGE',
    token: 'colorTextDark',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  // ── BOŞ DURUM — ÇAĞRISIZ ────────────────────────────────────────────────
  {
    kimlik: 'bos.defter',
    anahtar: 'proving.empty.body',
    enMetin: 'Nothing has gone wrong yet — and that is a fact about the ladder, not about you. Below Paragon every reforge is announced at 100%% and answered at 100%%. The first line waits at the first rate under 100.',
    trMetin: 'Henüz ters giden bir şey yok — ve bu merdivenle ilgili bir gerçek, seninle değil. Paragon altında her reforge %%100 ilan edilir ve %%100 karşılık verir. İlk satır, 100\'ün altındaki ilk oranda bekliyor.',
    kanal: 'REFORGE',
    token: 'brandMuted',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  {
    kimlik: 'bos.dusus',
    anahtar: 'proving.empty.falls',
    enMetin: 'No falls recorded. A position that closes at your own hand is not a fall and is not written here.',
    trMetin: 'Kayıtlı düşüş yok. Kendi elinle kapattığın bir pozisyon düşüş değildir ve buraya yazılmaz.',
    kanal: 'TERMINAL',
    token: 'brandMuted',
    edinim: 'kayit',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
  },
  // ── MANTRALAR [K] — imzasız, TR'de AYNEN EN ─────────────────────────────
  {
    kimlik: 'mantra.oran',
    anahtar: 'proving.mantra.rate',
    enMetin: 'The rate was shown before it was paid. This page only checks that the two agree.',
    trMetin: null,
    kanal: 'REFORGE',
    token: 'brandGold',
    edinim: 'kazanilan',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
    kazanimTarifiEN: 'Write the first line: commit one reforge at a shown rate under 100%.',
  },
  {
    kimlik: 'mantra.satir',
    anahtar: 'proving.mantra.line',
    enMetin: 'A line is written by risk, not by loss.',
    trMetin: null,
    kanal: 'TERMINAL',
    token: 'brandGold',
    edinim: 'kazanilan',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
    kazanimTarifiEN: 'Have one position close on its own announced threshold.',
  },
  {
    kimlik: 'mantra.sayi',
    anahtar: 'proving.mantra.count',
    enMetin: 'Four attempts is weather. Nineteen is a reading. Seventy-three is evidence.',
    trMetin: null,
    kanal: 'REFORGE',
    token: 'brandGold',
    edinim: 'kazanilan',
    satis: 'satilmaz',
    kilit: 'kilitlenemez',
    kazanimTarifiEN: 'Reach nineteen recorded attempts — the count at which a reading is allowed to exist.',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 8. YASAK SÖZLÜKLER
// ═══════════════════════════════════════════════════════════════════════════
/** Sahte aciliyet — anayasa: geri sayım / "son şans" dili YASAK. */
export const YASAK_ACILIYET: readonly string[] = [
  'last chance', 'son şans', 'son sans', 'hurry', 'acele', 'expires in',
  'ends in', 'countdown', 'geri sayım', 'geri sayim', 'only today',
  'sadece bugün', 'sadece bugun', 'limited time', 'süre doluyor', 'sure doluyor',
] as const;

/**
 * KUMAR SÖZLÜĞÜ — bu hattın kendi yasağı. Reforge ilan edilen oranlı bir
 * YÜKSELTME yoludur; gacha DEĞİLDİR. Şans dili onu kumar gibi çerçeveler ve
 * "loot box/gacha yok" beyanını görsel olarak çürütür. "Pity" ve "due"
 * ayrıca REDDEDİLDİ: ikisi de rastgeleliğin sattığı TESELLİDİR.
 */
export const YASAK_KUMAR: readonly string[] = [
  'lucky', 'unlucky', 'luck', 'jackpot', 'gamble', 'wager', 'bet on',
  'pity', 'you are due', 'youre due', 'fortune favors', 'roll the dice',
  'şanslı', 'sansli', 'şanssız', 'sanssiz', 'şans', 'kumar', 'bahis',
] as const;

/** Sakinleştirme dili — bu depoda nöbeti var; defter teselli etmez, sayar. */
export const YASAK_SAKINLESTIRME: readonly string[] = [
  "don't worry", 'dont worry', 'endişelenme', 'endiselenme', 'no big deal',
  'sorun değil', 'sorun degil', 'acelesi yok', 'take it easy', 'it happens',
  'these things happen', 'üzülme', 'uzulme',
] as const;

/** Satış/kilit sözlüğü — defterde HİÇBİR yerde geçemez. */
export const YASAK_SATIS: readonly string[] = [
  'buy', 'purchase', 'subscribe', 'upgrade to', 'premium', 'unlock for',
  'satın al', 'satin al', 'abone ol', 'paket al', 'kilidi aç', 'kilidi ac',
] as const;

/** Referans IP'si — alınmayacak özel isimler/mekanikler (metinde de kodda da). */
export const YASAK_IP: readonly string[] = [
  'replay', 'match replay', 'dossier', 'power score', 'battle log',
  'combat power', 'mvp', 'kda', 'season pass tier list',
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 9. HAREKET — ÖLÇÜLMEDEN MALİYET EKLENMEZ
// ═══════════════════════════════════════════════════════════════════════════
/**
 * Perf tabanı (karne/perf-taban-2026-08-22/OLCUM.md, build 360): min 107 fps ·
 * hitch ORT 14,5 ms/s ⇒ taban alındı ve KIRMIZI (kapı 110/5). Bu hattın
 * SÜREKLİ maliyeti 0 ms: Timer yok · per-frame iş yok · rolling-number yok ·
 * repeatForever yok. Ölçülmemiş iki tek-atış geçiş PARK edilir, statik hâl
 * gönderilir — ve statik hâl Reduce Motion hâliyle AYNIDIR (dürüst).
 */
export type HareketDurumu = 'URETILDI' | 'PARK-OLCUM';

export interface HareketAni {
  readonly kimlik: string;
  /** RDLMotion sözlüğünden bir ad ya da 'yok'. */
  readonly token: string;
  /** Yol alıyor mu (Reduce Motion kapısı travel=true'da devreye girer). */
  readonly travel: boolean;
  readonly reduceMotion: string;
  readonly yasamDongusu: string;
  /** Ana iş parçacığında SÜREKLİ maliyet (ms). Bu hatta hepsi 0. */
  readonly sureklilikMs: number;
  /** Tek-atış süre tavanı (ms). Ölçülmemişse durum PARK-OLCUM olmalı. */
  readonly tekAtisMs: number;
  readonly durum: HareketDurumu;
  /** 'ceremony' sınıfı an sayısı — bu hatta 0 (kutlama üretilmez). */
  readonly ceremony: boolean;
}

export const HAREKET_ANLARI: readonly HareketAni[] = [
  {
    kimlik: 'hareket.sayfa',
    token: 'yok',
    travel: false,
    reduceMotion: 'aynı — sayfa statik açılır, giriş animasyonu yok',
    yasamDongusu: 'yok (tek çizim)',
    sureklilikMs: 0,
    tekAtisMs: 0,
    durum: 'URETILDI',
    ceremony: false,
  },
  {
    kimlik: 'hareket.satir.acilis',
    token: 'RDLMotion.reveal',
    travel: true,
    reduceMotion: 'RDLMotion.honest(.reveal) → 120 ms çapraz geçiş; dosya yol almaz, metin görünür. VARSAYILAN STATİK.',
    yasamDongusu: '220 ms tek-atış, tekrar yok, onDisappear gerekmez (repeatForever yok)',
    sureklilikMs: 0,
    tekAtisMs: 220,
    durum: 'PARK-OLCUM',
    ceremony: false,
  },
  {
    kimlik: 'hareket.alttoplam.kademe',
    token: 'RDLMotion.state',
    travel: false,
    reduceMotion: 'aynen (renk/opaklık; honest(travel:false) dokunmaz). VARSAYILAN STATİK.',
    yasamDongusu: '140 ms tek-atış; eşik geçişi SAYFA AÇILIŞINDA okunur, canlı sayaçla değil',
    sureklilikMs: 0,
    tekAtisMs: 140,
    durum: 'PARK-OLCUM',
    ceremony: false,
  },
] as const;

/**
 * RDLMotion sözlüğü — `CryptoHighway/Extensions&Enums/RDLMotion.swift` içinden
 * OKUNDU (2026-09-11). Nöbet token'ların bu kümede olduğunu doğrular.
 */
export const RDL_MOTION_SOZLUGU: readonly string[] = [
  'yok', 'RDLMotion.tapIn', 'RDLMotion.tapOut', 'RDLMotion.state',
  'RDLMotion.reveal', 'RDLMotion.panel', 'RDLMotion.arrive', 'RDLMotion.ceremony',
] as const;

/**
 * KUTLAMA ÜRETİLMEZ — ve bu bir eksik değil bir HÜKÜM.
 * n=19 ya da n=73 eşiği "yeterince ıska biriktirdin" demektir. Onu bir
 * kutlamaya bağlamak ıskayı ÖDÜLLENDİRMEK olurdu; blok bir sonraki açılışta
 * sessizce farklı okur. PnLCelebrationOverlay grameri bu hatta ÇAĞRILMAZ.
 */
export const KUTLAMA_KURALI = {
  yeniKutlama: false,
  achievementHostaBaglanir: false,
  izoleSes: false,
  sebep: 'Iska biriktirmek bir kazanim degildir; esik gecisi sessizdir.',
} as const;

/** LFA DONUK — bu hat LFA'nın ETRAFINDA durur, İÇİNE girmez. */
export const LFA_ETKISI = {
  combo: 'yok',
  drop: 'yok',
  tier: 'yok',
  siralama: 'yok',
  quantum: 'yok',
  pasif: 'yok',
  tapZone: 'sıfır temas',
  not: 'Reforge oranlari OKUNUR, degistirilmez. refinement.service.ts bu hat tarafindan DUZENLENMEZ.',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 10. UX SÖZLEŞMESİ
// ═══════════════════════════════════════════════════════════════════════════
export const UX = {
  okumaYuzeyi: 'Profile › THE PROVING (yeni ekran)',
  dokunusSayisi: 2,
  /** Satıra basınca DOSYA açılır — satırın kendisi bir düğmedir. */
  satirHedefAlaniPt: 44,
  voiceOverRolu: 'düğme',
  voiceOverSatir: 'Open the file for this attempt. Shown %1$d percent. %2$@.',
  bosDurumCagrisi: null as string | null,
  bosDurumSebebi:
    'Bos durum CTA TASIMAZ. Reforge\'a yonlendirmek P1X + Gold + Boost Scroll ' +
    'harcamaya yonlendirmektir ve Boost Scroll UCRETLI raylarda satiliyor ' +
    '(packdefinition.seed.json + subscription-grant.service.ts). Bir defterin ' +
    'bos sayfasi bir satis yuzeyi olamaz.',
  /** Giriş noktaları — Reforge/Terminal ayakları ÇAKIŞMA yüzünden park. */
  parkEdilenGirisler: [
    'Reforge sonuç sayfası altbilgisi (çakışma: "Reforge bedel/getiri ekranları")',
    'Terminal kapanış kartı altbilgisi (çakışma: "ödül/kutlama overlay tetiği")',
  ] as readonly string[],
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 11. SATIŞ — İSTİSNA ARANMADI
// ═══════════════════════════════════════════════════════════════════════════
/**
 * (a) Defter oyuncunun KENDİ yenilgisinin kaydıdır — İ1 `mac-kaydini-cozumleme`
 *     hükmü: "kendi yenilgisinin kaydını görmek satılacak bir şey değil,
 *     zaten kazanılmış bir şeydir".
 * (b) Kendi düşüşünü görmeyi bir kapının ardına koymak "zorluk gizlenemez"
 *     hükmünü çiğner.
 * (c) "İlan edilen oran vs gerçekleşen" satırını satmak ŞEFFAFLIĞI ürüne
 *     çevirirdi: oranın doğruluğunu ödeyene kanıtlayıp ödemeyene
 *     kanıtlamamak. Bu, "%100 garantili Quantum Reforge" beyanının
 *     denetlenebilirliğini PARALI hâle getirir.
 * Kısaltılmış/bulanık defter gösterip "tamamını aç" diye satmak da YASAK
 * (sahte kıtlık). P1X'e hiç dokunulmuyor.
 * MONEY IN bağı DOLAYLI: bu bir SATIŞ değil TUTUNDURMA kalemidir (× Tekrar).
 */
export const SATIS_KURALI = {
  satilir: false,
  kilitlenebilir: false,
  bulaniklastirilabilir: false,
  moneyInRolu: 'TUTUNDURMA',
  p1xDokunusu: 'yok',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 12. KOPYALANMAYACAKLAR — referanstan neyi ALMADIK, NİYE
// ═══════════════════════════════════════════════════════════════════════════
export interface Kopyalanmayan {
  readonly kimlik: string;
  readonly ne: string;
  readonly niye: string;
}

export const KOPYALANMAYANLAR: readonly Kopyalanmayan[] = [
  {
    kimlik: 'mac-video-tekrari',
    ne: 'Maç VİDEO TEKRARI + 30 günlük saklama (IMG_3438)',
    niye: 'Kayit/oynatma icin taban olcumumuz yok; olculemeyen maliyet eklenmez. Yerine sayisal iz.',
  },
  {
    kimlik: 'rakip-kunyesi',
    ne: 'Rakibin künyesinin tek seferde açılması / satın alınması',
    niye: 'Aksi halde "rakip okuma" bir beceri degil bir urun olurdu. Oynadikca kademe kademe acilir.',
  },
  {
    kimlik: 'defter-kilidi',
    ne: 'Defteri abonelik/paket arkasına koymak',
    niye: 'Kendi yenilgisini gormeyi kapinin ardina koymak zorlugu GIZLEMEKtir.',
  },
  {
    kimlik: 'guc-sayilari',
    ne: 'Referansın stat panelindeki rakip güç sayıları',
    niye: 'Bizde skor cigdir; kiyas carpanla degil eylem sayisiyla yapilir.',
  },
  {
    kimlik: 'pity-sayaci',
    ne: 'Pity / "artık gelmesi lazım" sayacı',
    niye: 'Rastgeleligin sattigi teselli. Bizim yolumuz %100 garantili ve ILAN EDILMIS.',
  },
  {
    kimlik: 'telafi-bonusu',
    ne: 'Üst üste ıska sonrası "telafi bonusu" / kayıp serisi indirimi',
    niye: 'Zorlugu geri satmak olurdu; erteleme kolayligi da satilamaz.',
  },
  {
    kimlik: 'baskasinin-defteri',
    ne: 'Başkalarının ıska/düşüş sıralaması, herkese açık yenilgi tablosu',
    niye: 'Defter SENIN. Baskasinin dususunu vitrine koymak bag degil utanc uretir.',
  },
  {
    kimlik: 'ozel-isimler',
    ne: 'Referansın karakter/şehir/hamle adları ve ikonografisi',
    niye: 'IP alinmaz; alinan sey MEKANIZMA ve ILKEDIR.',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 13. KALAN — üretilmeyen ne var ve NİYE (gizlenmiyor)
// ═══════════════════════════════════════════════════════════════════════════
export interface ParkKalemi {
  readonly kimlik: string;
  readonly ne: string;
  readonly tur: 'PARK-UC' | 'PARK-OLCUM' | 'PARK-YUZEY-CAKISMA' | 'PARK-READER';
  readonly sebep: string;
}

export const PARK_KALEMLERI: readonly ParkKalemi[] = [
  {
    kimlik: 'park.yazici',
    ne: 'model ProvingLine { userId, kanal, ilanTuru, ilanDegeri, sonuc, yakilanP1x, yakilanGold, boostSayisi, esitKurban, referansId, olusmaAni }',
    tur: 'PARK-UC',
    sebep:
      'Reforge bugun hicbir deneme kaydi yazmiyor. Yeni tablo + migration prod deploy ' +
      'ister; ayrica yazma noktasi refinement.service.ts icindedir ve o dosya CAKISMA ' +
      'listesindeki "Boost Scroll ekonomisi" ile ayni govdededir. Sahte kablo cekilmedi ' +
      '(kod canlida != calisti).',
  },
  {
    kimlik: 'park.terminal.yazici',
    ne: 'ActiveMission kapanışında düşüş satırı yazımı (closeReason + failureThreshold + closePrice)',
    tur: 'PARK-UC',
    sebep:
      'Alanlar SEMADA VAR ve dolu; eksik olan sey satiri PROVING icin okunabilir kilan ' +
      'uctur. Ayni migration ile iner.',
  },
  {
    kimlik: 'park.giris.reforge',
    ne: 'Reforge sonuç sayfasından deftere giriş',
    tur: 'PARK-YUZEY-CAKISMA',
    sebep: 'Reforge bedel/getiri ekranlari baska bir hattin elinde (cakisma listesi).',
  },
  {
    kimlik: 'park.hareket',
    ne: 'reveal / state tek-atış geçişleri',
    tur: 'PARK-OLCUM',
    sebep: 'Perf tabani KIRMIZI (107 fps · 14,5 ms/s) ve bu sayfada ONCE/SONRA olcumu yok.',
  },
] as const;

/** Bu bildirimin bugünkü hâli — tek cümlede. */
export const DURUM =
  'URETILDI-ICERIK+UX · PARK-OLCUM (iki tek-atis gecis) · PARK-UC (satir yazicisi + migration)';
