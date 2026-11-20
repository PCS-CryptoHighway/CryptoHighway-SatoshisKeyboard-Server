/**
 * ═══════════════════════════════════════════════════════════════════════════
 * PARALEL KULVAR — PARALLEL LANES · İÇERİK BİLDİRİMİ (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok ·
 *   iOS dosyasına dokunmaz. Yalnız İÇERİK + KURAL bildirir ve
 *   `tests/icerik/paralel-kulvar-nobet.test.ts` tarafından okunur.
 *   (Emsal: `src/content/kul-rafi/kul-rafi.icerik.ts`, aynı gün, kardeş hat.)
 *
 * İLKE — "Tek liste tek kaybetme yoludur."
 *   Aynı emek N ayrı eksende ölçülürse N kazanma yolu doğar. Bir kulvarda
 *   sonuncu olmak bir hüküm değil BİR ÖLÇÜMDÜR. Ve her tabloda oyuncunun
 *   satırı SABİT durur: mesafe bir duyguya değil bir SAYIYA döner.
 *
 * İKİ YÜZEY — biri var olanı DÜRÜSTLEŞTİRİR, biri KARANLIKTAN çıkarır:
 *   ① KULVAR ŞERİDİ  → mevcut sıralama ekranındaki mesafe grameri
 *   ② YÜKSEK SU      → 5 ölçü · 29 basamaklık kişisel rekor merdiveni;
 *                      bugün KODDA VAR ama yalnız kutlama tetikliyor,
 *                      kovalanabilir bir LİSTESİ YOK.
 *
 * ═══ BU BİLDİRİM BRIEF'TEN NEREDE AYRILIYOR (ve NİYE — ölçümle) ════════════
 * Brief: *"Dört tahtanın DÖRDÜNDE de kendi satırını + üstündekiyle SAYILI
 * farkı + ödül eşiğine kalan mesafeyi görür."* ÖLÇÜM bunun ÜÇTE İKİSİNİ
 * çürüttü; bildirim ölçüme uyduruldu, brief'e değil:
 *
 *   · `above` (üstündeki insan + çiğ fark) YALNIZ LFA'da üretiliyor.
 *     `marketSiram` · `streakSiram` · `mindLeagueSiram` üçü de `above: null`
 *     döndürüyor ve bu KASITLI (leaderboard.service.ts'in kendi damgası:
 *     *"hemen üstteki kişi ve çiğ tık farkı LFA'ya özgüdür"*). ⇒ Dört tahtada
 *     "sayılı fark" vaat eden bir metin YALAN olurdu. Bkz. `KULVARLAR`.
 *   · ÖDÜL yalnız İKİ canlı tahtada var: `leaderboard-rewards.seed.json`
 *     beş tahta tanıyor (minerift · fightarena · mergefall · market · lfa) —
 *     `streak` ve `mindleague` YOK. ⇒ Streak kulvarında "ödül eşiğine kalan
 *     mesafe" diye bir şey yoktur ve OLMADIĞI SÖYLENİR (`ODUL_YOK`).
 *   · DÖRDÜNCÜ KULVAR KARANLIK. `feature-flag.service.ts:seedPhaseFlags`
 *     bayrakları `enabled: false` DOĞURUYOR ve `TME_ENABLED` o listede.
 *     ⇒ Mind League bir kulvar olarak SAYILMAZ; bildirimde `KARANLIK`.
 *
 * ═══ VE BİR İKİZ SAYI BULUNDU (bu bildirimin en pahalı ölçümü) ═════════════
 * "Nöbet" kelimesi iki AYRI sayıyı adlandırıyor:
 *   · YÜKSEK SU'nun `watch` ölçüsü  = `longestStreak` (tüm zamanların en uzunu)
 *     — RecordsLedger `evaluate(watch: signalProgress.longestStreak)`.
 *   · STREAK KULVARI'nın sırası     = `currentStreak` (BUGÜNKÜ seri)
 *     — `streakSiram`: `score: ben.currentStreak`.
 * İki yüzey aynı kelimeyle iki sayı anlatırsa oyuncu birini yalancı sanır
 * ([[feedback_dolu_alan_dogru_deger_degil]] sınıfı). ⇒ Metinler AYRI yazıldı:
 * merdiven "EN UZUN", kulvar "ŞU ANKİ" der. Nöbet YASA-6 bunu çiviler.
 *
 * ═══ NEDEN "KAZANIM SİCİLİ" DEĞİL (kardeş yüzeyle karışmasın) ══════════════
 * Aynı gün inen `KazanimSiciliView` (PROOF SHELF) KAZANILMIŞ ŞEYLERİN
 * defteridir: ne, hangi kanaldan, ne zaman. YÜKSEK SU ise KENDİ SAYILARININ
 * merdivenidir: şu an kaç, sıradaki basamak kaç, kalan kaç. Biri MÜLKÜ sayar,
 * öteki MESAFEYİ. Aynı rafa konsalardı ikisi de okunmaz olurdu; ayrı yüzey.
 *
 * ═══ ⚠ KOMŞU HAT BİLDİRİMİ — `Profile` altında ÜÇÜNCÜ bir raf var ══════════
 * Bu tur içinde kardeş bir hat `src/content/kayit-salonu/` (THE RECORD HALL,
 * yüzey `Profile › Record Hall`) indi. ÜÇÜ AYRI ŞEYİ tutuyor ve sınır burada
 * YAZILI kalsın diye kaydediliyor:
 *   · PROOF SHELF   → KAZANILMIŞ ŞEY   (ne · hangi kanal · ne zaman)
 *   · RECORD HALL   → HER KOŞU         (atılan `LFAScoreEntry` satırları)
 *   · HIGH WATER    → HER ÖLÇÜNÜN ZİRVESİ + SIRADAKİ BASAMAK (mesafe)
 * Üçü aynı sekmenin altında yaşayabilir; ama üçünü TEK ekrana yığmak
 * "mesafe" ile "geçmiş"i aynı listeye sokar ve ikisi de okunmaz olur.
 * 🔴 KARAR ANA OTURUMDA: `Profile › Records` altında üç BÖLÜM mü, üç AYRI
 * yüzey mi. Bu bildirim tek başına o birleştirmeyi YAPMAZ — komşunun canlı
 * dosyasına dokunmak, ölçmediğim bir hattı bozmak olurdu.
 */

import { iosKokuYolu } from '../../core/ios-koku';

// ═══════════════════════════════════════════════════════════════════════════
// 1. SÖZLÜK — kapalı kelime dağarcıkları
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Oyunun KAZANIM kanalları. Kapalı liste: bir içerik parçası bu adlardan
 * birini taşımıyorsa ÜRETİLMEZ ("kanalı olmayan içerik ölü içeriktir").
 *
 * ⚠ Kardeş hattın (`kul-rafi`) aynı sözlüğünden IMPORT EDİLMEDİ ve bu bilinçli:
 * iki içerik hattını birbirine bağlayan bir test, ötekinin dosyası taşındığı
 * gün kırmızıya döner ve sebebi BU yasa olmaz. Güvence dize eşitliği değil,
 * YASA-1'in canlılık ölçümüdür (tanım + çağrı + bayrak).
 */
export type KazanimKanali =
  | 'LFA_COMBO'
  | 'SIRALAMA'
  | 'STREAK'
  | 'ODUL'
  | 'ZINCIR'
  | 'QUEST'
  | 'HIGHWAY_PASS'
  | 'VIP'
  | 'ETKINLIK';

export const KANALLAR: readonly KazanimKanali[] = [
  'LFA_COMBO', 'SIRALAMA', 'STREAK', 'ODUL',
  'ZINCIR', 'QUEST', 'HIGHWAY_PASS', 'VIP', 'ETKINLIK',
] as const;

/** Görsel dil ayrımı — anayasa: kazanılan ile satın alınan AYNI dili konuşmaz. */
export type GorselDil = 'KAZANIM' | 'SATIN_ALIM';

