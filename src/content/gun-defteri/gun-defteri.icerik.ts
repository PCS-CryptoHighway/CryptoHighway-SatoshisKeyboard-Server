/**
 * ═══════════════════════════════════════════════════════════════════════════
 * GÜN DEFTERİ — THE DAY LEDGER · İÇERİK BİLDİRİMİ (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok.
 *   Yalnız İÇERİK + KURAL bildirir ve `tests/icerik/gun-defteri-nobet.test.ts`
 *   tarafından okunur. Burada üretim kodu YOKTUR, üretimin ŞARTNAMESİ vardır.
 *
 * İLKE — "Dört saat döner, biri dönmez."
 *   Oyuncu bugün ne kadar hakkı kullandığını, hangi saatin ne zaman
 *   döndüğünü ve hangi katmanın HİÇ dönmediğini TEK yüzeyde görür. Defter
 *   bir ödül değil, oyuncunun kendi emeğinin MAKBUZUDUR.
 *
 * ═══ NİYE VAR — SESSİZ KAYIP, ÖLÇÜLDÜ ══════════════════════════════════════
 * `src/features/season/season.service.ts` → `tickSeasonXp` gövdesinde:
 *     if (used >= cfg.dailyCap) return;
 * Kota dolduğunda HXP **söylenmeden** düşer. Oyuncu oynamaya devam eder,
 * vuruşları sayılır, ama Highway Pass şeridi ARTIK İLERLEMEZ ve bunu hiçbir
 * yerde okumaz. Ağırlık merdiveninin 1. basamağı: *para/hak/veri SÖYLENMEDEN
 * kaybediliyorsa*.
 *
 * 🔴 BRIEF'İN İKİ CÜMLESİ DÜZELTİLDİ (ölçüm, 2026-09-10):
 *
 * (1) Brief bu satırı `season.service.ts:476` diye çapaladı. Bugün o satır
 *     `getDailyQuota` çağrısının olduğu bölge; kotayı düşüren satır
 *     `tickSeasonXp` GÖVDESİNDE. Satır referansı çürür, sembol çürümez
 *     ([[feedback_satir_referansi_curur]]) — bu dosyada hiçbir kanıt satır
 *     numarasıyla çapalanmamıştır.
 *
 * (2) Brief "sunucu sayacı yok, iOS elle yazılmış ikiz tablo basıyor" gibi
 *     okunabilecek bir kadraj kurdu. ÖLÇÜM: sunucu tarafı ZATEN VAR —
 *     `getDailyQuota` her metrik için `{ metric, xp, dailyCap, used,
 *     remaining }` üretiyor ve `getSeasonHome` bunu `dailyQuota` alanıyla
 *     tele koyuyor. Yani **kablo doğruyu taşıyor, YÜZEY söylemiyor.**
 *     İstemci tarafı hâlâ ikiz tablo: `HighwayPassView.swift` → `hxpSources`
 *     içinde `dailyCap: 50` gibi SABİT literaller ve satır sonunda
 *     `"×%d/day"` — yani TAVAN yazılı, KULLANIM yazılı değil. Boşluk
 *     sunucuda değil YÜZEYDE. Defterin işi yeni bir sayaç doğurmak değil,
 *     var olan sayacı GÖRÜNÜR kılmaktır ([[feedback_canlida_kurulu_calisti_degil]]).
 *
 * (3) Brief KALICI katmanın kanıtını `resetStreak`e bağladı. O fonksiyon
 *     gerçekten `longestStreak`e dokunmuyor — ama ÖLÇÜM şunu da söylüyor:
 *     `resetStreak` **hiçbir yerden çağrılmıyor** (`grep -rn "resetStreak"
 *     src` → yalnız kendi tanımı). Gerçek sıfırlama `recordActivity`
 *     içindeki `newStreak = 1` dalıdır. Bu yüzden bu bildirim KALICI
 *     katmanı ölü koda değil, ÜÇ CANLI `Math.max` satırına çapalar
 *     ([[feedback_yokluk_iddiasi]] — "YOK" demek kapsam + yöntem ister).
 *
 * ═══ KANAL — İKİ CANLI, İKİ KARANLIK (hepsi ölçüldü) ═══════════════════════
 * Defterin YÜZEYİ kazanılmaz, SATIRLARI kazanılır; her satırı kendi kanalı
 * basar. Kanalı KAPALI olan satır HİÇ BASILMAZ — kilitli/soluk da değil,
 * YOK. Emsal zaten canlı: `HighwayPassView.swift` arena satırını
 * `if arenaVM.isAvailable` ile tamamen gizliyor.
 *
 * ═══ SATIŞ — YOKTUR, VE ÜÇ SEBEBİ VAR ══════════════════════════════════════
 *  1. Kotanın nerede durduğunu paralı yapmak "zorluğu gizlemek"tir; zorluk
 *     satılamaz/gizlenemez/sahte olamaz.
 *  2. Kota yenilemesi · "hemen bitir" jetonu · streak-freeze · telafi jetonu
 *     YOK. Kota bittiğinde tek yol yarın gelmektir.
 *  3. Defterin varlık sebebi bir SESSİZ KAYBI kapatmaktır; sessiz kaybın
 *     kapatılması için para alınamaz.
 */

// ═══════════════════════════════════════════════════════════════════════════
// 1. SÖZLÜK — kapalı kelime dağarcıkları
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Oyunun KAZANIM kanalları (anayasa listesi). Kapalı: bir içerik parçası bu
 * adlardan birini taşımıyorsa ÜRETİLMEZ — "kanalı olmayan içerik ölü
 * içeriktir".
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
  'LFA_DROP',
  'LFA_COMBO',
  'ODUL',
  'ZINCIR',
  'STREAK',
  'SIRALAMA',
  'QUEST',
  'HIGHWAY_PASS',
  'VIP',
  'ETKINLIK',
] as const;

/** Görsel dil ayrımı — anayasa: kazanılan ile satın alınan AYNI dili konuşmaz. */
export type GorselDil = 'KAZANIM' | 'SATIN_ALIM';

