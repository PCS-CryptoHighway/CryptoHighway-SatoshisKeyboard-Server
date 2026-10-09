/**
 * ═══════════════════════════════════════════════════════════════════════════
 * AV DEFTERİ — THE HUNT LEDGER · İÇERİK BİLDİRİMİ (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok ·
 *   worker yok. Yalnız İÇERİK + KURAL bildirir ve
 *   `tests/icerik/av-defteri-nobet.test.ts` tarafından okunur. Burada üretim
 *   kodu YOKTUR, üretimin ŞARTNAMESİ vardır.
 *
 * İLKE — "Rastgeleliğin üstüne oyuncunun kendi iradesi konur."
 *   Ulaşamadığın şey bir duvar değil bir PUSULADIR. Defter niyeti KAYDEDER:
 *   hedefi sen bildirirsin, mesafe hedefin kendi dilinde konuşur, ve
 *   kazanılmış bir teslim anı geldiğinde havuz senin ilan ettiğin ailenin
 *   lehine DARALIR. Daralma bir şans değil bir BEYANIN karşılığıdır.
 *
 * ⚠ LFA DONUK: bu sistem LFA'nın ETRAFINA kurulur, İÇİNE değil. Combo · drop ·
 *   tier · sıralama · quantum · pasif matematiğine dokunmaz; tap zone'a hiçbir
 *   jest eklemez; `resolveTieredDrop` havuzuna ASLA uzanmaz (bkz. HAVUZ_SAYIMI).
 *
 * ═══ BU BİLDİRİM ADAY TASARIMDAN NEREDE AYRILIYOR (ve NİYE) ════════════════
 *
 * ① "GÜNÜN GÖREVİ HEDEFE GÖRE KURULUR" — ÇÜRÜTÜLDÜ, PARK EDİLDİ.
 *    Ölçüm: `quest.service.ts` → `todaysDefinitions` günün setini AKTİF DAILY
 *    havuzundan `code` sırasıyla, `dayNumber % pool.length` offset'iyle seçer.
 *    Kişiye özel uygunluk kontrolü YOKTUR — aynı üç görev o gün HERKESE düşer.
 *    Kişiselleştirme, `quest.katalogu.ts`in başındaki ULAŞILABİLİRLİK YASASINI
 *    kırardı. ⇒ Defter günün görevini YENİDEN YAZMAZ; günün GLOBAL üçünden
 *    hangilerinin bildirilen hedefi yaklaştırdığını İŞARETLER. Sıfır yeni
 *    sunucu yüzeyi, sıfır yeni sayaç. Bkz. `UC_OLAY[1]`.
 *
 * ② SLOT MERDİVENİ TERS DÖNÜYORDU — İKİ ANAHTARLI KÜMEYE ÇEVRİLDİ.
 *    Ölçüm: aday "2. slot seri rütbesi, 3. slot aylık tahta" diyordu.
 *    `STREAK_LEVEL_2 = 316` (mission.progress.service.ts:11) ve streak bir GÜN
 *    sayacıdır (`newStreak = currentStreak + 1`, ardışık UTC günü). Aylık tahta
 *    ise ~1 ayda mühürlenir ve `LfaLeaderboard` satırı SKORLANAN HER koşuda
 *    doğar (top-100 şartı MÜHÜR için değil ÖDÜL için geçerlidir). Yani 3. rütbe
 *    2.'den KOLAY olurdu: merdiven ters dönerdi. Hangisinin daha zor olduğunu
 *    lansman öncesi ÖLÇMEK imkânsız olduğu için sıralama İDDİA EDİLMEZ:
 *      slot-2 = iki anahtardan HERHANGİ biri · slot-3 = İKİSİ BİRDEN.
 *    Bu, hangisi zor olursa olsun ters dönemez (HEPSİ ⊃ HERHANGİ).
 *
 * ③ SLOT KAPISI `computeLevel` OLAMAZ — ÖLÇÜLMÜŞ BİR PARA SIZINTISI.
 *    `computeLevel` (mission.progress.service.ts:56) İLK satırında
 *    `if (paidTier === 4) return 4;` der: Ultimate abone SIFIR streak ile
 *    seviye 4'tedir. Slot kapısı oraya bağlansaydı ikinci hedef slotu GERÇEK
 *    PARAYLA AÇILIRDI. Kapı ham `currentStreak` günüdür. Bkz. YASA-A3.
 *
 * ④ DARALTMA "ÜÇ TESLİM NOKTASINDA" DEĞİL, ÖLÇÜLEN TEK NOKTADA.
 *    `src/` ağacında rastgele EŞYA havuzu TAM ÜÇ yerde: `lfa.drop.ts` (×2,
 *    LFA DROP — DONUK) ve `lfa-leaderboard-reward.worker.ts` (×1). Görev ödülü
 *    daraltılamaz çünkü havuzu YOK (katalogda sabit itemCode). Sezon kademesi
 *    için `src/` içinde rastgele eşya havuzu BULUNAMADI. Bkz. TESLIM_NOKTALARI.
 *
 * NÖBET: tests/icerik/av-defteri-nobet.test.ts (9 yasa, mutasyon-kanıtlı)
 */

// ═══════════════════════════════════════════════════════════════════════════
// 1. SÖZLÜK — kapalı kelime dağarcıkları
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Oyunun KAZANIM kanalları. Kapalı liste: bir içerik parçası bu adlardan
 * birini taşımıyorsa ÜRETİLMEZ ("kanalı olmayan içerik ölü içeriktir").
 *
 * ⚠ NİYE `kul-rafi.icerik.ts`ten IMPORT EDİLMİYOR: iki İÇERİK BİLDİRİMİ
 * birbirine bağlanmaz. Kardeş dosya aynı turda üretilmiş ve kendi mutasyon
 * koşumunda dosyası defalarca yeniden yazılıyor; oradan import eden bir nöbet,
 * KENDİ yasası yüzünden değil ÖTEKİNİN mutasyonu yüzünden kırmızıya döner.
 * Ortak dayanak sözlük değil ANAYASADIR.
 */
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
  | 'ETKINLIK';

export const KANALLAR: readonly KazanimKanali[] = [
  'LFA_DROP', 'LFA_COMBO', 'ODUL', 'ZINCIR', 'STREAK',
  'SIRALAMA', 'QUEST', 'HIGHWAY_PASS', 'VIP', 'ETKINLIK',
] as const;

/** Görsel dil ayrımı — anayasa: kazanılan ile satın alınan AYNI dili konuşmaz. */
export type GorselDil = 'KAZANIM' | 'SATIN_ALIM';