/**
 * KAZANIM tarafının token'ları.
 * · `brandGold` — kanıt rengi (Color.swift `FFD700`); CharacterHeroCard'da
 *   yalnız `isEarned` (5/5) altında yaşıyor: altın KAZANILIR.
 * · `brandCyan` — kazanım tarafının NÖTR aksanı; RecordsLedger'ın kendi
 *   fallback'i (`35E0FF`) ve LeaderBoard şeritlerinin kanonu. Kazanım
 *   tarafındadır ama tören rengi DEĞİLDİR: mesafe bilgisi altın giymez.
 */
export const KAZANIM_TOKENLARI: readonly string[] = ['brandGold', 'brandCyan'] as const;

/** SATIN_ALIM tarafı NÖTR kalır — altın YOK, cyan YOK. */
export const SATIN_ALIM_TOKENLARI: readonly string[] = [
  'brandMuted',
  'surfaceNeutral',
] as const;

/**
 * TÖREN RENGİ — yalnız KAZANILMIŞ bir basamak/eşik giyer. Mesafe, sıra ve
 * "kalan" sayıları bu rengi GİYEMEZ: henüz kazanılmamış bir şeyi altınla
 * boyamak, kanıt rengini enflasyona uğratır.
 */
export const TOREN_TOKENI = 'brandGold' as const;

// ═══════════════════════════════════════════════════════════════════════════
// 2. KANAL KANITI — sembolle çapalı (satır kayar, sembol kalır)
// ═══════════════════════════════════════════════════════════════════════════

export interface KanalKaniti {
  kanal: KazanimKanali;
  /** Kanalın yaşadığı dosya (repo köküne göre). */
  dosya: string;
  /** Tanımın sembolü — nöbet bunun TANIM olarak var olduğunu sınar. */
  tanimSembolu: string;
  /** Çağrı yüzeyi — nöbet en az bir ÇAĞRI olduğunu sınar (varlık ≠ rol). */
  cagriDosyasi: string;
  cagriSembolu: string;
  /** Bayrak arkasında mı — `null` = bayraksız (doğrudan açık). */
  bayrak: string | null;
  /** Bu kanalın oyuncu tarafındaki tek cümlelik karşılığı. */
  neYapar: string;
}

/**
 * ÜÇ KANAL, üçü de CANLI ve BAYRAKSIZ. Hiçbiri bu hat tarafından KURULMADI —
 * hepsi bugün çalışıyor; bu bildirim onların ÜSTÜNE metin ve mesafe koyar.
 */
export const KANAL_KANITLARI: readonly KanalKaniti[] = [
  {
    kanal: 'LFA_COMBO',
    dosya: 'src/features/user/user-record.service.ts',
    tanimSembolu: 'yuksekSuIsaretiYaz',
    cagriDosyasi: 'src/features/leaderboard/leaderboard.handler.ts',
    cagriSembolu: 'yuksekSuIsaretiYaz',
    bayrak: null,
    neYapar:
      'Koşunun combo zirvesi Omegatsu kapanışında kalıcı deftere yazılır ' +
      '(ON CONFLICT … GREATEST — yalnız yükselir).',
  },
  {
    kanal: 'SIRALAMA',
    dosya: 'src/features/leaderboard/leaderboard.service.ts',
    tanimSembolu: 'ustundekiInsan',
    cagriDosyasi: 'src/features/leaderboard/leaderboard.service.ts',
    cagriSembolu: 'ustundekiInsan',
    bayrak: null,
    neYapar:
      'Oyuncunun kendi satırı + hemen üstündeki GERÇEK oyuncu + çiğ tık farkı ' +
      'liste zarfına eklenir (yalnız ilk sayfa, yalnız kimlikli çağrı).',
  },
  {
    kanal: 'STREAK',
    dosya: 'src/features/mission/mission.progress.service.ts',
    tanimSembolu: 'recordActivity',
    cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
    cagriSembolu: 'recordActivity',
    bayrak: null,
    neYapar:
      'Omegatsu tamamlanınca gün serisi · en uzun seri · zincir · zirve APS · ' +
      'toplam koşu sayacı tek işlemde güncellenir.',
  },
];

/**
 * KARANLIK KANAL KANITI — bir kulvar "KARANLIK" diyorsa bunun bir SEBEBİ
 * değil bir ÖLÇÜMÜ olmalı. Nöbet YASA-3 bu bayrağın gerçekten kapalı
 * DOĞDUĞUNU `seedPhaseFlags` gövdesinden okur.
 */