/** KAZANIM tarafı: kanıt-rozeti altını (`Color.brandGold`, iOS kanonu). */
export const KAZANIM_TOKENLARI: readonly string[] = ['brandGold'] as const;

/** SATIN_ALIM tarafı NÖTR kalır — altın YOK. */
export const SATIN_ALIM_TOKENLARI: readonly string[] = [
  'brandMuted',
  'colorTextMutedDark2',
  'surfaceNeutral',
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 2. DÖRT RİTİM — her sayaç BİR saate bağlıdır, biri hiçbirine
// ═══════════════════════════════════════════════════════════════════════════

export type Ritim = 'GUN' | 'HAFTA' | 'SEZON' | 'KALICI';

export const RITIMLER: readonly Ritim[] = ['GUN', 'HAFTA', 'SEZON', 'KALICI'] as const;

export interface RitimTanimi {
  ritim: Ritim;
  /** EN kanonik ad — ekranda başlık. */
  enAd: string;
  /** TR paritesi. */
  trAd: string;
  /** Bu ritim DÖNER mi? Tam olarak biri `false` olmalıdır. */
  doner: boolean;
  /**
   * Saatin sembolü — sunucudaki TANIM. `null` yalnız dönmeyen katmanda.
   * Sembolle çapalı; satır numarası YOK ([[feedback_satir_referansi_curur]]).
   */
  saatSembolu: string | null;
  /** Sembolün yaşadığı dosya (repo köküne göre). */
  saatDosyasi: string | null;
  /** Oyuncuya yazılan saat cümlesi — MUTLAK, geri sayım DEĞİL. */
  enSaat: string;
  trSaat: string;
}

export const RITIM_TANIMLARI: readonly RitimTanimi[] = [
  {
    ritim: 'GUN',
    enAd: 'DAY',
    trAd: 'GÜN',
    doner: true,
    saatSembolu: 'toUtcMidnight',
    saatDosyasi: 'src/utils/time.ts',
    enSaat: 'Turns at 00:00 UTC.',
    trSaat: "00:00 UTC'de döner.",
  },
  {
    ritim: 'HAFTA',
    enAd: 'WEEK',
    trAd: 'HAFTA',
    doner: true,
    saatSembolu: 'getUtcWeekStart',
    saatDosyasi: 'src/utils/time.ts',
    enSaat: 'Turns Monday 00:00 UTC.',
    trSaat: "Pazartesi 00:00 UTC'de döner.",
  },
  {
    ritim: 'SEZON',
    enAd: 'SEASON',
    trAd: 'SEZON',
    doner: true,
    saatSembolu: 'getSeasonHome',
    saatDosyasi: 'src/features/season/season.service.ts',
    // `endsAt` bir kez yazılır ve ASLA uzatılmaz (dürüst-pencere kanonu).
    enSaat: "Turns at the season's end date. That date was written once and is never moved.",
    trSaat: 'Sezonun bitiş tarihinde döner. O tarih bir kez yazıldı ve asla oynatılmaz.',
  },
  {
    ritim: 'KALICI',
    enAd: 'PERMANENT',
    trAd: 'KALICI',
    doner: false,
    saatSembolu: null,
    saatDosyasi: null,
    enSaat: 'This layer has no clock. It has never reset.',
    trSaat: 'Bu katmanın saati yok. Hiç sıfırlanmadı.',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 3. KANAL KANITI — sembolle çapalı (satır kayar, sembol kalır)
// ═══════════════════════════════════════════════════════════════════════════

export interface KanalKaniti {
  kanal: KazanimKanali;
  /** Kanalın TANIM dosyası. */
  tanimDosyasi: string;
  tanimSembolu: string;
  /** ÇAĞRI yüzeyi — varlık ≠ rol; nöbet ikisini AYRI sayar. */
  cagriDosyasi: string;
  cagriKalibi: string;
  /**
   * `app.ts`teki mount satırı — BİREBİR. Nöbet bu satırın **sütun 0**'da
   * durduğunu ölçer: `if (…) {` bloğu içindeki mount'lar bu dosyada girintili
   * yazılır (emsal: `  app.use('/v3/exchange', …)`), dolayısıyla girintisizlik
   * "hiçbir koşulun içinde değil"in ölçülebilir hâlidir.
   */
  mountSatiri: string;
  /**
   * Bu kanalı kapatan bayraklar. Boş dizi = BAYRAKSIZ (doğrudan açık).
   *
   * ⚠ İDDİA NEREDE ÖLÇÜLÜR: bayraksızlık **TANIM dosyasında** ölçülür (orada
   * hiçbir `_ENABLED` / `evaluateFlagsForUser` geçmemelidir) + mount sütun
   * 0'dadır. ÇAĞRI dosyasında ölçülmez, çünkü bir dosyada BAŞKA bir şeyi
   * kapatan bayrak bulunabilir: `leaderboard.service.ts` içinde
   * `VIP_ENABLED` ve `ORDERS_ENABLED` var ama ikisi de rozet/kozmetik
   * kapısıdır, sıralamanın kendisini kapatmaz. Kaba bir "dosyada bayrak
   * geçiyor mu" taraması burada YANLIŞ KIRMIZI üretirdi
   * ([[feedback_ham_sayi_yaniltir]]).
   */
  bayraklar: readonly string[];
}

export const KANAL_KANITLARI: readonly KanalKaniti[] = [
  {
    // GÜN satırı — Daily LFA Challenge. Always-on, `LFA_ONLY_LAUNCH`ın DIŞINDA.
    kanal: 'QUEST',
    tanimDosyasi: 'src/features/daily-challenge/daily-challenge.controller.ts',
    tanimSembolu: 'getUserChallengeStatusHandler',
    cagriDosyasi: 'src/features/daily-challenge/daily-challenge.route.ts',
    cagriKalibi: 'getUserChallengeStatusHandler',
    mountSatiri: "app.use('/daily-challenge', dailyChallengeRouter);",
    bayraklar: [],
  },
  {
    // GÜN/SEZON HXP satırları — kotanın kendisi burada düşüyor.
    kanal: 'HIGHWAY_PASS',
    tanimDosyasi: 'src/features/season/season.service.ts',
    tanimSembolu: 'tickSeasonXp',
    cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
    cagriKalibi: 'tickSeasonXp(userId',
    mountSatiri: "app.use('/season', seasonRouter);",
    bayraklar: ['SEASON_ENABLED'],
  },
  {
    // KALICI satırlar — üç `Math.max` merdiveni burada.
    kanal: 'STREAK',
    tanimDosyasi: 'src/features/mission/mission.progress.service.ts',
    tanimSembolu: 'recordActivity',
    cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
    cagriKalibi: "recordActivity(userId, 'EXECUTE'",
    mountSatiri: "app.use('/lfa', lfaRouter);",
    bayraklar: [],
  },
  {
    kanal: 'ZINCIR',
    tanimDosyasi: 'src/features/mission/mission.progress.service.ts',
    tanimSembolu: 'recordActivity',
    cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
    cagriKalibi: "recordActivity(userId, 'EXECUTE'",
    mountSatiri: "app.use('/lfa', lfaRouter);",
    bayraklar: [],
  },
  {
    kanal: 'LFA_COMBO',
    tanimDosyasi: 'src/features/mission/mission.progress.service.ts',
    tanimSembolu: 'recordActivity',
    cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
    cagriKalibi: "recordActivity(userId, 'EXECUTE'",
    mountSatiri: "app.use('/lfa', lfaRouter);",
    bayraklar: [],
  },
  {
    // HAFTA satırı + KALICI mühürler.
    kanal: 'SIRALAMA',
    tanimDosyasi: 'src/utils/time.ts',
    tanimSembolu: 'resolveCurrentPeriod',
    cagriDosyasi: 'src/features/leaderboard/leaderboard.service.ts',
    cagriKalibi: 'resolveCurrentPeriod(',
    mountSatiri: "app.use('/leaderboards', leaderboardRouter);",
    bayraklar: [],
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 4. DEFTERİN SATIRLARI — her satır bir SAYAÇ + bir SAAT + bir KANAL
// ═══════════════════════════════════════════════════════════════════════════

export interface DefterSatiri {
  kimlik: string;
  ritim: Ritim;
  /** EN kanonik satır adı. */
  enAd: string;
  trAd: string;
  /**
   * Sayının GELDİĞİ yer. **Daima SUNUCU.** İstemci literali kaynak olamaz —
   * defter, düzeltmeye geldiği kusuru tekrar edemez.
   */
  kaynakDosyasi: string;
  kaynakSembolu: string;
  /** Sunucu yanıtında okunacak alan adı. */
  kaynakAlani: string;
  kanal: KazanimKanali;
  /** Bu sayacı büyüten EMEK (sunucu `EffortMetric` adı) — yoksa `null`. */
  emekKaynagi: string | null;
  /** Satırın TAVANI var mı (kota) — `false` ise "N/M" değil düz sayı. */
  kotaVar: boolean;
  /** Kapalıyken satırı yok eden bayraklar. Boş = bayraksız. */
  bayraklar: readonly string[];
  /** Bayraklı satır kapalıyken TAMAMEN gizlenir mi? Bayraklıysa ZORUNLU true. */
  karanliktaGizlenir: boolean;
  gorselDil: GorselDil;
  token: string;
}

export const DEFTER_SATIRLARI: readonly DefterSatiri[] = [
  // ── GÜN ──────────────────────────────────────────────────────────────────
  {
    kimlik: 'gun.zincir',
    ritim: 'GUN',
    enAd: 'Chain today',
    trAd: 'Bugünkü zincir',
    kaynakDosyasi: 'src/features/daily-challenge/daily-challenge.service.ts',
    kaynakSembolu: 'bugunkuZincir',
    kaynakAlani: 'currentChain',
    kanal: 'QUEST',
    emekKaynagi: 'EXECUTE',
    kotaVar: true,
    bayraklar: [],
    karanliktaGizlenir: false,
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  {
    kimlik: 'gun.hxp.giris',
    ritim: 'GUN',
    enAd: 'Daily login',
    trAd: 'Günlük giriş',
    kaynakDosyasi: 'src/features/season/season.service.ts',
    kaynakSembolu: 'getDailyQuota',
    kaynakAlani: 'dailyQuota',
    kanal: 'HIGHWAY_PASS',
    emekKaynagi: 'LOGIN',
    kotaVar: true,
    bayraklar: ['SEASON_ENABLED'],
    karanliktaGizlenir: true,
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  {
    kimlik: 'gun.hxp.omegatsu',
    ritim: 'GUN',
    enAd: 'Omegatsu complete',
    trAd: 'Omegatsu tamamlama',
    kaynakDosyasi: 'src/features/season/season.service.ts',
    kaynakSembolu: 'getDailyQuota',
    kaynakAlani: 'dailyQuota',
    kanal: 'HIGHWAY_PASS',
    emekKaynagi: 'OMEGATSU_COMPLETE',
    kotaVar: true,
    bayraklar: ['SEASON_ENABLED'],
    karanliktaGizlenir: true,
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  {
    kimlik: 'gun.hxp.dusus',
    ritim: 'GUN',
    enAd: 'LFA drop',
    trAd: 'LFA düşüşü',
    kaynakDosyasi: 'src/features/season/season.service.ts',
    kaynakSembolu: 'getDailyQuota',
    kaynakAlani: 'dailyQuota',
    kanal: 'HIGHWAY_PASS',
    emekKaynagi: 'LFA_DROP',
    kotaVar: true,
    bayraklar: ['SEASON_ENABLED'],
    karanliktaGizlenir: true,
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  {
    kimlik: 'gun.hxp.takas',
    ritim: 'GUN',
    enAd: 'Market trade',
    trAd: 'Market işlemi',
    kaynakDosyasi: 'src/features/season/season.service.ts',
    kaynakSembolu: 'getDailyQuota',
    kaynakAlani: 'dailyQuota',
    kanal: 'HIGHWAY_PASS',
    emekKaynagi: 'TRADE_COMPLETE',
    kotaVar: true,
    bayraklar: ['SEASON_ENABLED'],
    karanliktaGizlenir: true,
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  {
    // ÇİFT KARANLIK: hem sezon hem arena bayrağı. Bugün ulaşılamaz —
    // ve tam da bu yüzden bildirimde DURUYOR: satır olarak DOĞAR, kanalı
    // kapalıyken HİÇ görünmez. Emsal `if arenaVM.isAvailable`.
    kimlik: 'gun.hxp.arena',
    ritim: 'GUN',
    enAd: 'Arena bout',
    trAd: 'Arena maçı',
    kaynakDosyasi: 'src/features/season/season.service.ts',
    kaynakSembolu: 'getDailyQuota',
    kaynakAlani: 'dailyQuota',
    kanal: 'HIGHWAY_PASS',
    emekKaynagi: 'FIGHTARENA_BOUT',
    kotaVar: true,
    bayraklar: ['SEASON_ENABLED', 'FIGHTARENA_ENABLED'],
    karanliktaGizlenir: true,
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  // ── HAFTA ────────────────────────────────────────────────────────────────
  {
    kimlik: 'hafta.siralama',
    ritim: 'HAFTA',
    enAd: 'Weekly standing',
    trAd: 'Haftalık sıra',
    kaynakDosyasi: 'src/utils/time.ts',
    kaynakSembolu: 'resolveCurrentPeriod',
    kaynakAlani: 'periodStart',
    kanal: 'SIRALAMA',
    emekKaynagi: null,
    kotaVar: false,
    bayraklar: [],
    karanliktaGizlenir: false,
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  // ── SEZON ────────────────────────────────────────────────────────────────
  {
    kimlik: 'sezon.serit',
    ritim: 'SEZON',
    enAd: 'Season track',
    trAd: 'Sezon şeridi',
    kaynakDosyasi: 'src/features/season/season.service.ts',
    kaynakSembolu: 'getSeasonHome',
    kaynakAlani: 'season.endsAt',
    kanal: 'HIGHWAY_PASS',
    emekKaynagi: null,
    kotaVar: false,
    bayraklar: ['SEASON_ENABLED'],
    karanliktaGizlenir: true,
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  // ── KALICI ───────────────────────────────────────────────────────────────
  {
    kimlik: 'kalici.enUzunSeri',
    ritim: 'KALICI',
    enAd: 'Longest streak',
    trAd: 'En uzun Streak',
    kaynakDosyasi: 'src/features/mission/mission.progress.service.ts',
    kaynakSembolu: 'recordActivity',
    kaynakAlani: 'longestStreak',
    kanal: 'STREAK',
    emekKaynagi: 'EXECUTE',
    kotaVar: false,
    bayraklar: [],
    karanliktaGizlenir: false,
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  {
    kimlik: 'kalici.enUzunZincir',
    ritim: 'KALICI',
    enAd: 'Longest chain',
    trAd: 'En uzun zincir',
    kaynakDosyasi: 'src/features/mission/mission.progress.service.ts',
    kaynakSembolu: 'recordActivity',
    kaynakAlani: 'longestChainCount',
    kanal: 'ZINCIR',
    emekKaynagi: 'EXECUTE',
    kotaVar: false,
    bayraklar: [],
    karanliktaGizlenir: false,
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  {
    kimlik: 'kalici.enYuksekAps',
    ritim: 'KALICI',
    enAd: 'Peak effort',
    trAd: 'Tepe efor',
    kaynakDosyasi: 'src/features/mission/mission.progress.service.ts',
    kaynakSembolu: 'recordActivity',
    kaynakAlani: 'bestPeakAps',
    kanal: 'LFA_COMBO',
    emekKaynagi: 'EXECUTE',
    kotaVar: false,
    bayraklar: [],
    karanliktaGizlenir: false,
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
  {
    kimlik: 'kalici.muhurler',
    ritim: 'KALICI',
    enAd: 'Sealed ranks',
    trAd: 'Mühürlü sıralar',
    kaynakDosyasi: 'src/features/statistics/statistics.service.ts',
    kaynakSembolu: 'getLfaSealedRanks',
    kaynakAlani: 'sealed',
    kanal: 'SIRALAMA',
    emekKaynagi: null,
    kotaVar: false,
    bayraklar: [],
    karanliktaGizlenir: false,
    gorselDil: 'KAZANIM',
    token: 'brandGold',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 5. KALICI KATMANIN KOD KANITI — iddia değil, üç `Math.max`
// ═══════════════════════════════════════════════════════════════════════════

export interface KaliciKanit {
  /** Prisma alanı — sıfırlanmayan katmanın taşıyıcısı. */
  alan: string;
  /** Bu alanı MONOTONİK yapan kalıp; nöbet yorumsuz kaynakta arar. */
  monotonKalip: string;
  /** Bu alana ASLA yazılmaması gereken değer. */
  yasakYazim: string;
  dosya: string;
}

export const KALICI_KANITLARI: readonly KaliciKanit[] = [
  {
    alan: 'longestStreak',
    monotonKalip: 'Math.max(progress.longestStreak',
    yasakYazim: 'longestStreak: 0',
    dosya: 'src/features/mission/mission.progress.service.ts',
  },
  {
    alan: 'longestChainCount',
    monotonKalip: 'Math.max(progress.longestChainCount',
    yasakYazim: 'longestChainCount: 0',
    dosya: 'src/features/mission/mission.progress.service.ts',
  },
  {
    alan: 'bestPeakAps',
    monotonKalip: 'Math.max(progress.bestPeakAps',
    yasakYazim: 'bestPeakAps: 0',
    dosya: 'src/features/mission/mission.progress.service.ts',
  },
] as const;

/**
 * KOTANIN DÜŞTÜĞÜ SATIR — defterin varlık sebebi. Nöbet bunun HÂLÂ orada
 * olduğunu ölçer: kayıp gerçekten sessizse defter gereklidir; biri o satırı
 * kaldırırsa bu bildirim yeniden okunmalıdır.
 */
export const SESSIZ_KAYIP = {
  dosya: 'src/features/season/season.service.ts',
  fonksiyon: 'tickSeasonXp',
  kalip: 'if (used >= cfg.dailyCap) return;',
  /** Kayıpta oyuncuya söylenmeyen şey. */
  kaybolan: 'HXP',
  /** Kayıpta ETKİLENMEYENLER — defter bunları ADIYLA söylemek zorundadır. */
  //   P1X adı görünmez (h.34): para EN "Virtual $" · TR "Sanal $" — iki dilde
  //   ortak ad `$` (iOS `gun_defteri_icerik_guard` Y16 aynı listeyi iki dilde arar).
  etkilenmeyenler: ['score', '$', 'drop'] as readonly string[],
  /** Add-only (Blok 318, KARAR 110 b + 57): aynı liste TR sözüyle, rol rol — score = «skor», drop = «düşüş».
   *  TR tesellisi bunları adıyla sayar; EN listesi kod/EN adı olarak aynen kalır. */
  etkilenmeyenlerTr: ['skor', '$', 'düşüş'] as readonly string[],
} as const;

/**
 * TAVAN BİR **SAYI** SINIRIDIR, PUAN SINIRI DEĞİL — ve bu ayrım
 * `tickSeasonXp`te kodla yaşıyor: `dailyCap` olayları sayar, `grantedXp`
 * DOUBLE_YIELD'de ikiye katlanır. Yani ×2 etkinlikte tavan DEĞİŞMEZ, her
 * olayın DEĞERİ değişir. Defter bunu yazmazsa oyuncu "×2 daha çok hak"
 * sanır — bu bir sahte vaat olurdu.
 */
export const TAVAN_NEYI_SAYAR = {
  sayilan: 'olay',
  sayilmayan: 'puan',
  ikiKatEden: 'DOUBLE_YIELD',
  tavanDegisirMi: false,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 6. ERTELEME — kalıcı olarak yoktur
// ═══════════════════════════════════════════════════════════════════════════

export const ERTELEME = {
  /** Kaçırılan günü telafi eden HİÇBİR yol yoktur. */
  telafiYolu: null as string | null,
  /** Kota dolduğunda tek yol. */
  tekYol: 'yarın',
  /** Parayla yenilenebilir mi. */
  parayla: false,
  /** Reklamla yenilenebilir mi. */
  reklamla: false,
} as const;

/**
 * ERTELEMEYİ SATAN AFORDANSLARIN ŞEKİLLERİ — tek kaynak.
 *
 * 🔴 NİYE VAR (2026-09-13, mutasyon M10): yasak afordans listesinden bir üye
 * silindi ve nöbet 59/59 YEŞİL kaldı. Yasa yalnız `length > 4` bakıyordu;
 * liste altı üyeliyken bir-iki üye SESSİZCE eriyebiliyordu. Eriyen bir yasak
 * listesi, bir gün o afordansın eklenmesine kapı açar ve hiçbir kapı yanmaz.
 *
 * Şekiller burada durur; İKİ yasa da buradan okur:
 *   · gerçek afordanslar hiçbir şekle UYMAYACAK
 *   · yasak liste her şekli KAPSAYACAK (sayı değil ŞEKİL kapsamı)
 */
export const TEHLIKELI_SEKILLER: readonly string[] = [
  'YENILE',
  'BITIR',
  'ATLA',
  'HIZLANDIR',
  'FREEZE',
  'TELAFI',
] as const;

export const SATIS = {
  satilir: false,
  /** Bu yüzeyde ASLA doğmayacak afordanslar. */
  yasakAfordanslar: [
    'KOTA_YENILE',
    'HEMEN_BITIR',
    'STREAK_FREEZE',
    'TELAFI_JETONU',
    'GUN_ATLA',
    'SAYAC_HIZLANDIR',
  ] as readonly string[],
  /** Yüzeydeki gerçek afordanslar — hepsi okuma/gezinme. */
  gercekAfordanslar: ['DEFTERI_AC', 'TAKVIMDE_GUN_SEC', 'SATIR_ACIKLAMASI'] as readonly string[],
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 7. KAÇIRILAN GÜN — dürüstçe yazılır, SUÇLANMAZ
// ═══════════════════════════════════════════════════════════════════════════

export const KACIRILAN_GUN = {
  /** Takvimde görünür mü. */
  gorunur: true,
  /** Etiket (EN kanonik) + TR paritesi. */
  enEtiket: 'MISSED',
  trEtiket: 'KAÇIRILDI',
  /** Suçlama dili taşır mı. */
  suclama: false,
  /**
   * KALICI katmanın KENDİNİ İSPATLADIĞI gün budur: `currentStreak` 0'lanır,
   * `longestStreak` yerinde kalır. Defterin "bu katman sıfırlanmadı" cümlesi
   * tam o gün DOĞRULANIR — bu yüzden kaçırılan gün bir ceza ekranı değil,
   * bir KANIT ekranıdır.
   */
  kanitGunuMu: true,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 8. HAREKET — bir efekt CANLI, üçü PARK (taban ölçümü yok)
// ═══════════════════════════════════════════════════════════════════════════

export type HareketDurumu = 'CANLI' | 'PARK';

export interface HareketKalemi {
  kimlik: string;
  durum: HareketDurumu;
  /** CANLI ise kullanılan RDL token'ı; PARK ise `null`. */
  rdlToken: string | null;
  /**
   * Kare bütçesi cümlesi. CANLI için NEYE dayandığı yazılır; PARK için
   * "ölçülmedi" gerekçesi `parkSebebi`ne düşer.
   */
  kareButcesi: string | null;
  /** Reduce Motion açıkken ne GÖRÜNÜR — boşluk değil, dürüst hâl. */
  reduceMotion: string;
  /** Ne zaman başlar, ne zaman DURUR. */
  yasamDongusu: string;
  /** `repeatForever` kullanır mı — bu yüzeyde daima false. */
  repeatForever: boolean;
  /** PARK ise YAZILI sebep; CANLI ise `null`. */
  parkSebebi: string | null;
}

export const HAREKET: readonly HareketKalemi[] = [
  {
    // Satır varışı YENİ bir maliyet sınıfı DEĞİL: uygulamanın zaten
    // kullandığı varış jesti. `RDLMotion.reveal` = easeOut(0.22),
    // `staggerDelay` tavanı 6 (0.035 × 6 = 210 ms) — cascade panelin kendi
    // kaymasının İÇİNDE biter, iki animasyon değil TEK jest.
    kimlik: 'satir-varisi',
    durum: 'CANLI',
    rdlToken: 'RDLMotion.reveal',
    kareButcesi:
      'Yeni maliyet sınıfı yok: opaklık + küçük ofset, ≤6 kademe, yeni katman/blur/gölge YOK. ' +
      'Aynı token uygulamada zaten canlı; bu yüzey ek bir çizim yükü doğurmaz.',
    reduceMotion:
      'Kademe düşer, satırlar TAM ve OKUNUR hâlde anında yerinde durur — sayılar ilk kareden itibaren doğru.',
    yasamDongusu: 'Yüzey açılışında bir kez; 210 ms içinde biter, tekrar etmez.',
    repeatForever: false,
    parkSebebi: null,
  },
  {
    kimlik: 'sayac-tirmanisi',
    durum: 'PARK',
    rdlToken: null,
    kareButcesi: null,
    reduceMotion: 'Sayı doğrudan son değerinde yazılır (park hâlinin kendisi).',
    yasamDongusu: 'Yok — üretilmedi.',
    repeatForever: false,
    parkSebebi:
      '"38/50" sayısını 0\'dan tırmandırmak her karede metin yeniden ölçümü demektir ve bu yüzeyde ' +
      'ana iş parçacığı taban ölçümü YOK. Ölçülmemiş maliyet eklenmez; üstelik tırmanış, okunması ' +
      'gereken bir sayıyı gecikmeli yapar.',
  },
  {
    kimlik: 'kota-halkasi-nabzi',
    durum: 'PARK',
    rdlToken: null,
    kareButcesi: null,
    reduceMotion: 'Halka sabit; dolu oran statik yay olarak çizilir.',
    yasamDongusu: 'Yok — üretilmedi.',
    repeatForever: false,
    parkSebebi:
      'Nabız atan bir kota halkası aciliyet üretir ve geri sayımı bir baskı aracına çevirir. ' +
      'Hem yasak (sahte aciliyet) hem ölçülmemiş (sürekli çizim). İki sebeple de PARK.',
  },
  {
    kimlik: 'gun-kapanis-toreni',
    durum: 'PARK',
    rdlToken: null,
    kareButcesi: null,
    reduceMotion: 'Gün kapanışı düz metin satırı olarak yazılır.',
    yasamDongusu: 'Yok — üretilmedi.',
    repeatForever: false,
    parkSebebi:
      "Kutlama grameri PnLCelebrationOverlay DNA'sına ve achievement host'a bağlanmayı gerektirir; " +
      'o tetikler bu turda BAŞKA bir hatta açık. İzole ses/overlay gürültüdür — bağlanamıyorsa üretilmez.',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 9. UX — yüzey, dokunuş, erişilebilirlik
// ═══════════════════════════════════════════════════════════════════════════

export const UX = {
  /** Defterin düştüğü yüzey. */
  yuzey: 'Profile › Day Ledger',
  /** Ana yoldan kaç dokunuş. */
  dokunusSayisi: 2,
  dokunusYolu: ['Profile tab', 'DAY LEDGER row'],
  /** İkinci giriş: Highway Pass'in EARN HXP kartından tek dokunuş. */
  ikinciGiris: 'Highway Pass › EARN HXP card › DAY LEDGER row',
  ikinciGirisDokunus: 1,
  /** Minimum hedef alanı (pt). */
  minHedefPt: 44,
  /**
   * Dokunulabilir tek şeyler: satır açıklaması ve takvimdeki gün hücresi.
   * Her ikisi de VoiceOver'a DÜĞME der.
   */
  dugmeSayanlar: ['SATIR_ACIKLAMASI', 'TAKVIMDE_GUN_SEC'] as readonly string[],
  /** Salt-okunur satırlar düğme TAKLİDİ yapmaz. */
  saltOkunurDugmeTaklidiYapar: false,
  /** Bu yüzeyde satın alınabilir hiçbir öge yoktur ⇒ nötr token da yoktur. */
  satinAlinabilirOgeSayisi: 0,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 10. OYUNCU METİNLERİ — EN kanonik, TR paritesi
// ═══════════════════════════════════════════════════════════════════════════

export interface IcerikParcasi {
  kimlik: string;
  /** EN kanonik. */
  enMetin: string;
  /** TR paritesi. `null` = [K-BLOK] BİLEREK ÇEVRİLMEZ (mantra/damga). */
  trMetin: string | null;
  kanal: KazanimKanali;
  gorselDil: GorselDil;
  token: string;
  yuzey: string;
}

export const METINLER: readonly IcerikParcasi[] = [
  {
    kimlik: 'baslik',
    enMetin: 'THE DAY LEDGER',
    trMetin: 'GÜN DEFTERİ',
    kanal: 'QUEST',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Day Ledger',
  },
  {
    // [K-BLOK] — mantra EN kalır. Dört saatin üçü döner, biri dönmez.
    kimlik: 'mantra',
    enMetin: 'FOUR CLOCKS TURN. ONE DOES NOT.',
    trMetin: null,
    kanal: 'STREAK',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Day Ledger › header',
  },
  {
    kimlik: 'tanim',
    enMetin:
      'Everything you spent today, written down: which right you used, how much of it is left, ' +
      'which clock it answers to, and which layer answers to none.',
    trMetin:
      'Bugün harcadığın her şey yazılı: hangi hakkı kullandın, ne kadarı kaldı, hangi saate ' +
      'bağlı ve hangi katman hiçbirine bağlı değil.',
    kanal: 'QUEST',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Day Ledger › header',
  },
  {
    kimlik: 'kalici-beyani',
    enMetin:
      'PERMANENT — this layer has no clock and has never reset. A day you did not play cannot ' +
      'lower it, and there is nothing on sale that can raise it.',
    trMetin:
      'KALICI — bu katmanın saati yok ve hiç sıfırlanmadı. Oynamadığın bir gün onu düşüremez, ' +
      've onu yükseltebilecek satılık hiçbir şey yok.',
    kanal: 'STREAK',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Day Ledger › PERMANENT',
  },
  // 🔴 2026-09-12 — BU CÜMLE SABİTKEN EKRAN KENDİ SAYISINI YALANLIYORDU.
  //   Metriğin adı ve sayıları ELLE yazılıydı ("OMEGATSU … 50 of 50") ama
  //   basılma koşulu "HERHANGİ bir kota doldu" idi. Simülatör karesinde
  //   dolan satır `Daily login 1/1`di ve cümle iki satır yukarıdaki
  //   `Omegatsu complete 0/50` satırıyla ÇELİŞİYORDU.
  //   ⇒ Cümle artık BİÇİMLİDİR: dolan satırı ADIYLA anar, KENDİ sayılarını
  //     taşır. Sabit sayı taşıyan bir cümle, koşulu değiştiği an yalan olur.
  {
    kimlik: 'kota-doldu',
    enMetin: 'FULL FOR TODAY — %1$@, %2$d of %3$d.',
    trMetin: 'BUGÜN DOLDU — %1$@, %2$d/%3$d.',
    kanal: 'HIGHWAY_PASS',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Day Ledger › DAY',
  },
  // TESELLİ AYRI CÜMLEDİR ÇÜNKÜ KAPSAMI DARDIR: "yalnız HXP bekler" yalnız
  // HXP kotaları için doğrudur. `gun.zincir` (Chain today) bir HXP kotası
  // değil günlük görev zinciridir; onun dolmasında bu cümle basılmaz.
  {
    kimlik: 'kota-doldu-hxp',
    enMetin:
      'Your runs still count: score, Virtual $ and drop are untouched. Only HXP waits for the ' +
      'next day, which opens at 00:00 UTC.',
    trMetin:
      'Koşuların sayılmaya devam ediyor: skor, Sanal $ ve düşüş etkilenmiyor. Yalnız HXP ' +
      "sonraki güne kalıyor; o gün 00:00 UTC'de açılıyor.",
    kanal: 'HIGHWAY_PASS',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Day Ledger › DAY',
  },
  {
    kimlik: 'tavan-neyi-sayar',
    enMetin:
      'A cap counts events, not points. During a 2x window each event is worth double, and the ' +
      'cap stays exactly where it was.',
    trMetin:
      'Tavan olayları sayar, puanları değil. 2x penceresinde her olayın değeri iki katına çıkar, ' +
      'tavan olduğu yerde kalır.',
    kanal: 'ETKINLIK',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Day Ledger › DAY › info',
  },
  {
    kimlik: 'kacirilan-gun',
    enMetin:
      'MISSED — you did not play on this day. It is written here because the ledger writes what ' +
      'happened. Your streak restarted at one. The permanent layer below did not move.',
    trMetin:
      'KAÇIRILDI — bu gün oynamadın. Burada yazıyor çünkü defter olanı yazar. Streak\'in birden ' +
      'yeniden başladı. Aşağıdaki kalıcı katman yerinden oynamadı.',
    kanal: 'STREAK',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Day Ledger › calendar',
  },
  {
    kimlik: 'gun-kapanisi',
    enMetin:
      "DAY CLOSED. Today's work was offered to four permanent counters: longest streak, longest " +
      'chain, peak effort, sealed ranks. Whatever passed its record kept it.',
    trMetin:
      'GÜN KAPANDI. Bugünün emeği dört kalıcı sayaca sunuldu: en uzun Streak, en uzun zincir, ' +
      'tepe efor, mühürlü sıralar. Rekorunu geçen ne varsa onu tuttu.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Day Ledger › day close',
  },
  {
    kimlik: 'bos-durum',
    enMetin:
      'NOTHING WRITTEN YET TODAY. The ledger fills from what you do: a chain, a drop, a trade. ' +
      'It has nothing to sell you and nothing to press you with. Come back after one round.',
    trMetin:
      'BUGÜN HENÜZ HİÇBİR ŞEY YAZILMADI. Defter yaptıklarından dolar: bir zincir, bir düşüş, ' +
      'bir işlem. Sana satacak bir şeyi ve seni sıkıştıracak bir şeyi yok. Bir turdan sonra dön.',
    kanal: 'QUEST',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Day Ledger (empty)',
  },
  {
    kimlik: 'lore',
    enMetin:
      'A ledger is not a scoreboard. A scoreboard tells you where you stand against everyone ' +
      'else; a ledger tells you what you actually spent. Three of these clocks will turn without ' +
      'asking you: the day at midnight, the week on Monday, the season on a date that was set ' +
      'before you arrived and will not be moved for anyone. The fourth clock does not exist. ' +
      'What you put in the permanent layer is not held there by a timer, a subscription, or a ' +
      'promise — it is held there because you did it, on a day that has already ended. The ' +
      'ledger keeps no secrets, sells no shortcuts, and never asks you to be quicker than you ' +
      'are. It only writes down what happened, and one day the writing is long enough to read.',
    trMetin:
      'Defter bir skor tablosu değildir. Skor tablosu herkese karşı nerede durduğunu söyler; ' +
      'defter gerçekte ne harcadığını söyler. Bu saatlerin üçü sana sormadan dönecek: gün gece ' +
      'yarısı, hafta pazartesi, sezon ise sen gelmeden önce belirlenmiş ve kimse için ' +
      'oynatılmayacak bir tarihte. Dördüncü saat yoktur. Kalıcı katmana koyduğun şeyi orada bir ' +
      'zamanlayıcı, bir abonelik ya da bir vaat tutmuyor — orada, çünkü onu sen yaptın ve o gün ' +
      'çoktan bitti. Defter sır tutmaz, kestirme satmaz ve senden olduğundan hızlı olmanı ' +
      'istemez. Yalnız olanı yazar, ve bir gün yazı okunacak kadar uzar.',
    kanal: 'STREAK',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Day Ledger › info',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 11. YASAK SÖZLÜKLER — nöbetin taradığı dil
// ═══════════════════════════════════════════════════════════════════════════

/**
 * SAHTE ACİLİYET. Referansta ödeme-arkası 23 ekranın 21'inde geri sayım
 * vardı; hiçbiri alınmadı. Mutlak saat ("00:00 UTC") ve kalan sayı SERBEST —
 * yasaklanan şey KARAR HIZLANDIRAN dildir.
 */
export const YASAK_ACILIYET: readonly string[] = [
  'last chance',
  'son şans',
  'hurry',
  'acele',
  'act now',
  'hemen al',
  'ends soon',
  'birazdan bitiyor',
  'expires',
  'süresi doluyor',
  'only today',
  'sadece bugün',
  'limited time',
  'sınırlı süre',
  'final hours',
  'son saatler',
  'countdown',
  'geri sayım',
] as const;

/** SAKİNLEŞTİRME. Zorluk bir bedel değil bir MÜLKİYET KANITIDIR. */
export const YASAK_SAKINLESTIRME: readonly string[] = [
  'don’t worry',
  "don't worry",
  'merak etme',
  'no pressure',
  'baskı yok',
  'take it easy',
  'rahat ol',
  'it’s okay',
  "it's okay",
  'sorun değil',
  'relax',
  'no big deal',
  'önemli değil',
] as const;

/** ERTELEME KOLAYLIĞI. Kalıcı yasak — pencere bir kez açılır. */
export const YASAK_ERTELEME: readonly string[] = [
  'streak freeze',
  'seri dondur',
  // KARAR 64 (d): rolün TR adı Streak oldu — yasak liste genişler, eksilmez.
  'Streak dondur',
  "Streak'i dondur",
  'freeze your streak',
  'repair',
  'onar',
  'revive',
  'canlandır',
  'restore your streak',
  'catch up',
  'telafi',
  'make-up token',
  'second chance',
  'ikinci şans',
  'skip a day',
  'gün atla',
] as const;

/** SUÇLAMA. Kaçırılan gün dürüstçe yazılır; oyuncu yargılanmaz. */
export const YASAK_SUCLAMA: readonly string[] = [
  'you failed',
  'başarısız oldun',
  'you lost',
  'kaybettin',
  'wasted',
  'boşa gitti',
  'disappointing',
  'hayal kırıklığı',
  'shame',
  'utan',
  'you should have',
  'yapmalıydın',
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 12. KOPYALANMAYACAKLAR — referanstan NE ALMADIK ve NİYE
// ═══════════════════════════════════════════════════════════════════════════

export interface Almadigimiz {
  kimlik: string;
  /** Referanstaki ölçülmüş hâl (özel isim YOK — yalnız mekanizma). */
  olculenHal: string;
  /** Almama gerekçesi. */
  niye: string;
}

export const ALMADIGIMIZ: readonly Almadigimiz[] = [
  {
    kimlik: 'geri-sayim-satis-hizlandiricisi',
    olculenHal:
      "Ödeme-arkası 23 ekranın 21'inde (%91) geri sayım var; ücretsiz ekranlarda oran %37, " +
      'kısmen-kilitlide %27. Sayaç ödeme yüzeyinde yoğunlaşıyor.',
    niye:
      'Geri sayım kararı hızlandırmak için kullanılmaz. Bu defterde saat bilgi taşır: mutlak an ' +
      'yazılır, animasyon yoktur, hiçbir sayaç nabız atmaz.',
  },
  {
    kimlik: 'ikinci-aciliyet-katmani',
    olculenHal:
      'Üç ekranda İKİ sayaç üst üste (vitrin ömrü + ayrı indirim sayacı; kaydın kendi ifadesi ' +
      '"kademeli aciliyet").',
    niye: 'Tek yüzeyde ikinci bir aciliyet katmanı kurulmaz. Bir satır, bir saat.',
  },
  {
    kimlik: 'harcama-tamponu-penceresi',
    olculenHal: 'Bilet düşme penceresi etkinlikten 2 gün ÖNCE kapanıyor — arada harcama tamponu.',
    niye:
      'Pencere bir kez yazılır ve asla uzatılmaz/kısaltılmaz; kazanım penceresiyle ödeme ' +
      'penceresi arasına yapay boşluk konmaz.',
  },
  {
    kimlik: 'suresi-dolan-kazanilmis-odul',
    olculenHal: 'Postadaki ödülde "süresi dolunca kaybolur" baskısı.',
    niye: 'KAZANILMIŞ ödül süresi dolduğu için alınmaz. Kazanım bir kez kazanılır.',
  },
  {
    kimlik: 'sayaci-satan-hizlandirici',
    olculenHal: '24 saatlik hızlandırıcılar sayacın kendisini satıyor.',
    niye:
      'Kota parayla yenilenmez, "hemen bitir" jetonu yoktur, streak-freeze ve telafi jetonu ' +
      'yoktur. Kota bittiğinde tek yol yarın gelmektir.',
  },
  {
    kimlik: 'enerji-bari',
    olculenHal: 'Kota mekaniğinin yaygın hâli: oynamayı kısan enerji/can barı, giriş bileti.',
    niye:
      'Kota OYNAMAYI kısmaz, yalnız ÖDÜL HIZINI. Vuruşlar sayılmaya devam eder; skor, P1X ve ' +
      "düşüş etkilenmez. LFA'ya giriş bileti doğmaz.",
  },
] as const;