/** KAZANIM tarafının token'ları — kanıt-rozeti altındır. */
export const KAZANIM_TOKENLARI: readonly string[] = ['brandGold'] as const;

/** SATIN_ALIM tarafı NÖTR kalır — altın YOK. */
export const SATIN_ALIM_TOKENLARI: readonly string[] = [
  'brandMuted',
  'surfaceNeutral',
] as const;

/** İddianın kodda hangi ROLLE durduğu. Varlık ≠ rol. */
export type CapaRolu = 'tanim' | 'cagri';

export interface KodCapasi {
  /** Depo köküne göre yol. */
  dosya: string;
  /** Aranan sembol — yorumlar AYIKLANDIKTAN sonra aranır. */
  sembol: string;
  rol: CapaRolu;
}

// ═══════════════════════════════════════════════════════════════════════════
// 2. KANAL KANITI — HAK tarafı ve TESLİM tarafı AYRI ölçülür
// ═══════════════════════════════════════════════════════════════════════════

export interface KanalKaniti {
  kanal: KazanimKanali;
  capalar: readonly KodCapasi[];
  /** Bayrak arkasında mı — `null` = bayraksız (doğrudan açık). */
  bayrak: string | null;
}

/**
 * HAK TARAFI — hedef bildirme hakkının doğduğu yer.
 * Günün ilk temiz Omegatsu zinciri. Yeni sayaç İCAT EDİLMEDİ: `isFirstChainOfDay`
 * canlı ve `tickQuest(userId, 'OMEGATSU_COMPLETE')` LFA soketinden atıyor.
 * Etrafında FEATURE FLAG YOK; tek kapı `isFlagged` (anti-hile).
 */
export const HAK_KANITI: KanalKaniti = {
  kanal: 'ZINCIR',
  capalar: [
    { dosya: 'src/features/mission/mission.progress.service.ts', sembol: 'isFirstChainOfDay', rol: 'tanim' },
    { dosya: 'src/features/lfa/lfa.socket.ts', sembol: 'tickQuest', rol: 'cagri' },
  ],
  bayrak: null,
};

/**
 * TESLİM TARAFI — havuzun daraltılacağı yer. Prod'da PM2 altında koşan gerçek
 * süreç: `cryptohighway-worker` → `dist/workers/run-worker.js` → üç cron.
 */
export const TESLIM_KANITI: KanalKaniti = {
  kanal: 'SIRALAMA',
  capalar: [
    { dosya: 'src/workers/lfa-leaderboard-reward.worker.ts', sembol: 'grantRewardItem', rol: 'tanim' },
    { dosya: 'src/workers/lfa-leaderboard-reward.worker.ts', sembol: 'startLFALeaderboardRewardWorker', rol: 'tanim' },
    { dosya: 'src/workers/run-worker.ts', sembol: 'startLFALeaderboardRewardWorker', rol: 'cagri' },
  ],
  bayrak: null,
};

/**
 * GÜN-1 ERİŞİLEBİLİRLİK KANITI — hak ilk seansta doğar.
 * `daily_omegatsu_1` target=1 ve katalog GLOBAL dağıtıldığı için içine ancak
 * "ilk gün herkesin tetikleyebildiği" sayaçlar girebiliyor. Omegatsu bir
 * oyuncu AKSİYONUDUR ve P1X bedeli YOKTUR (1M bedel `Onegetsu`'ya aittir —
 * iki ad karıştırılmadı).
 */