export const KARANLIK_KANITI = {
  dosya: 'src/features/configuration/feature-flag.service.ts',
  tohumSembolu: 'PHASE_FLAG_SEED',
  dogumSembolu: 'seedPhaseFlags',
  /** Bayraklar bu değerle doğar. */
  dogumDegeri: 'enabled: false',
  bayrak: 'TME_ENABLED',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 3. KULVARLAR — hangi tahta neyi ölçer, hangi mesafeyi GERÇEKTEN verir
// ═══════════════════════════════════════════════════════════════════════════

export type KulvarDurumu = 'CANLI' | 'KARANLIK';

/**
 * Bir kulvarın oyuncuya SUNABİLECEĞİ mesafe katmanları. Bu liste bir dilek
 * listesi DEĞİL, sunucunun BUGÜN ürettiğinin aynasıdır.
 *  · `SIRA`      — `me.rank` (dört tahtanın dördünde de var)
 *  · `SKOR`      — `me.score` / `me.scoreText`
 *  · `USTUNDEKI` — `me.above` (üstündeki insan + `gap`) — YALNIZ LFA
 *  · `RAKIP`     — `me.above.rivalDays ≥ 2` — YALNIZ LFA
 *  · `ODUL`      — ödül konfigürasyonu olan tahtalarda eşiğe kalan sıra
 */
export type MesafeKatmani = 'SIRA' | 'SKOR' | 'USTUNDEKI' | 'RAKIP' | 'ODUL';

export interface Kulvar {
  /** Sunucu slug'ı — `/leaderboards/{slug}`. */
  slug: string;
  /**
   * Tahtanın KANONİK adı. ⚠ BU HAT YENİ AD İCAT ETMEZ: adlar iOS
   * `LBModule` rawValue'larından birebir alınır. Bir tahtayı burada
   * yeniden adlandırmak, oyuncuya aynı şeyin iki adını öğretirdi.
   */
  ad: string;
  /** Ölçtüğü şeyin DÜRÜST tek cümlesi (EN kanonik). */
  olcer: string;
  olcerTR: string;
  /** Skorun geldiği sunucu alanı — sembolle çapalı. */
  skorAlani: string;
  /** BUGÜN gerçekten üretilen mesafe katmanları. */
  katmanlar: readonly MesafeKatmani[];
  /**
   * 🔴 LİSTE sistem aktörünü SÜZÜYOR MU — ÖLÇÜLDÜ, varsayılmadı.
   * Metin bu alandan daha güçlü bir yokluk iddia EDEMEZ (nöbet YASA-11).
   * lfa/market listelerinin `baseWhere`i yalnız dönem filtresi taşır;
   * streak listesi `getExcludedRewardUserIds` (bot ∪ misafir) süzer.
   */
  listeBotSuzer: boolean;
  /** `leaderboard-rewards.seed.json` bu tahtayı tanıyor mu. */
  odulKonfigu: boolean;
  durum: KulvarDurumu;
  /** KARANLIK ise SEBEP zorunlu; CANLI ise `null` olmalı (etiket süs değil). */
  karanlikSebebi: string | null;
  kanal: KazanimKanali;
}

export const KULVARLAR: readonly Kulvar[] = [
  {
    slug: 'lfa',
    ad: 'Laser Focus Again',
    olcer: 'Raw taps landed in this period. No multiplier touches this number.',
    olcerTR: 'Bu dönemde inen çiğ vuruş sayısı. Bu sayıya hiçbir çarpan dokunmaz.',
    skorAlani: 'LfaLeaderboard.bestScore',
    katmanlar: ['SIRA', 'SKOR', 'USTUNDEKI', 'RAKIP', 'ODUL'],
    listeBotSuzer: false,
    odulKonfigu: true,
    durum: 'CANLI',
    karanlikSebebi: null,
    kanal: 'SIRALAMA',
  },
  {
    slug: 'market',
    ad: 'Crypto Market',
    olcer: 'Average result of the positions you closed in this period.',
    olcerTR: 'Bu dönemde kapattığın pozisyonların ortalama sonucu.',
    skorAlani: 'MarketLeaderboard.avgPnlPercent',
    katmanlar: ['SIRA', 'SKOR', 'ODUL'],
    listeBotSuzer: false,
    odulKonfigu: true,
    durum: 'CANLI',
    karanlikSebebi: null,
    kanal: 'SIRALAMA',
  },
  {
    slug: 'streak',
    ad: 'Streak',
    olcer: 'Days you came back in a row, counted right now.',
    olcerTR: 'Üst üste geri döndüğün gün sayısı, şu an itibarıyla.',
    skorAlani: 'UserMissionProgress.currentStreak',
    katmanlar: ['SIRA', 'SKOR'],
    listeBotSuzer: true,
    odulKonfigu: false,
    durum: 'CANLI',
    karanlikSebebi: null,
    kanal: 'STREAK',
  },
  {
    slug: 'mindleague',
    ad: 'Mind League',
    olcer: 'Not open.',
    olcerTR: 'Açık değil.',
    skorAlani: 'TmeState.mindScore',
    katmanlar: ['SIRA', 'SKOR'],
    listeBotSuzer: false,
    odulKonfigu: false,
    durum: 'KARANLIK',
    karanlikSebebi:
      'TME_ENABLED bayrağı KAPALI DOĞUYOR (seedPhaseFlags → enabled: false) ' +
      've bu turda açılmadı. Karanlık bir tablo bir kulvar olarak SAYILMAZ: ' +
      'kulvar sayısı metne çivilenmez, CANLI olanlardan türetilir.',
    kanal: 'SIRALAMA',
  },
];

/**
 * İOS KULVAR AYNASI — kulvar ADI BU HATTA DOĞMAZ, telefondan OKUNUR.
 *
 * `KULVARLAR[].ad` için yukarıda bir SÖZ verildi (*"adlar iOS `LBModule`
 * rawValue'larından birebir alınır"*) ama o sözü tutan bir YASA yoktu: söz
 * bir yorumdu, yorum bir nöbet değildir. Bir tahtanın adı burada sessizce
 * kayarsa oyuncu aynı tahtayı iki adla öğrenir — ve kusuru gören taraf
 * oyuncu olur.
 *
 * ⚠ AYNA DAR: yalnız İKİ şey karşılaştırılır — `slug` kümesi ve slug→ad
 *   eşlemesi. Ekran düzeni, ikon, sıra: hiçbiri bu yasanın işi değil.
 * ⚠ AD ÇEVRİLMEZ ve bu iOS'ta YAZILI bir karardır (`LeaderBoardFilterBar`:
 *   tahta adları [K] mühürlü özel isimler; 25.16 yalnız DÖNEM seçicisini
 *   yerelleştirdi). Bu yüzden ayna ham `rawValue`yu okur — ve `gosterimDeseni`
 *   ile SEÇİCİNİN GERÇEKTEN o dizeyi bastığı ölçülür. Gösterim bir gün
 *   yerelleştirilirse bu yasa KIRMIZI düşer ve karşılaştırmanın kendisi
 *   yenilenir; sessizce ölü bir dizeyi aynalamaya devam etmez
 *   ([[feedback_nobet_sadakati]]).
 */
export const IOS_KULVAR_AYNASI = {
  varsayilanKok: iosKokuYolu(), // #411: ortak sıra (src/core/ios-koku.ts)
  ortamAnahtari: 'CHW_IOS_KOK',
  goreliYol: 'CryptoHighway/Components/LeaderBoard/LeaderBoardFilterModel.swift',
  sembol: 'LBModule',
  /** Seçiciyi çizen dosya — adın oyuncuya GÖRÜNDÜĞÜ yer. */
  gosterimDosyasi: 'CryptoHighway/Components/LeaderBoard/LeaderBoardFilterBar.swift',
  /** Seçici bu dizeyi basıyor olmalı; başka bir şey basıyorsa ayna yanlış yere bakıyordur. */
  gosterimDeseni: 'title: mod.rawValue',
  /**
   * CANLI ANAHTARLAR — oyuncunun telefonda SEÇEBİLDİĞİ kulvarların slug'ları.
   * Bu liste bir dilek değil bir ÖLÇÜM aynasıdır: nöbet onu iOS dosyasından
   * yeniden türetir ve BİREBİR eşitler. Buraya elle bir slug eklemek
   * (ya da telefonda açılan bir tahtayı buradan düşürmek) KIRMIZI düşer.
   *
   * ⚠ `mindleague` bu listede VAR ama `KULVARLAR` içinde `KARANLIK`: seçici
   *   onu gösteriyor, bayrağı kapalı. İkisi aynı şey değildir ve bildirim
   *   ikisini ayrı tutar — "görünüyor" ile "sayılıyor" bir olsaydı karanlık
   *   bir tahta bir kulvar sanılırdı (YASA-3).
   */
  canliAnahtarlar: ['lfa', 'market', 'streak', 'mindleague'],
} as const;

/**
 * ═══ SİSTEM AKTÖRÜ MÜHRÜ — bu bildirimin en pahalı ÖLÇÜMÜ ═════════════════
 *
 * Aday metin şunu diyordu: *"Var olmayan oyuncuyu eklemeyiz."* ÖLÇÜM bunu
 * ÇÜRÜTTÜ ve cümle DEĞİŞTİRİLDİ — yasa değil, cümle yanlıştı:
 *
 *   · `BOTS_ENABLED` bir bayraktır ve `PHASE_FLAG_SEED` içindedir; bugün
 *     KAPALI DOĞUYOR, ama var.
 *   · `getLfaLeaderboard` ve `getMarketLeaderboard` `baseWhere`i YALNIZ dönem
 *     filtresi taşır — bu iki LİSTE sistem aktörünü SÜZMEZ.
 *   · Buna karşılık `ustumdekilerWhere` `getBotUserIds()` ile SÜZER: senin
 *     SIRAN ve ÜSTÜNDEKİ KİŞİ bot içermez. Streak listesi de süzer
 *     (`getExcludedRewardUserIds` — bot ∪ misafir). Ödül dağıtımı da eler.
 *
 * ⇒ Doğru cümle "tahtada bot yok" DEĞİL, ölçülen üç şeydir: sıran uydurulmaz ·
 *   üstünde sahte biri duramaz · oyuncu olmayan ödül alamaz. Metin bundan
 *   fazlasını iddia EDEMEZ (nöbet YASA-11).
 *
 * Ve zaten MÜHÜRLÜ bir karar var (`bot.identity.ts`, 2026-08-17 · skill
 * kimlik yetkisi): bayrak açılırsa ÖNCE sistem-aktörü kimliği iner — sistem
 * adı + rozet, insan kılığı YOK. Bu bildirim o mührü tekrar etmez, ONA UYAR.
 */
export const SISTEM_AKTORU_MUHRU = {
  dosya: 'src/features/bots/bot.identity.ts',
  bayrak: 'BOTS_ENABLED',
  /** Sıra/üstündeki seçimini süzen sembol — LFA tarafı. */
  siraSuzgeciSembolu: 'getBotUserIds',
  siraSuzgeciDosyasi: 'src/features/leaderboard/leaderboard.service.ts',
  /** Liste süzgeci — yalnız streak tarafında. */
  listeSuzgeciSembolu: 'getExcludedRewardUserIds',
  /** Metnin iddia edebileceği ÜÇ yokluk; dördüncüsü yasak. */
  dogrulanmisYokluklar: [
    'SIRAN_UYDURULMAZ',
    'USTUNDEKI_SAHTE_OLAMAZ',
    'ODULU_OYUNCU_OLMAYAN_ALAMAZ',
  ],
} as const;

/**
 * ÖDÜL ÇİZGİSİ — `leaderboard-rewards.seed.json` içindeki EN BÜYÜK `maxRank`.
 * ⚠ Metne ÇİVİLENMEZ: aşağıdaki metinler bu sayıyı bir yer tutucudan alır
 * (`%d`). Seed değişirse metin kendiliğinden doğru kalır.
 */
export const ODUL_CIZGISI_KAYNAGI = {
  dosya: 'src/seed/leaderboard-rewards.seed.json',
  alan: 'tiers[].maxRank',
  /** Ödül konfigürasyonu olan tahtalar — nöbet bunu seed'den DOĞRULAR. */
  beklenenTahtalar: ['minerift', 'fightarena', 'mergefall', 'market', 'lfa'],
  /** Önizleme ucu (catch-all'dan ÖNCE kayıtlı). */
  uc: 'GET /leaderboards/rewards/preview',
} as const;

/**
 * TIK MESAFESİ ne zaman DÜRÜST hesaplanabilir — uydurma yok.
 * İlk sayfa 20 satır getiriyor (`loadFirstPage(limit: 20)`), ödül çizgisi 10.
 * ⇒ Ödül çizgisindeki satırın skoru EKRANDA ZATEN VAR; fark yeni bir uç
 *   açmadan, yeni bir sorgu olmadan hesaplanır. Sayfa o satırı taşımıyorsa
 *   TIK mesafesi ÇİZİLMEZ (yalnız sıra mesafesi çizilir).
 */
export const TIK_MESAFESI_KOSULU = {
  ilkSayfaBoyu: 20,
  /** Yalnız çiğ tam sayı skorlu tahtada anlamlı (LFA). Market Decimal'dır. */
  yalnizTahta: 'lfa',
  yeniUcAcilir: false,
  yeniSorguAcilir: false,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 4. YÜKSEK SU — HIGH WATER · 5 ölçü · 29 basamak
// ═══════════════════════════════════════════════════════════════════════════

/**
 * ⚠ ADLAR VE BASAMAKLAR İCAT EDİLMEDİ. İkisi de iOS `RecordsLedger.metrics`
 * içinde BUGÜN yaşıyor ve bugün bir KUTLAMA başlığı basıyorlar
 * (`AchievementUnlockPayload.title`). Salon o başlıkların LİSTESİDİR; başka
 * bir kelime seçseydik oyuncu aynı basamağı iki adla görürdü. Nöbet YASA-5
 * bu ikizliği iOS dosyasından okuyarak çiviler.
 */
export interface YuksekSuOlcusu {
  /** RecordsLedger anahtar tabanı — Chronicle bandıyla aynı isim uzayı. */
  anahtar: 'combo' | 'chains' | 'aps' | 'plays' | 'watch';
  /** Kutlama başlığının biçimi — `%d` basamak. RecordsLedger ile BİREBİR. */
  baslikBicimi: string;
  /** Değerin geldiği sunucu alanı (hepsi sunucu kaynaklı ⇒ taşınabilir). */
  degerAlani: string;
  /** Ölçünün DÜRÜST tanımı — ne ölçtüğü, nerede ölçüldüğü. */
  tanim: string;
  tanimTR: string;
  basamaklar: readonly number[];
}

export const YUKSEK_SU_OLCULERI: readonly YuksekSuOlcusu[] = [
  {
    anahtar: 'combo',
    baslikBicimi: '%d COMBO',
    degerAlani: 'UserRecord[lfa.peakCombo]',
    tanim:
      'The longest chain you held inside a single run before the window closed.',
    tanimTR: 'Tek bir koşuda, pencere kapanmadan önce tuttuğun en uzun zincir.',
    basamaklar: [10, 25, 50, 100, 250, 500, 1000, 2500, 5000],
  },
  {
    anahtar: 'chains',
    baslikBicimi: '%d CHAINS',
    degerAlani: 'UserMissionProgress.longestChainCount',
    tanim: 'The most runs you finished back to back without breaking the series.',
    tanimTR: 'Seriyi kırmadan arka arkaya bitirdiğin en fazla koşu.',
    basamaklar: [3, 5, 25, 50, 250],
  },
  {
    anahtar: 'aps',
    baslikBicimi: '%d APS PEAK',
    degerAlani: 'UserMissionProgress.bestPeakAps',
    tanim:
      'Your fastest single second, measured only while Omegatsu is open. ' +
      'Rounded down: a peak you did not reach is not yours.',
    tanimTR:
      'En hızlı tek saniyen; yalnız Omegatsu açıkken ölçülür. Aşağı ' +
      'yuvarlanır: ulaşmadığın bir zirve senin değildir.',
    basamaklar: [5, 10, 15, 20, 25],
  },
  {
    anahtar: 'plays',
    baslikBicimi: '%d PLAYS',
    degerAlani: 'UserMissionProgress.totalExecutions',
    tanim: 'Every run you finished. This one only counts, and counting is enough.',
    tanimTR: 'Bitirdiğin her koşu. Bu ölçü yalnız sayar, ve saymak yeter.',
    basamaklar: [10, 50, 100, 500, 1000, 5000],
  },
  {
    anahtar: 'watch',
    baslikBicimi: '%d-DAY WATCH',
    degerAlani: 'UserMissionProgress.longestStreak',
    /**
     * 🔴 İKİZ SAYI UYARISI — bu tanım Streak KULVARINI anlatmaz.
     * Merdiven EN UZUN nöbeti tutar (`longestStreak`), kulvar ŞU ANKİ
     * seriyi sıralar (`currentStreak`). İki cümle bilerek ayrı yazıldı.
     */
    tanim:
      'The longest watch you ever kept: days returned in a row, at your best. ' +
      'It does not fall when a streak does.',
    tanimTR:
      'Şimdiye kadar tuttuğun en uzun nöbet: en iyi hâlinde üst üste ' +
      'döndüğün gün sayısı. Streak kırılınca bu düşmez.',
    basamaklar: [2, 5, 14, 50],
  },
];

/** Merdivenin toplam basamak sayısı — ölçüyle sabit, metne çivilenmez. */
export const TOPLAM_BASAMAK = YUKSEK_SU_OLCULERI.reduce(
  (t, o) => t + o.basamaklar.length,
  0,
);

/**
 * İOS AYNASI — basamak/başlık ikizliğinin okunacağı yer.
 *
 * ⚠ Bu çapraz-depo bağı BİLİNÇLİ ve DAR: yalnız iki şey karşılaştırılır
 * (basamak dizileri + başlık kelimeleri). Yol çözülemezse nöbet SESSİZ
 * GEÇMEZ, SEBEP BASARAK DÜŞER ([[feedback_kapi_kanit_imha]]) — çünkü
 * "ad iki yerde aynı" yasasının opt-out'u olan bir yasa, yasa değildir.
 * Başka makinede kök `CHW_IOS_KOK` ile verilir.
 */
export const IOS_AYNASI = {
  varsayilanKok: iosKokuYolu(), // #411: ortak sıra (src/core/ios-koku.ts)
  ortamAnahtari: 'CHW_IOS_KOK',
  goreliYol: 'CryptoHighway/Model/RecordsLedger.swift',
  sembol: 'metrics',
  /** Kutlama yolu — salon YENİ bir host açmaz, bu ada bağlanır. */
  kutlamaKanali: '.achievementUnlocked',
  kutlamaKimlikBicimi: 'record-%@-%d',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 5. MESAFE GRAMERİ — her hâlin TEK cümlesi
// ═══════════════════════════════════════════════════════════════════════════

export type MesafeHali =
  | 'TAHTADA_DEGILSIN'
  | 'ZIRVE'
  | 'SIRA_VE_SKOR'
  | 'USTUNDEKI_INSAN'
  | 'RAKIP'
  | 'ODUL_ICINDE'
  | 'ODUL_MESAFESI'
  | 'ODUL_TIK_MESAFESI'
  | 'ODUL_YOK'
  | 'KULVAR_KARANLIK';

export interface MesafeCumlesi {
  hal: MesafeHali;
  /** Hangi katmanı gerektirir — o katmanı vermeyen kulvarda ÇİZİLMEZ. */
  gerektirir: MesafeKatmani | null;
  enMetin: string;
  trMetin: string;
  token: string;
}

/**
 * ⚠ SAYI METNE ÇİVİLENMEZ: her sayı `%d`/`%@` ile gelir. Bir metne "10" yazmak,
 * seed değiştiği gün oyuncuya YANLIŞ eşik söylemektir (nöbet YASA-7).
 * ⚠ GERİ SAYIM YOK: ödül cümleleri KURALI söyler ("dönem kapanınca"), KALAN
 * SÜREYİ değil. Sahte aciliyet yasak; kural şeffafsa kıtlık statüdür.
 */
export const MESAFE_GRAMERI: readonly MesafeCumlesi[] = [
  {
    hal: 'TAHTADA_DEGILSIN',
    gerektirir: null,
    enMetin: 'You are not on this board yet. %@',
    trMetin: 'Bu tabloda henüz yoksun. %@',
    token: 'brandCyan',
  },
  {
    hal: 'ZIRVE',
    gerektirir: 'SIRA',
    // DEVRALINDI — `lfa.rank.above.top` (F25.6, canlı). Yeniden yazılmadı.
    enMetin: 'YOU HOLD THE TOP · NO ONE ABOVE',
    trMetin: 'ZİRVEDESİN · ÜSTÜNDE KİMSE YOK',
    // ⚠ ALTIN DEĞİL: canlı ekranın kendi yazılı kuralı (`LeaderBoard.swift`:
    // *"Altın yasası: brandGold bu dosyada kutsanmış iki tintle sınırlı (taç
    // şeridi); zirve satırı eksen şeridiyle aynı cyan grameri."*). Zirve bir
    // DURUM satırıdır, bir tören değil — tören rengi salonun TEPE basamağında.
    token: 'brandCyan',
  },
  {
    hal: 'SIRA_VE_SKOR',
    gerektirir: 'SKOR',
    // DEVRALINDI — `leaderboard.self.row` (İÇ-A4, canlı).
    enMetin: 'YOU · #%1$d · %2$@',
    trMetin: 'SEN · #%1$d · %2$@',
    token: 'brandCyan',
  },
  {
    hal: 'USTUNDEKI_INSAN',
    gerektirir: 'USTUNDEKI',
    // DEVRALINDI — `lfa.rank.above.line` (F25.6, canlı). ⚠ Sözcük "TAPS",
    // "TICKS" DEĞİL: çiğ tık sayısının oyuncu dilindeki adı ekranda TAPS.
    enMetin: 'ABOVE YOU · %1$@ · %2$d TAPS AHEAD',
    trMetin: 'ÜSTÜNDEKİ · %1$@ · %2$d VURUŞ ÖNDE',
    token: 'brandCyan',
  },
  {
    hal: 'RAKIP',
    gerektirir: 'RAKIP',
    // DEVRALINDI — `lfa.rank.rival.line` (F25.8, canlı).
    enMetin: 'RIVAL · %1$@ · AHEAD OF YOU %2$d TIMES THIS WEEK',
    trMetin: 'RAKİP · %1$@ · BU HAFTA %2$d. KEZ ÖNÜNDE',
    token: 'brandCyan',
  },
  {
    hal: 'ODUL_ICINDE',
    gerektirir: 'ODUL',
    enMetin: 'You are inside the reward range. It is settled when the period closes.',
    trMetin: 'Ödül aralığının içindesin. Hesap dönem kapanınca görülür.',
    token: 'brandCyan',
  },
  {
    hal: 'ODUL_MESAFESI',
    gerektirir: 'ODUL',
    enMetin: '%d PLACES TO THE REWARD RANGE',
    trMetin: 'ÖDÜL ARALIĞINA %d SIRA',
    token: 'brandCyan',
  },
  {
    hal: 'ODUL_TIK_MESAFESI',
    gerektirir: 'ODUL',
    enMetin: '%d TICKS TO THE ROW THAT HOLDS THE LINE',
    trMetin: 'ÇİZGİYİ TUTAN SATIRA %d TIK',
    token: 'brandCyan',
  },
  {
    hal: 'ODUL_YOK',
    gerektirir: null,
    enMetin: 'No reward on this board. The rank here is a mirror, not a prize.',
    trMetin: 'Bu tabloda ödül yok. Buradaki sıra bir ödül değil, bir ayna.',
    token: 'brandCyan',
  },
  {
    hal: 'KULVAR_KARANLIK',
    gerektirir: null,
    enMetin: 'This board is not open yet. It is not counted, and it is not sold.',
    trMetin: 'Bu tablo henüz açık değil. Ne sayılıyor, ne satılıyor.',
    token: 'brandCyan',
  },
];

/**
 * DEVRALINAN CÜMLELER — bu hattın YAZMADIĞI, yalnız DEVRALDIĞI satırlar.
 *
 * ÖLÇÜM (canlı `Localizable.strings`, 2026-09-11): şeridin dört cümlesi
 * EKRANDA ZATEN VAR (F25.6 · F25.8 · İÇ-A4). Aday metin dördünü de YENİDEN
 * yazmıştı ve üçü canlı olandan AYRIŞIYORDU — en pahalısı bir SÖZCÜKTÜ:
 * aday *"%@ IS %d TICKS AHEAD"* derken ekran *"%2$d TAPS AHEAD"* diyor.
 * Aynı sayının iki adı, oyuncuya iki ölçü gibi görünür.
 *
 * ⇒ Bu hat o cümleleri YENİDEN YAZMAZ; ANAHTARIYLA çağırır ve bildirimdeki
 *   metin canlı dizenin AYNASIDIR (nöbet YASA-14 bunu iki dilde de
 *   birebir sınar). Ayrışan iki cümle bir gün iki farklı kural olur
 *   ([[feedback_ikiz_ekran]]).
 *
 * ⚠ Yer tutucular KONUMLU (`%1$@`): TR'de sıra değişebilsin diye. Bildirimde
 *   de konumlu yazılır — yoksa "aynı cümle" iddiası biçimde yalan olur.
 */
export const DEVRALINAN_CUMLELER: readonly { hal: MesafeHali; anahtar: string }[] = [
  { hal: 'SIRA_VE_SKOR', anahtar: 'leaderboard.self.row' },
  { hal: 'USTUNDEKI_INSAN', anahtar: 'lfa.rank.above.line' },
  { hal: 'RAKIP', anahtar: 'lfa.rank.rival.line' },
  { hal: 'ZIRVE', anahtar: 'lfa.rank.above.top' },
];

/** Canlı sözlüklerin yolu — iOS kökünden göreli (ayna kökü `IOS_AYNASI`). */
export const CANLI_SOZLUK = {
  en: 'CryptoHighway/Localization/en.lproj/Localizable.strings',
  tr: 'CryptoHighway/Localization/tr.lproj/Localizable.strings',
} as const;

/** "Tahtada değilsin" cümlesinin kulvara özel KAPISI — kanal adıyla. */
export interface TahtayaGirisKapisi {
  slug: string;
  enMetin: string;
  trMetin: string;
  kanal: KazanimKanali;
}

export const TAHTAYA_GIRIS: readonly TahtayaGirisKapisi[] = [
  {
    slug: 'lfa',
    enMetin: 'One finished run puts your row here.',
    trMetin: 'Bitirdiğin tek bir koşu satırını buraya koyar.',
    kanal: 'SIRALAMA',
  },
  {
    slug: 'market',
    enMetin: 'One closed position puts your row here.',
    trMetin: 'Kapattığın tek bir pozisyon satırını buraya koyar.',
    kanal: 'SIRALAMA',
  },
  {
    slug: 'streak',
    enMetin: 'Coming back tomorrow puts your row here.',
    trMetin: 'Yarın geri dönmen satırını buraya koyar.',
    kanal: 'STREAK',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 6. YÜKSEK SU BASAMAK GRAMERİ
// ═══════════════════════════════════════════════════════════════════════════

export type BasamakHali = 'OLCULMEDI' | 'SONRAKI_BASAMAK' | 'TEPE';

export interface BasamakCumlesi {
  hal: BasamakHali;
  enMetin: string;
  trMetin: string;
  token: string;
}

export const BASAMAK_GRAMERI: readonly BasamakCumlesi[] = [
  {
    hal: 'OLCULMEDI',
    enMetin: 'NOT MEASURED YET',
    trMetin: 'HENÜZ ÖLÇÜLMEDİ',
    token: 'brandCyan',
  },
  {
    hal: 'SONRAKI_BASAMAK',
    // NOW · NEXT · TO GO — üç sayı, tek satır, hiçbiri yol almaz.
    enMetin: 'NOW %@ · NEXT %@ · %@ TO GO',
    trMetin: 'ŞİMDİ %@ · SONRAKİ %@ · %@ KALDI',
    token: 'brandCyan',
  },
  {
    hal: 'TEPE',
    enMetin: 'Top rung. There is no next number on this measure.',
    trMetin: 'Son basamak. Bu ölçüde bir sonraki sayı yok.',
    token: 'brandGold',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 7. SATIŞ KAPISI — mimari olarak kapalı
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Bu sistemin SKU şekli YOKTUR ve olamaz. Üç mühür:
 *  1. `user-record.service.ts` kural 3 birebir: *"EKONOMİYE DOKUNMAZ …
 *     Rekor satılmaz, rekorla ödül verilmez (para etiği)."*
 *  2. Zorluk = gece bekçisi (T10): basamak bir MÜLKİYET KANITIDIR; satılırsa
 *     kanıt olmaktan çıkar.
 *  3. Kazanılan ile satın alınan aynı görsel dili paylaşmaz: tören rengi
 *     yalnız KAZANILMIŞ basamağa/zirveye düşer.
 *
 * ⚠ `sifirlanabilir: false` — "Reset Challenge" ALINMADI. Kazanılan iz yalnız
 *   YUKARI hareket eder; dayanağı kod: `GREATEST(EXCLUDED."value", …)`.
 */
export const SATIS_KAPISI = {
  satilir: false,
  /** Basamağı/sırayı kısaltan bir sarf var mı — olamaz. */
  hizlandiriciKodu: null as string | null,
  /** Sıra/basamak parayla kısaltılabilir mi (pay-to-win kapısı). */
  parayaKisalir: false,
  /** Kazanılan iz sıfırlanıp yeniden kurulabilir mi. */
  sifirlanabilir: false,
  /** Monotoniklik dayanağı — sembolle çapalı. */
  monotoniklikDosyasi: 'src/features/user/user-record.service.ts',
  monotoniklikSembolu: 'GREATEST',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 8. ALMADIKLARIMIZ — kopyalanmayacaklar, her biri GEREKÇELİ
// ═══════════════════════════════════════════════════════════════════════════

export interface Almadigimiz {
  kimlik: string;
  /** Referanstaki MEKANİZMA — özel isim/IP taşınmaz, mekanizma adlandırılır. */
  mekanizma: string;
  alindi: false;
  sebep: string;
}

export const ALMADIKLARIMIZ: readonly Almadigimiz[] = [
  {
    kimlik: 'dolgu-havuzu',
    mekanizma:
      'Sıralama hatlarını İNSAN KILIĞINDAKİ botlarla ve çapraz-sunucu ' +
      'havuzlarıyla doldurmak — liste her zaman kalabalık görünür.',
    alindi: false,
    sebep:
      'İnsan kılığı ALINMADI: bu deponun mühürlü kararı (bot.identity.ts, ' +
      '2026-08-17) sistem aktörünün SİSTEM ADI + ROZET taşımasını şart koşar. ' +
      'Çapraz-sunucu havuzu hiç yok. Az kişi varsa az kişi gösterilir; boş ' +
      'tablo bir hata değil, doldurulacak raftır. VE İDDİA ÖLÇÜLDÜĞÜ KADAR: ' +
      'lfa/market LİSTELERİ sistem aktörünü süzmüyor, ama SIRA · ÜSTÜNDEKİ ' +
      'KİŞİ · ÖDÜL üçü de süzüyor — metin de tam bu üçünü söylüyor.',
  },
  {
    kimlik: 'birinci-vitrini',
    mekanizma:
      'Birinci sıradaki oyuncunun tam boy sahnede sergilenmesi (kürsü vitrini).',
    alindi: false,
    sebep:
      'Satın alınabilir çerçeve/vitrin kalemleriyle karışır ve KAZANILANI ' +
      'SATIN ALINANLA aynı görsel dile sokar. Zirve zaten bir cümleyle ' +
      'söyleniyor; sahne kurmak o cümleyi bir mağaza rafına benzetir.',
  },
  {
    kimlik: 'sifirlama-meydan-okumasi',
    mekanizma:
      'Sıralama puanını gönüllü sıfırlayıp yeniden kurma (prestij döngüsü).',
    alindi: false,
    sebep:
      'Kazanılan iz yalnız YUKARI hareket eder. Sıfırlanabilen bir rekor ' +
      'rekor değildir; ve sıfırlama bir gün "hızlı yeniden kurma" satmanın ' +
      'kapısı olur. Kod da bunu söylüyor: yazım GREATEST ile monotonik.',
  },
  {
    kimlik: 'kayip-telafisi',
    mekanizma: 'Kaçırılan günü jetonla telafi / seriyi dondurma.',
    alindi: false,
    sebep:
      'Erteleme kolaylığı satılamaz — pencere bir kez açılır. Nöbetin ' +
      'kırılması bir kusur değil bir ÖLÇÜMDÜR; telafi o ölçümü siler.',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 9. HAREKET — bütçe, Reduce Motion, yaşam döngüsü
// ═══════════════════════════════════════════════════════════════════════════

export type HareketDurumu = 'CANLI' | 'PARK-OLCUM';

export interface HareketKalemi {
  kimlik: string;
  /** RDLMotion token'ı — doğrudan süre YAZILMAZ. */
  rdlToken: string | null;
  durum: HareketDurumu;
  /** Ana iş parçacığında beklenen maliyet (ms). Ölçülemiyorsa `null`. */
  kareButcesiMs: number | null;
  /** Bütçenin DAYANAĞI — ölçüm yoksa park sebebi. */
  dayanak: string;
  /** Reduce Motion açıkken ne görünür — boşluk DEĞİL, dürüst hâl. */
  reduceMotion: string;
  /** Ne zaman başlar / ne zaman DURUR. */
  yasamDongusu: string;
  sonsuzDongu: boolean;
}

/**
 * 🔴 ÖLÇÜLMEDEN MALİYET EKLENMEZ. Bu yüzeyde YENİ bir kare-başına-iş sınıfı
 * AÇILMIYOR: `TimelineView` yok · `Canvas` yok · `repeatForever` yok · gölge
 * yığını yok. Sayılar YOL ALMAZ — bu bir tercih değil, bu ekranın kendi
 * yazılı emsali (LeaderBoard.swift: *"Sayı YOL ALMAZ (26.13 okunabilirlik):
 * metin tazelenir, animasyon yok"* ve ödül şeridi: *"şerit bir BİLGİDİR, bir
 * tören değil"*).
 */
export const HAREKET: readonly HareketKalemi[] = [
  {
    kimlik: 'kulvar-satiri-varisi',
    rdlToken: 'reveal+staggerDelay',
    durum: 'CANLI',
    kareButcesiMs: null,
    dayanak:
      'YENİ MALİYET SINIFI DEĞİL: tek atışlık opaklık varışı, kardeş yüzeyin ' +
      '(KazanimSiciliView) ilan ettiği bütçenin aynısı — stagger 0.035 × tavan ' +
      '6 = 210 ms toplam süre, panelin kendi kayması içinde biter. Ana iş ' +
      'parçacığı ms ölçümü bu depoda YOK; o yüzden sayı UYDURULMADI, sınıf ' +
      'beyan edildi: layout yok, yalnız opaklık.',
    reduceMotion:
      'RDLMotion.honest travel animasyonunu 0.12 sn çapraz geçişe indirir; ' +
      'satırlar aynı sırada, aynı yerde, tam okunur gelir. Kapalıyken hiçbir ' +
      'bilgi kaybolmaz — hareket bilgi taşımıyor.',
    yasamDongusu: 'Yüzey göründüğünde bir kez; bitince durur. Tekrar yok.',
    sonsuzDongu: false,
  },
  {
    kimlik: 'mesafe-sayisi-tazelenmesi',
    rdlToken: null,
    durum: 'CANLI',
    kareButcesiMs: 0,
    dayanak:
      'HAREKET YOK: metin yerinde tazelenir. Emsal yazılı (LeaderBoard.swift ' +
      '26.13). Yol alan bir sayı okunmaz, ve bu sayı bir KARARIN girdisidir.',
    reduceMotion: 'Fark yok — zaten hareket yok.',
    yasamDongusu: 'Yok.',
    sonsuzDongu: false,
  },
  {
    kimlik: 'basamak-kutlamasi',
    rdlToken: null,
    durum: 'CANLI',
    kareButcesiMs: 0,
    dayanak:
      'YENİ KUTLAMA YOK. Basamak zaten `.achievementUnlocked` host\'una ' +
      'düşüyor (payload `record-<olcu>-<basamak>`); salon o olayı ÜRETMEZ, ' +
      'yalnız LİSTELER. İzole ses/host eklenmedi (celebration routing yasası).',
    reduceMotion: 'Host\'un kendi kapısı geçerli; salon yeni yol açmaz.',
    yasamDongusu: 'Host yönetir; salon abone bile olmaz.',
    sonsuzDongu: false,
  },
  {
    kimlik: 'basamak-dolum-metresi',
    rdlToken: null,
    durum: 'PARK-OLCUM',
    kareButcesiMs: null,
    dayanak:
      'PARK EDİLDİ. "Şu an / sonraki" arasını dolduran bir çubuk + kazanılan ' +
      'basamakta parıltı DÜŞÜNÜLDÜ ve EKLENMEDİ: ikisi de kare-başına-iş ' +
      'sınıfıdır (gradient + maske, ölçü başına bir tane, beş ölçü) ve bu ' +
      'depoda 8.33 ms\'lik ana iş parçacığı bütçesine karşı TABAN ÖLÇÜMÜ YOK. ' +
      'Ölçülemeyen maliyet "muhtemelen ucuz" diye eklenmez. İlk cihaz izi ' +
      'alındığında yeniden bakılır; bugün mesafe SAYIYLA anlatılıyor, ' +
      'çubukla değil — ve sayı zaten daha okunur.',
    reduceMotion: 'Park; kapalı hâli de açık hâli de yok.',
    yasamDongusu: 'Yok.',
    sonsuzDongu: false,
  },
];

/** Doğrudan yazılması YASAK olan hareket çağrısı — Reduce Motion kapısını atlar. */
export const YASAK_HAREKET_CAGRISI = 'withAnimation(.easeInOut(duration:';

// ═══════════════════════════════════════════════════════════════════════════
// 10. UX — yüzey, dokunuş, boş durum, erişilebilirlik
// ═══════════════════════════════════════════════════════════════════════════

export interface YuzeyKalemi {
  kimlik: string;
  /** Oyuncunun gördüğü yol. */
  yuzey: string;
  /** Kaç dokunuşta ulaşılır (mevcut sekmeden). */
  dokunus: number;
  /** En küçük hedef alanı (pt). */
  hedefAlanPt: number;
  /** Tap jestinin VoiceOver rolü. */
  voiceOverRolu: string;
  /** Boş durumun ne dediği (kimlik → METINLER). */
  bosDurumKimligi: string;
  /** Yeni ekran mı, var olan yüzeye ek mi. */
  yeniEkran: boolean;
}

export const YUZEYLER: readonly YuzeyKalemi[] = [
  {
    kimlik: 'kulvar-seridi',
    yuzey: 'Leaderboard › (module picker) › distance line',
    dokunus: 1,
    hedefAlanPt: 44,
    voiceOverRolu: 'button',
    bosDurumKimligi: 'bos-tahta',
    yeniEkran: false,
  },
  {
    kimlik: 'yuksek-su-salonu',
    yuzey: 'Profile › HIGH WATER',
    dokunus: 2,
    hedefAlanPt: 44,
    voiceOverRolu: 'button',
    bosDurumKimligi: 'bos-salon',
    yeniEkran: true,
  },
];

/**
 * SALON ÜCRETSİZDİR VE KAPISIZDIR. Kardeş yüzeyin (PROOF SHELF) yazılı hükmü
 * burada da geçerli: hedefi paywall arkasına koymak, ZORLUĞU GİZLEMEKTİR.
 * Merdiven bedava; basamağa çıkmak zor.
 */
export const SALON_KAPISI = {
  bayrakArkasinda: false,
  odemeArkasinda: false,
  misafireAcik: true,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 11. OYUNCU METİNLERİ
// ═══════════════════════════════════════════════════════════════════════════

export interface IcerikParcasi {
  kimlik: string;
  /** EN kanonik. */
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
    kimlik: 'salon-basligi',
    enMetin: 'HIGH WATER',
    trMetin: 'YÜKSEK SU',
    kanal: 'LFA_COMBO',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › HIGH WATER',
  },
  {
    kimlik: 'salon-tanimi',
    enMetin:
      'Every number here is the highest you have ever reached. None of them ' +
      'can go down.',
    trMetin:
      'Buradaki her sayı, şimdiye kadar ulaştığın en yüksek sayıdır. ' +
      'Hiçbiri geri düşmez.',
    kanal: 'LFA_COMBO',
    gorselDil: 'KAZANIM',
    token: 'brandCyan',
    yuzey: 'Profile › HIGH WATER',
  },
  {
    kimlik: 'kulvar-basligi',
    enMetin: 'THE SAME WORK, MEASURED MORE THAN ONE WAY',
    trMetin: 'AYNI EMEK, BİRDEN FAZLA ŞEKİLDE ÖLÇÜLÜR',
    kanal: 'SIRALAMA',
    gorselDil: 'KAZANIM',
    token: 'brandCyan',
    yuzey: 'Leaderboard › header',
  },
  {
    kimlik: 'kulvar-tanimi',
    enMetin:
      'Being last on one board is not a verdict. It is one measurement. ' +
      'Change the measure and the same session tells a different truth — ' +
      'both are true.',
    trMetin:
      'Bir tabloda sonuncu olmak bir hüküm değildir. Bir ölçümdür. Ölçüyü ' +
      'değiştir, aynı seans başka bir doğruyu söyler — ikisi de doğrudur.',
    kanal: 'SIRALAMA',
    gorselDil: 'KAZANIM',
    token: 'brandCyan',
    yuzey: 'Leaderboard › info',
  },
  {
    kimlik: 'bos-tahta',
    enMetin:
      'THIS BOARD IS NOT FULL YET. Your rank is never padded, no one fake ' +
      'can stand above you, and nothing that is not a player can take a ' +
      'reward. An empty row is a shelf waiting, not an error.',
    trMetin:
      'BU TABLO HENÜZ DOLU DEĞİL. Sıran şişirilmez, üstünde sahte biri ' +
      'duramaz, oyuncu olmayan hiçbir şey ödül alamaz. Boş bir satır bir ' +
      'hata değil, bekleyen bir raftır.',
    kanal: 'SIRALAMA',
    gorselDil: 'KAZANIM',
    token: 'brandCyan',
    yuzey: 'Leaderboard › (empty)',
  },
  {
    kimlik: 'bos-salon',
    enMetin:
      'NOTHING MEASURED YET. The first rung is one run away, and it is the ' +
      'cheapest rung you will ever pay for. There is nothing here to buy.',
    trMetin:
      'HENÜZ HİÇBİR ŞEY ÖLÇÜLMEDİ. İlk basamak tek bir koşu ötede ve ' +
      'ödeyeceğin en ucuz basamak o. Burada satılan hiçbir şey yok.',
    kanal: 'LFA_COMBO',
    gorselDil: 'KAZANIM',
    token: 'brandCyan',
    yuzey: 'Profile › HIGH WATER (empty)',
  },
  {
    kimlik: 'ikiz-sayi-ayrimi',
    enMetin:
      'This is your longest watch, not your current one. A broken streak ' +
      'changes the board. It does not change this.',
    trMetin:
      'Bu senin EN UZUN nöbetin, şu anki değil. Kırılan bir Streak tabloyu ' +
      'değiştirir. Bunu değiştirmez.',
    kanal: 'STREAK',
    gorselDil: 'KAZANIM',
    token: 'brandCyan',
    yuzey: 'Profile › HIGH WATER › DAY WATCH',
  },
  {
    kimlik: 'lore',
    enMetin:
      'A high water mark is not a memory. It is a line someone cut into the ' +
      'stone at the exact height the water reached, on the day it reached it, ' +
      'so that no one would have to argue about it later. The water always ' +
      'goes back down. The line does not. This hall is that stone: five ' +
      'measures, each one a different way of asking how far you got, none of ' +
      'them able to disagree with the others because none of them measure the ' +
      'same thing. You will be last in one of them. You will be first in ' +
      'another on the same day, from the same session, with the same hands. ' +
      'Neither number is a lie, and neither one is the whole of you. The only ' +
      'thing the stone refuses to do is come back down.',
    trMetin:
      'Yüksek su işareti bir hatıra değildir. Suyun ulaştığı tam yüksekliğe, ' +
      'ulaştığı gün, taşa açılmış bir çizgidir; sonradan kimse tartışmasın ' +
      'diye. Su her zaman geri çekilir. Çizgi çekilmez. Bu salon o taştır: ' +
      'beş ölçü, her biri "ne kadar ilerledin" sorusunun başka bir sorulma ' +
      'biçimi; hiçbiri ötekiyle çelişemez, çünkü hiçbiri aynı şeyi ölçmüyor. ' +
      'Birinde sonuncu olacaksın. Aynı gün, aynı seanstan, aynı ellerle, bir ' +
      'başkasında birinci olacaksın. İki sayı da yalan değil, ikisi de senin ' +
      'tamamın değil. Taşın yapmayı reddettiği tek şey geri inmektir.',
    kanal: 'LFA_COMBO',
    gorselDil: 'KAZANIM',
    token: 'brandCyan',
    yuzey: 'Profile › HIGH WATER › info',
  },
  {
    kimlik: 'mantra',
    // DİL [K-BLOK] — BİLEREK ÇEVRİLMEZ. Kazanılmış mantra; ustanın sesi tek
    // dilde konuşur (MantraVault.earnable kanonu).
    enMetin: 'No one can take a number you already reached. — The Reader',
    trMetin: null,
    kanal: 'LFA_COMBO',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'MantraVault.earnable (achievement host)',
  },
  {
    kimlik: 'mantra-kazanim-tarifi',
    // Beş ölçünün BEŞİNDE de en az bir basamak — tezin kendisi: tek eksende
    // değil, paralel kulvarların hepsinde bir iz.
    enMetin: 'One rung on every measure',
    trMetin: null,
    kanal: 'LFA_COMBO',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'MantraVault.earnable (earnedBy)',
  },
  {
    kimlik: 'karanlik-kulvar-cumlesi',
    enMetin:
      'One board is still dark. We are not counting it, we are not selling ' +
      'early access to it, and we are not pretending it is full.',
    trMetin:
      'Bir tablo hâlâ karanlık. Ne sayıyoruz, ne erken erişimini satıyoruz, ' +
      'ne de doluymuş gibi gösteriyoruz.',
    kanal: 'SIRALAMA',
    gorselDil: 'KAZANIM',
    token: 'brandCyan',
    yuzey: 'Leaderboard › (module picker) › info',
  },
  {
    kimlik: 'odulsuz-tahta-cumlesi',
    enMetin:
      'Some boards pay nothing. That is not an oversight: the streak board ' +
      'measures whether you came back, and paying you for that would change ' +
      'why you came back.',
    trMetin:
      'Bazı tablolar hiçbir şey ödemez. Bu bir eksiklik değil: Streak tablosu ' +
      'geri dönüp dönmediğini ölçer, ve bunun için ödeme yapmak geri dönme ' +
      'sebebini değiştirir.',
    kanal: 'STREAK',
    gorselDil: 'KAZANIM',
    token: 'brandCyan',
    yuzey: 'Leaderboard › streak › info',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 12. YASAK SÖZLÜKLER — nöbetin taradığı dil
// ═══════════════════════════════════════════════════════════════════════════

/** Sahte aciliyet / kota dili. Anayasa: geri sayım · "son şans" YASAK. */
export const YASAK_ACILIYET: readonly string[] = [
  'last chance', 'son şans', 'son sans',
  'limited time', 'sınırlı süre', 'sinirli sure',
  'expires', 'süresi doluyor', 'suresi doluyor',
  'hurry', 'acele et',
  'countdown', 'geri sayım', 'geri sayim',
  'ends in', 'bitiyor', 'kalan süre', 'kalan sure',
  'only today', 'sadece bugün', 'sadece bugun',
];

/** "Sakinleştirme" dili. Zorluk bir bedel değil MÜLKİYET KANITIDIR. */
export const YASAK_SAKINLESTIRME: readonly string[] = [
  "don't worry", 'dont worry', 'no pressure', 'take it easy', 'relax',
  'merak etme', 'endişelenme', 'endiselenme', 'acele etme', 'rahat ol',
  'kolay', 'zahmetsiz', 'effortless',
];

/**
 * SAHTE KALABALIK dili. Bu hattın ALMADIĞI ilk şey bot/çapraz-sunucu
 * dolgusuydu; metin de o yalanı KURMAMALI.
 */
export const YASAK_SAHTE_KALABALIK: readonly string[] = [
  'thousands of players', 'binlerce oyuncu',
  'everyone is playing', 'herkes oynuyor',
  'join millions', 'milyonlara katıl', 'milyonlara katil',
  'always full', 'her zaman dolu',
];

/** SATIŞ dili — bu salonda hiçbir şey satılmaz, dil de satmaz. */
export const YASAK_SATIS: readonly string[] = [
  'buy now', 'satın al', 'satin al',
  'unlock for', 'kilidini aç', 'kilidini ac',
  'upgrade to', 'yükselt', 'yukselt',
  'skip ahead', 'sırayı atla', 'sirayi atla', 'öne geç', 'one gec',
  'boost your rank', 'sıranı yükselt', 'sirani yukselt',
];

/**
 * SATIN ALINANIN KELİMESİ — bu oyunda "lane/şerit" SATIN ALINAN şeyin adıdır.
 *
 * ÖLÇÜM (canlı `Localizable.strings`, 2026-09-11): `lane` EN **9** · TR 4 ·
 * `şerit` TR **7** isabet ve isabetlerin TAMAMI Highway Pass'in PREMIUM
 * şeridi — *"The premium lane is yours."* · *"Üst şerit bir kez alınır."* ·
 * *"Premium şeritte %@ ödülüne 1 tier kaldı."* Karşılığında `board`/`tahta`
 * zaten sıralama tahtasının adı (TR 16 isabet).
 *
 * ⇒ Bu hattın oyuncu metni "lane" DİYEMEZ. Anayasa görsel dili ayırıyor
 *   (kanıt brandGold · satın alınan nötr); aynı ayrım SÖZCÜKTE de geçerlidir —
 *   kazanılan bir sırayı satın alınan bir şeridin adıyla çağırmak, ayrımı
 *   renkte koruyup dilde bozmaktır. Bu yüzden iki cümle DÜZELTİLDİ
 *   (*"This lane is not open yet"* → *"This board is not open yet"*).
 *
 * ⚠ `paralel-kulvar` bu hattın İÇ adıdır ve öyle kalır (TR `kulvar` canlı
 *   metinde 0 isabet — oyuncu o kelimeyi hiç görmüyor). Yasak, OYUNCUNUN
 *   GÖRDÜĞÜ metin içindir; dosya adı bir oyuncu metni değildir.
 */
export const YASAK_SATIN_ALINAN_KELIME: readonly string[] = [
  'lane', 'lanes', 'şerit', 'serit', 'şeritte', 'seritte',
];

/**
 * AŞIRI İDDİA — ölçülenden FAZLASINI söyleyen yokluk cümleleri.
 *
 * [[feedback_yokluk_iddiasi]]: "YOK" demek KAPSAM + YÖNTEM kanıtı ister.
 * `lfa` ve `market` LİSTELERİ sistem aktörünü süzmüyor; dolayısıyla "tahtada
 * bot yok" demek ölçülmemiş bir yokluk iddiasıdır ve bir gün bayrak açıldığı
 * an oyuncunun gözünün önünde yalana döner. Metin yalnız ÜÇ doğrulanmış
 * yokluğu söyleyebilir (bkz. `SISTEM_AKTORU_MUHRU.dogrulanmisYokluklar`).
 */
export const YASAK_ASIRI_IDDIA: readonly string[] = [
  'no bots', 'bot yok', 'botsuz',
  'real players only', 'yalnız gerçek oyuncular', 'yalniz gercek oyuncular',
  'every row is a real person', 'her satır gerçek bir insan',
  'nobody fake is here', 'burada sahte kimse yok',
  'we do not add players who do not exist', 'var olmayan oyuncuyu eklemeyiz',
];