export const GUN1_KANITI: readonly KodCapasi[] = [
  { dosya: 'src/features/quest/quest.katalogu.ts', sembol: 'daily_omegatsu_1', rol: 'tanim' },
  { dosya: 'src/features/lfa/lfa.service.ts', sembol: 'ONEGETSU_P1X_COST', rol: 'tanim' },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 3. HAK — bildirme hakkı, günde bir, SATILMAZ
// ═══════════════════════════════════════════════════════════════════════════

export const BILDIRME_HAKKI = {
  /** Hakkın doğduğu canlı sinyal. Yeni eşik uydurulmadı. */
  kaynakSembolu: 'isFirstChainOfDay',
  kaynakDosyasi: 'src/features/mission/mission.progress.service.ts',
  /** Günde kaç kez yenilenir. */
  gunlukAdet: 1,
  /**
   * BOŞ slota İLK bildirim hak HARCAMAZ. Aksi hâlde boş durum kilitli bir
   * kapı olurdu: oyuncu hedef bildirmek için önce zincir kapatmak zorunda
   * kalırdı ve defter kendi boş ekranını satan bir duvara dönerdi.
   */
  ilkBildirimBedelsiz: true,
  /** Bildirimi DEĞİŞTİRMEK günün hakkını harcar. */
  degistirmeHakHarcar: true,
  /** Gerçek para / Gold / P1X / abonelik ile alınabilir mi. */
  satinAlinabilir: false,
  /** Hakkı üreten başka bir kapı var mı — olmamalı. */
  ikinciKaynak: null as string | null,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 4. SLOTLAR — aynı anda kaç hedef, ve hangi anahtarla
// ═══════════════════════════════════════════════════════════════════════════

/** Slot açılış kipi. `HERHANGI` = anahtarlardan biri · `HEPSI` = tümü. */
export type AnahtarKipi = 'ACIK' | 'HERHANGI' | 'HEPSI';

export interface SlotAnahtari {
  kimlik: 'SERI' | 'TAHTA';
  adEN: string;
  adTR: string;
  /** Eşiğin CANLI kaynağı — sayı burada İCAT EDİLMEZ. */
  esikSembolu: string | null;
  esikDosyasi: string | null;
  /** Kaynaktan okunan değer. Nöbet bunu dosyayla karşılaştırır. */
  esikDegeri: number | null;
  capalar: readonly KodCapasi[];
  /** Gerçek parayla / Gold ile elde edilebilir mi. */
  satinAlinabilir: boolean;
}

export const SLOT_ANAHTARLARI: readonly SlotAnahtari[] = [
  {
    kimlik: 'SERI',
    adEN: 'RETURN',
    adTR: 'DÖNÜŞ',
    esikSembolu: 'STREAK_LEVEL_2',
    esikDosyasi: 'src/features/mission/mission.progress.service.ts',
    esikDegeri: 316,
    capalar: [
      { dosya: 'src/features/mission/mission.progress.service.ts', sembol: 'STREAK_LEVEL_2', rol: 'tanim' },
    ],
    satinAlinabilir: false,
  },
  {
    kimlik: 'TAHTA',
    adEN: 'STANDING',
    adTR: 'DURUŞ',
    /**
     * Eşik bir SAYI değil bir OLAYDIR: aylık dönem senin satırınla kapandı ve
     * dağıtım COMPLETED oldu. `LfaLeaderboard` satırı skorlanan her koşuda
     * doğar — bu yüzden burada top-100 İDDİA EDİLMEZ (o ödül tablosudur,
     * mühür tablosu değil). Sahte bir eşik yazmak "zorluk sahte olamaz"ı kırar.
     */
    esikSembolu: null,
    esikDosyasi: null,
    esikDegeri: null,
    capalar: [
      { dosya: 'src/features/statistics/statistics.service.ts', sembol: 'getLfaSealedRanks', rol: 'tanim' },
    ],
    satinAlinabilir: false,
  },
];

export interface HedefSlotu {
  kimlik: string;
  adEN: string;
  adTR: string;
  sira: 1 | 2 | 3;
  kip: AnahtarKipi;
  /** `ACIK` ise boş dizi. */
  anahtarlar: readonly ('SERI' | 'TAHTA')[];
  /** Kilitliyken görünen şart — EN kanonik. Eşik sayısı METNE GÖMÜLMEZ. */
  kilitEN: string;
  kilitTR: string;
  token: string;
}

/**
 * ⚠ MERDİVEN TERS DÖNMEZ: slot-3'ün anahtar kümesi slot-2'ninkini KAPSAR ve
 * kip `HEPSI`dir. Hangi anahtarın daha zor olduğu ölçülemese bile
 * "ikisi birden" her zaman "herhangi biri"nden zordur. Kanıtsız bir sıralama
 * iddiası yerine kanıtlanabilir bir KAPSAMA konuldu.
 */
export const SLOTLAR: readonly HedefSlotu[] = [
  {
    kimlik: 'slot_focus',
    adEN: 'FOCUS',
    adTR: 'ODAK',
    sira: 1,
    kip: 'ACIK',
    anahtarlar: [],
    kilitEN: '',
    kilitTR: '',
    token: 'brandGold',
  },
  {
    kimlik: 'slot_return',
    adEN: 'RETURN',
    adTR: 'DÖNÜŞ',
    sira: 2,
    kip: 'HERHANGI',
    anahtarlar: ['SERI', 'TAHTA'],
    kilitEN:
      'A second target opens two ways: come back {seriGun} days in a row, or ' +
      'close one monthly board with your name on it. Either one is enough.',
    kilitTR:
      'İkinci hedef iki yoldan açılır: {seriGun} gün üst üste dön, ya da bir ' +
      'aylık tabloyu adınla kapat. Biri yeter.',
    token: 'brandGold',
  },
  {
    kimlik: 'slot_standing',
    adEN: 'STANDING',
    adTR: 'DURUŞ',
    sira: 3,
    kip: 'HEPSI',
    anahtarlar: ['SERI', 'TAHTA'],
    kilitEN:
      'A third target opens when you hold both: {seriGun} days in a row AND a ' +
      'monthly board closed with your name on it.',
    kilitTR:
      'Üçüncü hedef ikisini birden tuttuğunda açılır: {seriGun} gün üst üste ' +
      'VE adınla kapanmış bir aylık tablo.',
    token: 'brandGold',
  },
];

/** Eşik sayısının metne gömülmesini yasaklayan yer tutucu. */
export const ESIK_YER_TUTUCU = '{seriGun}';

// ═══════════════════════════════════════════════════════════════════════════
// 5. HEDEF TÜRLERİ — mesafe hedefin KENDİ dilinde konuşur
// ═══════════════════════════════════════════════════════════════════════════

/** Mesafenin dili. `NAKIT` = gerçek para; mesafesi YOKTUR. */
export type MesafeDili = 'SEANS' | 'P1X' | 'GOLD' | 'KADEME' | 'SIRA' | 'NAKIT';

export interface HedefTuru {
  kimlik: string;
  adEN: string;
  adTR: string;
  dil: MesafeDili;
  /** Örnek mesafe cümlesi — oyuncunun gördüğü biçim. */
  ornekEN: string;
  ornekTR: string;
  /** İlerleme çubuğu basılır mı. */
  ilerlemeCubugu: boolean;
  /** Menzil bildirimi/hatırlatması basılır mı. */
  hatirlatma: boolean;
  /** Bu hedef gerçek parayla mı alınıyor. */
  nakitle: boolean;
}

/**
 * 🔴 NAKİT HEDEF SAYAÇ ALMAZ (aday maddesi (e)): gerçek parayla alınan bir
 * paket hedef olarak İŞARETLENEBİLİR — oyuncu neyin peşinde olduğunu söyleme
 * hakkına sahiptir — ama oyun onun için sayaç/çubuk/hatırlatma BASMAZ. Aksi
 * hâlde hedef taşı sessizce bir TEKLİF RAYINA dönerdi.
 */
export const HEDEF_TURLERI: readonly HedefTuru[] = [
  {
    kimlik: 'kilitli-relic',
    adEN: 'Locked relic',
    adTR: 'Kilitli relic',
    dil: 'KADEME',
    ornekEN: '2 stages away',
    ornekTR: '2 kademe uzakta',
    ilerlemeCubugu: true,
    hatirlatma: true,
    nakitle: false,
  },
  {
    kimlik: 'kervan-ilani',
    adEN: 'Caravan listing',
    adTR: 'Kervan ilanı',
    dil: 'P1X',
    ornekEN: '$24,000.00 to go',
    ornekTR: '$24.000,00 kaldı',
    ilerlemeCubugu: true,
    hatirlatma: true,
    nakitle: false,
  },
  {
    kimlik: 'kusanilamayan-klavye',
    adEN: 'Keyboard you cannot equip yet',
    adTR: 'Henüz kuşanamadığın klavye',
    dil: 'GOLD',
    ornekEN: '900 Gold to go',
    ornekTR: '900 Gold kaldı',
    ilerlemeCubugu: true,
    hatirlatma: true,
    nakitle: false,
  },
  {
    kimlik: 'siralama-odulu',
    adEN: 'A rank tier you have not held',
    adTR: 'Henüz tutmadığın sıralama kademesi',
    dil: 'SIRA',
    ornekEN: '3 places away',
    ornekTR: '3 sıra uzakta',
    ilerlemeCubugu: true,
    hatirlatma: true,
    nakitle: false,
  },
  {
    kimlik: 'zincir-hedefi',
    adEN: 'A chain count you have not reached',
    adTR: 'Henüz ulaşmadığın zincir sayısı',
    dil: 'SEANS',
    ornekEN: '3 sessions away',
    ornekTR: '3 seans uzakta',
    ilerlemeCubugu: true,
    hatirlatma: true,
    nakitle: false,
  },
  {
    kimlik: 'nakit-paket',
    adEN: 'A pack sold for money',
    adTR: 'Parayla satılan paket',
    dil: 'NAKIT',
    ornekEN: 'No distance is shown for this.',
    ornekTR: 'Bunun için mesafe gösterilmez.',
    ilerlemeCubugu: false,
    hatirlatma: false,
    nakitle: true,
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 6. MENZİL — tek bildirim, satış cümlesi YOK
// ═══════════════════════════════════════════════════════════════════════════

export const MENZIL = {
  /**
   * "Menzile girdi" = bildirim anındaki mesafenin bu oranı ya da azı kaldı.
   * Sabit ve İLAN EDİLMİŞ; zar yok, kişiye göre kaymaz.
   */
  kalanOran: 0.1,
  /** Bir bildirim için ömür boyu EN FAZLA bir haber. */
  tekBildirim: true,
  /** Bildirimin konusu. Anayasa: hedef haberi PAZARLAMA kanalında gitmez. */
  konu: 'SYSTEM',
  yasakKonu: 'MARKETING',
  /** Bildirimde satın alma çağrısı / fiyat / sayaç var mı. */
  satisCumlesi: false,
  butonVar: false,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 7. DARALTMA — kazanılmış teslim noktasında, TİPE göre, HAK YEMEDEN
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Daraltmanın eksen alanı. [[feedback_muhur_kapsami_tiptir]]: elle yazılan bir
 * kod listesi, listeye girmeyen canlı kardeş tipi SESSİZCE dışarıda bırakır.
 * `Item.categoryId` canlı bir şema kolonudur (Category: Body · Chip ·
 * Controller) ve seed'de kullanılıyor.
 */
export const DARALTMA = {
  /** Uygulandığı TEK dosya. */
  nokta: 'src/workers/lfa-leaderboard-reward.worker.ts',
  noktaSembolu: 'grantRewardItem',
  /** Eksen TİPTİR — kod listesi YASAK. */
  yontem: 'TIP' as 'TIP' | 'KOD_LISTESI',
  eksenAlani: 'Item.categoryId',
  /** Kod listesi YASAK — `null` kalmalı. */
  kodListesi: null as string[] | null,
  /** Daraltılmış havuz TAM havuzun alt kümesidir — asla büyütmez. */
  altKume: true,
  /**
   * 🔴 DARALTMA HAK YEMEZ. Ölçüm: `grantRewardItem` içinde `items.length === 0`
   * dalı `logger.warn` basıp `null` döner — yani BOŞ havuz KAZANILMIŞ ÖDÜLÜN
   * KAYBI demektir. İlan edilen ailede o kademede eşya yoksa daraltma DÜŞER ve
   * tam havuz kullanılır. Sessiz kayıp ağırlık merdiveninin 1. sırasıdır.
   */
  bosHavuzdaTamHavuzaDus: true,
  /** Kademe · seviye · sıra · ödül tablosu DEĞİŞMEZ. */
  kademeDegistirir: false,
  seviyeDegistirir: false,
  siraDegistirir: false,
  /** Daraltma bir ORAN mı değiştiriyor — hayır, yalnız SEÇİMİ yönlendiriyor. */
  dususOraniDegistirir: false,
} as const;

/**
 * HAVUZ SAYIMI — "yokluk iddiası pahalıdır": daraltmanın TEK noktada kaldığını
 * söylemek, ÖTEKİLERİN NEREDE olduğunu saymayı gerektirir. Varlık sorgusu kör
 * olduğu için burada sorulan soru "geçiyor mu" değil **kaç kez · nerede ·
 * hangi rolle**.
 *
 * Ölçüm (2026-09-10) — desen `[Math.floor(Math.random() * <ad>.length)]`,
 * kapsam `src/**\/*.ts` TAMAMI, yorumlar ayıklanmış:
 *   src/features/user/guest-codename.ts:31   ×1  → EŞYA DIŞI (kod adı seçimi)
 *   src/features/lfa/lfa.drop.ts:110,158     ×2  → EŞYA HAVUZU · DONUK (LFA DROP)
 *   src/workers/lfa-leaderboard-reward.worker.ts:115 ×1 → EŞYA HAVUZU · İZİNLİ
 * Toplam 4 seçim noktası, 3 dosya. Bu listeye BİR SATIR eklenirse nöbet kırılır
 * ve yeni nokta burada ROLÜYLE beyan edilmek zorunda kalır.
 */
export type SecimRolu = 'ESYA_HAVUZU' | 'ESYA_HAVUZU_DONUK' | 'ESYA_DISI';

export interface SecimNoktasi {
  dosya: string;
  adet: number;
  rol: SecimRolu;
  not: string;
}

export const HAVUZ_SAYIMI = {
  secimNoktalari: [
    {
      dosya: 'src/features/user/guest-codename.ts',
      adet: 1,
      rol: 'ESYA_DISI' as SecimRolu,
      not: 'Misafir kod adı seçer — eşya havuzu değildir, daraltmayla ilgisi yoktur.',
    },
    {
      dosya: 'src/features/lfa/lfa.drop.ts',
      adet: 2,
      rol: 'ESYA_HAVUZU_DONUK' as SecimRolu,
      not: 'LFA DROP. DONUK: daraltma buraya ASLA uzanmaz, düşüş oranı donuk kalır.',
    },
    {
      dosya: 'src/workers/lfa-leaderboard-reward.worker.ts',
      adet: 1,
      rol: 'ESYA_HAVUZU' as SecimRolu,
      not: 'Kazanılmış teslim noktası. Daraltmanın uygulandığı TEK yer.',
    },
  ] as readonly SecimNoktasi[],
  /** Ölçülen toplam seçim noktası (satır) sayısı. */
  toplamSecim: 4,
  /** Daraltmaya İZİNLİ tek dosya. */
  izinliNokta: 'src/workers/lfa-leaderboard-reward.worker.ts',
} as const;

export type TeslimDurumu = 'CANLI' | 'YASAK' | 'YOK' | 'PARK';

export interface TeslimNoktasi {
  kimlik: string;
  adEN: string;
  dosya: string | null;
  durum: TeslimDurumu;
  /** CANLI dışındaki her durum SEBEP taşır — park bir sessizlik değil cümledir. */
  sebep: string | null;
}

export const TESLIM_NOKTALARI: readonly TeslimNoktasi[] = [
  {
    kimlik: 'siralama-odulu',
    adEN: 'Rank reward',
    dosya: 'src/workers/lfa-leaderboard-reward.worker.ts',
    durum: 'CANLI',
    sebep: null,
  },
  {
    kimlik: 'zincir-kesesi',
    adEN: 'Chain drop',
    dosya: 'src/features/lfa/lfa.drop.ts',
    durum: 'YASAK',
    sebep:
      'LFA DONUK. Drop havuzu combo/drop/tier matematiğinin parçasıdır; ' +
      'daraltma yalnız TESLİM noktasında uygulanır, düşüş oranı donuk kalır.',
  },
  {
    kimlik: 'gorev-odulu',
    adEN: 'Quest reward',
    dosya: 'src/features/quest/quest.katalogu.ts',
    durum: 'YOK',
    sebep:
      'Daraltılacak rastgelelik YOK: katalogdaki her ödül SABİT itemCode ' +
      '(Gold + refinement scroll). Havuz olmayan yerde daraltma bir işlem değil ' +
      'bir süstür.',
  },
  {
    kimlik: 'sezon-kademesi',
    adEN: 'Season tier',
    dosya: null,
    durum: 'PARK',
    sebep:
      'Ölçüm: `src/` ağacında sezon kademesine ait rastgele EŞYA havuzu ' +
      'BULUNAMADI (havuz sayımı 3, üçü de sayılı). Böyle bir havuz eklenirse ' +
      'HAVUZ_SAYIMI nöbeti kırılır ve bu satır yeniden yazılır.',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 8. ÜÇ OLAY — hedef bildirildiği an ne olur
// ═══════════════════════════════════════════════════════════════════════════

export type OlayDurumu = 'CANLI' | 'PARK';

export interface BildirimOlayi {
  kimlik: string;
  adEN: string;
  adTR: string;
  durum: OlayDurumu;
  parkSebebi: string | null;
  /** PARK ise yerine geçen dürüst hâl — boş bırakılmaz. */
  yerineGecen: string | null;
  yuzey: string;
}

export const UC_OLAY: readonly BildirimOlayi[] = [
  {
    kimlik: 'mesafe-lfa-ustunde',
    adEN: 'Distance, in the language of the target',
    adTR: 'Mesafe, hedefin dilinde',
    durum: 'CANLI',
    parkSebebi: null,
    yerineGecen: null,
    yuzey: 'LFA › üst şerit (tek satır)',
  },
  {
    kimlik: 'gunun-gorevi-hedefe-gore',
    adEN: "Today's quests, rebuilt around the target",
    adTR: 'Günün görevleri hedefe göre yeniden kurulur',
    durum: 'PARK',
    parkSebebi:
      'ÖLÇÜLDÜ: `todaysDefinitions` (quest.service.ts) günün setini AKTİF DAILY ' +
      'havuzundan GLOBAL seçer — kişiye özel uygunluk kontrolü YOK, aynı üç görev ' +
      'herkese düşer. Kişiselleştirme quest.katalogu.ts başındaki ULAŞILABİLİRLİK ' +
      'YASASINI kırardı ve bir oyuncunun günü doğarken ölü olurdu.',
    yerineGecen:
      'Defter günün GLOBAL üç görevini yeniden yazmaz; hangilerinin bildirilen ' +
      'hedefi yaklaştırdığını işaretler. Sıfır yeni sunucu yüzeyi, sıfır yeni sayaç.',
    yuzey: 'Quest › bugünün üçü (işaret)',
  },
  {
    kimlik: 'menzil-bildirimi',
    adEN: 'One notice when the target comes into range',
    adTR: 'Hedef menzile girince tek haber',
    durum: 'CANLI',
    parkSebebi: null,
    yerineGecen: null,
    yuzey: 'Notification (SYSTEM) + achievement host',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 9. HAREKET — RDL token'ları, ölçülmemiş maliyet EKLENMEZ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Kapalı RDL hareket sözlüğü. ⚠ Bu liste iOS deposundan OKUNMAZ: iki repoyu
 * birbirine bağlayan bir test, ötekinin dosya yolu değiştiği gün kırmızıya
 * döner ve sebebi bu yasa OLMAZ. Sözlük burada İLAN edilir.
 */
export const RDL_TOKENLARI: readonly string[] = [
  'tapIn', 'tapOut', 'state', 'reveal', 'panel', 'arrive', 'ceremony',
  'stagger', 'breathPeriod',
] as const;

/** Reduce Motion kapısı. `akici` = withAnimation + 120Hz talebi. */
export type MotionKapisi = 'honest' | 'akici';

export interface HareketParcasi {
  kimlik: string;
  /** RDL token adı — çıplak süre YASAK. */
  token: string;
  /** Yol alan hareket mi (Reduce Motion'da kısalır) yoksa yalnız opaklık/renk mi. */
  travel: boolean;
  /** Hangi kapıdan geçiyor — `null` OLAMAZ. */
  kapi: MotionKapisi;
  repeatForever: boolean;
  onDisappear: boolean;
  /** `disablesAnimations` ile snap ediyor mu. */
  snap: boolean;
  /** Kare bütçesi — NEYE DAYANARAK. Boş bırakılamaz. */
  kareButcesi: string;
  /** Reduce Motion kapalıyken ne görünür — boşluk DEĞİL, dürüst hâl. */
  reduceMotionHali: string;
  /** Ne zaman başlar, ne zaman DURUR. */
  yasamDongusu: string;
  durum: 'CANLI' | 'PARK-OLCUM';
  /** PARK ise ölçülmesi gereken şey YAZILI olur. */
  parkOlcumu: string | null;
}

/**
 * 🔴 YENİ HAREKET SINIFI YOK. Bu sistemin CANLI hareketlerinin tamamı repoda
 * zaten yaşayan RDL token'larıdır; süreleri `RDLMotion.swift` içinde ilan
 * edilmiştir. Ölçemediğim tek şey AMBİYANS (nabız/bloom) idi ve o PARK edildi —
 * "muhtemelen ucuz" diyerek maliyet eklemek bu deponun yasak listesindedir.
 */
export const HAREKET: readonly HareketParcasi[] = [
  {
    kimlik: 'mesafe-satiri-guncelleme',
    token: 'state',
    travel: false,
    kapi: 'honest',
    repeatForever: false,
    onDisappear: false,
    snap: false,
    kareButcesi:
      'YENİ SINIF YOK: tek `Text` düğümünün değer değişimi. Yol alan hareket ' +
      'yok, layout yok, gölge/blur yok — `RDLMotion.state` (0.14 s, easeInOut) ' +
      'zaten repodaki en çok dokunulan durum geçişidir.',
    reduceMotionHali:
      'travel=false ⇒ `honest` animasyonu AYNEN bırakır (HIG ayrımı). Kullanıcı ' +
      'yine kısa bir renk/opaklık geçişi görür; sayı asla boşluğa düşmez.',
    yasamDongusu:
      'Yalnız DEĞER DEĞİŞİMİNDE tetiklenir (socket zaten atıyor). Sürekli koşan ' +
      'timer YOK; ekran kapanınca hiçbir şey ayakta kalmaz.',
    durum: 'CANLI',
    parkOlcumu: null,
  },
  {
    kimlik: 'hedef-bildirildi-varisi',
    token: 'reveal',
    travel: true,
    kapi: 'akici',
    repeatForever: false,
    onDisappear: false,
    snap: false,
    kareButcesi:
      'YENİ SINIF YOK: `RDLMotion.reveal` (0.22 s, easeOut) — satır belirişi ' +
      'kanonu. Tek atış, tek satır.',
    reduceMotionHali:
      'travel=true ⇒ `honest` 0.12 s çapraz geçişe iner. Satır yine BELİRİR; ' +
      'kaymaz. Boş kare gösterilmez.',
    yasamDongusu: 'Bildirim onaylandığı an bir kez; 0.22 s sonra biter.',
    durum: 'CANLI',
    parkOlcumu: null,
  },
  {
    kimlik: 'slot-acilisi-kademeli',
    token: 'reveal',
    travel: true,
    kapi: 'akici',
    repeatForever: false,
    onDisappear: false,
    snap: false,
    kareButcesi:
      'YENİ SINIF YOK: `RDLMotion.staggerDelay` — 0.035 s × EN FAZLA 3 satır = ' +
      '105 ms. RDLMotion.swift kendi bütçesini yazıyor: cascade panelin kendi ' +
      'kaymasının (0.34 s) İÇİNDE biter, yani iki animasyon değil TEK jesttir.',
    reduceMotionHali:
      'travel=true ⇒ her satır 0.12 s çapraz geçiş; kademe gecikmesi korunur ' +
      'ama toplam 105 ms olduğu için sıralama hâlâ okunur.',
    yasamDongusu: 'Slot açıldığı ekranda bir kez; en fazla 3 satır, sonra durur.',
    durum: 'CANLI',
    parkOlcumu: null,
  },
  {
    kimlik: 'menzil-varisi',
    token: 'arrive',
    travel: true,
    kapi: 'akici',
    repeatForever: false,
    onDisappear: false,
    snap: false,
    kareButcesi:
      'YENİ SINIF YOK: `RDLMotion.arrive` (0.45 s, easeOut) — başlık oturması ' +
      'kanonu. İZOLE SES YOK, yeni haptik YOK: achievement host’a bağlanır, ' +
      'kendi başına bir kutlama sahnesi açmaz.',
    reduceMotionHali:
      'travel=true ⇒ 0.12 s çapraz geçiş; haber metni yerinde belirir.',
    yasamDongusu: 'Bildirim başına ömür boyu bir kez (MENZIL.tekBildirim).',
    durum: 'CANLI',
    parkOlcumu: null,
  },
  {
    kimlik: 'mesafe-cubugu-nabzi',
    token: 'breathPeriod',
    travel: false,
    kapi: 'honest',
    repeatForever: true,
    onDisappear: true,
    snap: true,
    kareButcesi:
      'ÖLÇÜLEMEDİ ⇒ EKLENMEZ. LFA ekranının üst şeridi için 120 Hz’de ana iş ' +
      'parçacığı ms tabanı YOK; sürekli koşan bir nabız, oyunun en sıcak ' +
      'ekranında bütçeyi bilmeden tırtıklar.',
    reduceMotionHali:
      'Nabız zaten kapalı; çubuk sabit doluluğunu gösterir. PARK hâlinde de ' +
      'oyuncu mesafeyi TAM olarak görür — park bir eksiklik değil, sade hâldir.',
    yasamDongusu:
      'Bugün HİÇ BAŞLAMAZ. Açılırsa: `onDisappear` ile durur ve ' +
      '`disablesAnimations` ile snap eder — arkada koşan bir nabız bırakmaz.',
    durum: 'PARK-OLCUM',
    parkOlcumu:
      'LFA üst şeridinde iPhone Air baseline, 120 Hz, ana iş parçacığı ms ' +
      '(8.33 ms bütçesine göre) — taban ölçülmeden açılmaz.',
  },
  {
    kimlik: 'menzil-bloom',
    token: 'ceremony',
    travel: true,
    kapi: 'akici',
    repeatForever: false,
    onDisappear: false,
    snap: false,
    kareButcesi:
      'ÖLÇÜLEMEDİ ⇒ EKLENMEZ. Üstelik RDL’nin YAZILI 2. yasası: bir ekran ' +
      'girişinde `.ceremony` sınıfı animasyon EN FAZLA BİR tanedir — LFA girişi ' +
      'o birini zaten harcıyor. İkinci bir bloom yasayı kırardı.',
    reduceMotionHali:
      'Bloom yok; haber satırı `arrive` ile gelir (yukarıdaki CANLI parça). ' +
      'Oyuncu haberi yine tam olarak okur.',
    yasamDongusu:
      'Bugün HİÇ BAŞLAMAZ. RDL 2. yasası gereği bir ekran girişinde tek ' +
      '`.ceremony` vardır ve LFA girişi onu zaten harcar.',
    durum: 'PARK-OLCUM',
    parkOlcumu:
      'LFA girişindeki mevcut `.ceremony` sahibinin ms maliyeti + ikinci bir ' +
      'bloom eklenince ana iş parçacığı tepe değeri.',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 10. UX — yüzey, dokunuş, boş durum, erişilebilirlik
// ═══════════════════════════════════════════════════════════════════════════

export interface YuzeyKarti {
  kimlik: string;
  /** Nereye düşer. */
  yuzey: string;
  /** Kaç dokunuşta ulaşılır (kök ekrandan). */
  dokunus: number;
  /** Hedef alanı pt — anayasa: ≥44. */
  hedefAlaniPt: number;
  /** Tap jesti VoiceOver'a ne der. */
  voiceOverRolu: string;
  /** Aksiyon etiketi — EN kanonik. */
  eylemEN: string;
  eylemTR: string;
  gorselDil: GorselDil;
  token: string;
}

export const YUZEYLER: readonly YuzeyKarti[] = [
  {
    kimlik: 'envanter-kilitli-relic',
    yuzey: 'Profile › Inventory › Codex › kilitli relic satırı',
    dokunus: 3,
    hedefAlaniPt: 44,
    voiceOverRolu: 'button',
    eylemEN: 'DECLARE',
    eylemTR: 'HEDEFİM',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  {
    kimlik: 'kervan-ilani',
    yuzey: 'Terminal › Caravan › ilan kartı',
    dokunus: 3,
    hedefAlaniPt: 44,
    voiceOverRolu: 'button',
    eylemEN: 'DECLARE',
    eylemTR: 'HEDEFİM',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  {
    kimlik: 'defter-kokun',
    yuzey: 'Profile › Hunt Ledger',
    dokunus: 2,
    hedefAlaniPt: 44,
    voiceOverRolu: 'button',
    eylemEN: 'OPEN LEDGER',
    eylemTR: 'DEFTERİ AÇ',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  {
    kimlik: 'lfa-mesafe-satiri',
    yuzey: 'LFA › üst şerit',
    dokunus: 1,
    hedefAlaniPt: 44,
    voiceOverRolu: 'text',
    eylemEN: 'Distance to your declared target',
    eylemTR: 'Bildirdiğin hedefe mesafe',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 11. OYUNCU METİNLERİ — EN kanonik
// ═══════════════════════════════════════════════════════════════════════════

export interface IcerikParcasi {
  kimlik: string;
  enMetin: string;
  /** TR paritesi. `null` = [K-BLOK] BİLEREK ÇEVRİLMEZ (kazanılmış mantra). */
  trMetin: string | null;
  kanal: KazanimKanali;
  gorselDil: GorselDil;
  token: string;
  yuzey: string;
}

export const METINLER: readonly IcerikParcasi[] = [
  {
    kimlik: 'baslik',
    enMetin: 'HUNT LEDGER',
    trMetin: 'AV DEFTERİ',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Hunt Ledger',
  },
  {
    kimlik: 'tanim',
    enMetin: 'One thing at a time. The ledger remembers which one.',
    trMetin: 'Bir seferde tek şey. Defter hangisi olduğunu hatırlar.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Hunt Ledger',
  },
  {
    kimlik: 'bildirim-tanimi',
    enMetin:
      'Declaring a target costs nothing and buys nothing. It changes no price, ' +
      'no drop rate and no rank. It tells the game which way you are walking, ' +
      'and the game answers by measuring the distance in the language of the ' +
      'thing you named.',
    trMetin:
      'Hedef bildirmek hiçbir şeye mal olmaz ve hiçbir şey satın almaz. Ne bir ' +
      'fiyatı, ne bir düşüş oranını, ne bir sırayı değiştirir. Oyuna hangi yöne ' +
      'yürüdüğünü söyler; oyun da mesafeyi adını koyduğun şeyin dilinde ölçerek ' +
      'cevap verir.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Hunt Ledger › info',
  },
  {
    kimlik: 'daraltma-tanimi',
    enMetin:
      'When a rank period closes and you have earned a tier, the ledger points ' +
      'that tier at the family you declared. The tier does not change. The ' +
      'rank does not change. Nothing becomes more likely to drop. Only the ' +
      'choice inside a reward you already earned learns where you were headed.',
    trMetin:
      'Bir sıralama dönemi kapandığında ve kademeni kazandığında, defter o ' +
      'kademeyi bildirdiğin ailenin yönüne çevirir. Kademe değişmez. Sıra ' +
      'değişmez. Hiçbir şeyin düşme ihtimali artmaz. Yalnız zaten kazandığın ' +
      'bir ödülün İÇİNDEKİ seçim nereye gittiğini öğrenir.',
    kanal: 'SIRALAMA',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Hunt Ledger › info',
  },
  {
    kimlik: 'bos-durum',
    enMetin:
      'NOTHING DECLARED. Anything you cannot reach yet can go here: a locked ' +
      'relic, a listing you cannot afford, a keyboard you cannot equip. Put one ' +
      'in and the distance starts showing above the board.',
    trMetin:
      'HENÜZ HEDEF YOK. Şu an ulaşamadığın her şey buraya girebilir: kilitli bir ' +
      'relic, gücünün yetmediği bir ilan, kuşanamadığın bir klavye. Birini koy, ' +
      'mesafe panonun üstünde görünmeye başlasın.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Hunt Ledger (empty)',
  },
  {
    kimlik: 'hak-tanimi',
    enMetin:
      'The first target you put in an empty slot is free. Changing a target ' +
      'takes the day’s right, and that right is born from the first clean ' +
      'chain you finish that day. It cannot be bought.',
    trMetin:
      'Boş bir yuvaya koyduğun ilk hedef bedelsizdir. Hedefi DEĞİŞTİRMEK günün ' +
      'hakkını harcar; o hak da o gün bitirdiğin ilk temiz zincirden doğar. ' +
      'Satın alınamaz.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Hunt Ledger › info',
  },
  {
    kimlik: 'menzil-haberi',
    enMetin: 'Your target is in range.',
    trMetin: 'Hedefin menzilde.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Notification (SYSTEM)',
  },
  {
    kimlik: 'nakit-hedef-cumlesi',
    enMetin:
      'This one is sold for money, so the ledger keeps the name and nothing ' +
      'else: no distance, no bar, no reminder. A target you can buy is not a ' +
      'road, and we will not draw one.',
    trMetin:
      'Bu parayla satılıyor; defter yalnız adını tutar, başka bir şey değil: ' +
      'mesafe yok, çubuk yok, hatırlatma yok. Satın alınabilen bir hedef bir ' +
      'yol değildir, biz de ona yol çizmeyiz.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Hunt Ledger › nakit hedef satırı',
  },
  {
    kimlik: 'gorev-isareti-cumlesi',
    enMetin:
      'Today’s three are the same three for everyone. The ledger does not ' +
      'rewrite them for you; it marks the ones that move your target.',
    trMetin:
      'Bugünün üçü herkes için aynı üçtür. Defter onları senin için yeniden ' +
      'yazmaz; hedefini yaklaştıranları işaretler.',
    kanal: 'QUEST',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Quest › bugünün üçü',
  },
  {
    kimlik: 'lore',
    enMetin:
      'A hunter’s ledger is not a list of kills. It is a list of bearings. ' +
      'You write down the thing you cannot reach, and from that day the ' +
      'distance has a number, and a number can be worked. Most of what is in ' +
      'this book will not be crossed out this week, or this season, and that is ' +
      'not the book failing. A thing that stays out of reach for a long time is ' +
      'doing the only job it was ever given: it keeps you facing one direction ' +
      'while the days pass. The ledger holds one line for a long time on ' +
      'purpose. Anyone can want everything. Wanting one thing until the ' +
      'distance closes is the harder skill, and it is the only one that shows ' +
      'up in the score.',
    trMetin:
      'Bir avcının defteri av listesi değildir; yön listesidir. Ulaşamadığın ' +
      'şeyi yazarsın ve o günden sonra mesafenin bir sayısı olur — sayı ise ' +
      'çalışılabilir. Bu defterdekilerin çoğu bu hafta, hatta bu sezon üstü ' +
      'çizilmeyecek; bu defterin başarısızlığı değildir. Uzun süre ulaşılamayan ' +
      'bir şey, kendisine verilmiş tek işi yapıyordur: günler geçerken yüzünü ' +
      'tek bir yöne dönük tutar. Defter tek satırı uzun süre BİLEREK tutar. ' +
      'Herkes her şeyi isteyebilir. Mesafe kapanana kadar TEK şeyi istemek zor ' +
      'olan beceridir, ve skorda görünen tek beceri odur.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Hunt Ledger › info',
  },
  {
    kimlik: 'mantra',
    // DİL [K-BLOK] — BİLEREK ÇEVRİLMEZ. "— The Reader" imzalı KAZANILMIŞ
    // mantra; MantraVault.earnable kanonu (ustanın sesi tek dilde konuşur).
    enMetin: 'The thing you could not reach told you which way you were facing. — The Reader',
    trMetin: null,
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'MantraVault.earnable (achievement host)',
  },
  {
    kimlik: 'mantra-kazanim-tarifi',
    enMetin: 'Close the distance on a target you declared',
    trMetin: null,
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'MantraVault.earnable (earnedBy)',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 12. YASAK SÖZLÜKLER — nöbetin taradığı dil
// ═══════════════════════════════════════════════════════════════════════════

/** Sahte aciliyet / kota dili. Anayasa: geri sayım · "son şans" YASAK. */
export const YASAK_ACILIYET: readonly string[] = [
  'last chance', 'son şans', 'son sans',
  'sold out', 'tükendi', 'tukendi',
  'limited time', 'sınırlı süre', 'sinirli sure',
  'expires', 'süresi doluyor', 'suresi doluyor',
  'hurry', 'acele et',
  'only 1 left', 'only 2 left', 'son 1 ', 'son 2 ',
  'countdown', 'geri sayım', 'geri sayim',
  'days left', 'gün kaldı', 'gun kaldi',
];

/** Zar dili. Daraltma bir OLASILIK değildir; oran donuk kalır. */
export const YASAK_ZAR: readonly string[] = [
  'chance to', 'better odds', 'increase your chance', 'guaranteed drop',
  'şansını artır', 'sansini artir', 'düşme şansı', 'dusme sansi',
  'pity', 'garanti sayacı', 'garanti sayaci',
];

/** Satış cümlesi. Hedef haberi bir teklif rayı DEĞİLDİR. */
export const YASAK_SATIS: readonly string[] = [
  'buy now', 'get gold', 'top up', 'unlock now', 'upgrade now',
  'şimdi al', 'simdi al', 'gold al', 'hemen aç', 'hemen ac',
  'subscribe', 'abone ol',
];

/** "Sakinleştirme" dili. Zorluk bir bedel değil MÜLKİYET KANITIDIR. */
export const YASAK_SAKINLESTIRME: readonly string[] = [
  "don't worry", 'dont worry', 'no pressure', 'take it easy', 'relax',
  'merak etme', 'endişelenme', 'endiselenme', 'acele etme', 'rahat ol',
];

// ═══════════════════════════════════════════════════════════════════════════
// 13. KOPYALANMAYANLAR — referanstan neyi ALMADIK ve NİYE
// ═══════════════════════════════════════════════════════════════════════════

export interface Alinmayan {
  kimlik: string;
  neAlinmadi: string;
  niye: string;
}

export const KOPYALANMAYANLAR: readonly Alinmayan[] = [
  {
    kimlik: 'cekilis',
    neAlinmadi: 'Çekilişin kendisi: banner rotasyonu, 1x/10x kademeleri, paralel havuzlar, Special Summon.',
    niye: 'Anayasa: loot box/gacha YOK. İ1 defterinde `cekilis` ve `hedefli-cekilis` YAPILMAYACAK damgalıdır. Yalnız "niyeti KAYDET + kazanılmış teslimde havuzu daralt" yarısı alındı.',
  },
  {
    kimlik: 'pity-sayaci',
    neAlinmadi: 'Garanti (pity) sayacı — 14/20 → 14/30 biçimindeki teselli merdiveni.',
    niye: 'Pity, rastgeleliğin sattığı bir tesellidir. Bizim ocağımız zaten %100 garantilidir (Quantum Reforge); telafi edilecek bir rastgelelik yok.',
  },
  {
    kimlik: 'av-hakki-satisi',
    neAlinmadi: 'Av hakkının / seçim hakkının Gold ya da gerçek parayla satılması.',
    niye: 'Loot box’ın kılık değiştirmiş hâli. Hak yalnız günün ilk zincirini kapatmakla doğar ve günde bir kez yenilenir.',
  },
  {
    kimlik: 'hedef-bildiriminde-satis',
    neAlinmadi: '"Hedefine 2 gün kaldı, şimdi Gold al" biçimindeki bildirim.',
    niye: 'Sahte kıtlık + whale-avı. Bildirim yalnız menzil haberi verir; buton, fiyat ve sayaç taşımaz.',
  },
  {
    kimlik: 'nakit-hedefe-sayac',
    neAlinmadi: 'Gerçek parayla alınan paket için ilerleme çubuğu / hatırlatma.',
    niye: 'Hedef taşı sessizce bir teklif rayına dönerdi. Ad tutulur, yol çizilmez.',
  },
  {
    kimlik: 'drop-tablosuna-dokunma',
    neAlinmadi: 'LFA düşüş tablosuna / oranlarına herhangi bir müdahale.',
    niye: 'LFA DONUK. Daraltma yalnız TESLİM noktasında uygulanır; düşüş oranı donuk kalır.',
  },
  {
    kimlik: 'ip',
    neAlinmadi: 'Referansın özel isimleri: EX-Move, Divination, Wish List, fraksiyon adları, tarot ikonografisi.',
    niye: 'IP ASLA alınmaz — alınan şey MEKANİZMA ve İLKEDİR. Emsal: LFA Laser (authentic uyarlama, kopyalama değil).',
  },
];
