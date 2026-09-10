/**
 * ═══════════════════════════════════════════════════════════════════════════
 * KAYIT SALONU — THE RECORD HALL · İÇERİK BİLDİRİMİ (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok ·
 *   yeni migration yok. Yalnız İÇERİK + KURAL bildirir ve
 *   `tests/icerik/kayit-salonu-nobet.test.ts` tarafından okunur. Burada üretim
 *   kodu YOKTUR, üretimin ŞARTNAMESİ vardır.
 *
 * İLKE — "Yenilgi veriye çevrilir."
 *   Oyuncu bir sonraki denemeye TAHMİNLE değil KANITLA girer. Ve o kanıt yeni
 *   bir lütuf değildir: zaten ÖLÇÜLMÜŞ olanın sahibine geri verilmesidir.
 *
 * ═══ EN SERT BULGU — MASA KURULU, SOFRA HİÇ AÇILMAMIŞ ══════════════════════
 *   `prisma/schema.prisma` `model LFAScoreEntry { userId, score, mr, scoredAt }`
 *   + `User.lfaScoreEntries` + İKİ indeks (`[userId, scoredAt]`,
 *   `[userId, score, mr]`) — bir kayıt duvarının istediği tam iki indeks.
 *   Tablo migration'da GERÇEKTEN yaratılıyor
 *   (`prisma/migrations/0_baseline/migration.sql` CREATE + iki CREATE INDEX).
 *   ÖLÇÜM (kapsam: tüm `src/` + `prisma/`, node_modules hariç; yöntem:
 *   `grep -rniE 'lfascoreentry|lfa_score_entry'`): şema tanımı ve migration
 *   SQL'i DIŞINDA **SIFIR** satır — ne yazan var, ne okuyan.
 *   ⇒ Koşu TAM ölçülüyor, sonra yalnız MAKSİMUM hayatta kalıyor
 *     (`LfaLeaderboard` dönem-en-iyisi + `UserRecord` monotonik yüksek-su).
 *     Gerisi atılıyor. Salon o atılanı tutar. **Yeni migration GEREKMEZ.**
 *
 * ═══ BU BİLDİRİM ADAY TASARIMDAN NEREDE AYRILIYOR (ve NİYE) ════════════════
 * 1. FİYAT YOLU ÇİZİLMİYOR (`PARK-KAYNAK`). Aday dosya "pozisyonun açık
 *    kaldığı aralıkta fiyat yolu" istiyordu. ÖLÇÜM: Postgres'te fiyat serisi
 *    YOK — kapsam `prisma/schema.prisma`, yöntem model-adı taraması
 *    (`Candle|PriceHistory|Kline|PriceTick|MarketPrice|PriceSnapshot|Ohlc`) →
 *    sıfır eşleşme. Var olan tek OHLC ucu
 *    (`market.trade.service.ts getOHLCData`) `prisma.marketExchange`
 *    satırlarından, yani OYUN İÇİ pazar takaslarından mum üretir; BTC/ETH/SOL
 *    fiyatı DEĞİLDİR. O seriyi dosyaya çizmek, oyuncunun kaybının ALAKASIZ bir
 *    kaynaktan uydurulmuş resmini göstermek olurdu — bir dosyada söylenebilecek
 *    en pahalı yalan. Çizilmez; yerine SAKLANAN sayılar ve mesafeler durur.
 * 2. SATIR ALANLARI ÜÇE İNDİ. `LFAScoreEntry` dört kolondur; koşunun tepe
 *    combo'su / drop kademesi o tabloda YOKTUR. "Yeni migration gerekmiyor"
 *    cümlesi ancak alanlar dürüstçe ayrıldığında doğrudur: `ARSIVDE` olan üç
 *    alan bugün sıfır şema değişikliğiyle yazılabilir, gerisi `PARK-SEMA`dır ve
 *    sebebi YAZILIDIR. (Dolu alan ≠ doğru değer.)
 * 3. RAKİP KÜNYESİ BU ADAYA BULAŞTIRILMADI. Ve önemli bir ölçüm: bu depoda
 *    rakip sayacı ZATEN VAR — `leaderboard.service.ts` `rakipGunSayisi`
 *    (F25.8), gerçek satırlardan türer, yeni tablo yok. Yani ileride bir künye
 *    merdiveni istenirse SIFIRDAN sayaç icat edilmez; salon o hattı GENİŞLETMEZ.
 *
 * ═══ KANAL — ÜÇÜ DE CANLI, ÜÇÜ DE BAYRAKSIZ ════════════════════════════════
 *   (1) LFA_COMBO  koşu olayı  · lfa.socket.ts → LFALeaderboardService.updateRank
 *   (2) STREAK     gün satırı  · mission.progress.service.ts → recordActivity
 *   (3) DUSUS      dosya açar  · activeMission.service.ts → yuksekSuIsaretiYaz
 *                               ('ceremony.firstFall', gerçek LIQUIDATION)
 *   Bayraksızlık kanıtı: `app.ts` mount satırları yan yana — `/quests`,
 *   `/fight-arena`, `/tme` NOT'unda bayrak yazar, `/leaderboards` satırında
 *   NOT YOK. Ölçüm: `grep -rn "evaluateFlagsForUser" src/features/leaderboard/
 *   src/features/lfa/` → SIFIR satır.
 *   Salon bu olayların ALTINCI tüketicisidir; **yeni tetik gerekmiyor** ve
 *   LFA mekaniğine SIFIR temas var (LFA DONUK — sistem etrafına kurulur).
 */

// ═══════════════════════════════════════════════════════════════════════════
// 1. SÖZLÜK — kapalı kelime dağarcıkları
// ═══════════════════════════════════════════════════════════════════════════

/**
 * KAZANIM kanalları. Kapalı liste: bir içerik parçası bu adlardan birini
 * taşımıyorsa ÜRETİLMEZ ("kanalı olmayan içerik ölü içeriktir").
 *
 * ⚠ SÖZLÜK GENİŞLETİLDİ VE BU AÇIKÇA YAZILIYOR: kanon on kanal
 * (LFA combo · ödül · zincir · streak · sıralama · quest · Highway Pass · VIP ·
 * etkinlik · LFA drop) `DUSUS` taşımaz. Düşüş dosyasını açan olay bir
 * LIQUIDATION kapanışıdır: yalnız OYNAYARAK ulaşılır, satın alınamaz ve
 * doktrinin kendi çapa listesinde ZATEN kayıtlıdır (`REKOR_ANAHTARLARI` →
 * `ceremony.firstFall`). Sessizce eklemek yerine ADIYLA ekleniyor; nöbet
 * `DUSUS` için de canlı kanal kanıtı ister.
 */
export type KazanimKanali =
  | 'LFA_COMBO'
  | 'LFA_DROP'
  | 'ODUL'
  | 'ZINCIR'
  | 'STREAK'
  | 'SIRALAMA'
  | 'QUEST'
  | 'HIGHWAY_PASS'
  | 'VIP'
  | 'ETKINLIK'
  | 'DUSUS';

export const KANALLAR: readonly KazanimKanali[] = [
  'LFA_COMBO', 'LFA_DROP', 'ODUL', 'ZINCIR', 'STREAK', 'SIRALAMA',
  'QUEST', 'HIGHWAY_PASS', 'VIP', 'ETKINLIK', 'DUSUS',
] as const;

/** Görsel dil ayrımı — anayasa: kazanılan ile satın alınan AYNI dili konuşmaz. */
export type GorselDil = 'KAZANIM' | 'SATIN_ALIM';

/**
 * KAZANIM tarafının token'ı. `brandGold` = iOS `Color.swift` (`FFD700`) ve
 * `SicilKaidesi.swift`te "kazanılmış satırın kanıt çipi" olarak yaşıyor.
 */
export const KAZANIM_TOKENLARI: readonly string[] = ['brandGold'] as const;

/**
 * SATIN_ALIM tarafı NÖTR kalır — altın YOK. `brandMuted` canlı kardeş
 * yüzeyin (`SicilKaidesi` `notrOzet`) kullandığı nötr gövde token'ıdır.
 */
export const SATIN_ALIM_TOKENLARI: readonly string[] = [
  'brandMuted',
  'textSecondary',
] as const;

/**
 * RDL hareket sözlüğü — kapalı. `RDLMotion.swift` dışında bir süre/eğri
 * YAZILAMAZ; doğrudan `withAnimation(.easeInOut(duration:))` Reduce Motion
 * kapısını atlar ve bu depoda o kaçak sayıldı.
 */
export const RDL_HAREKET_TOKENLARI: readonly string[] = [
  'tapIn', 'tapOut', 'state', 'reveal', 'panel', 'arrive', 'ceremony',
  'staggerDelay', 'stagger', 'staggerCap', 'breathPeriod',
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 2. KANAL KANITI — sembolle çapalı (satır kayar, sembol kalır)
// ═══════════════════════════════════════════════════════════════════════════

export interface KanalKaniti {
  kanal: KazanimKanali;
  /** Tanımın yaşadığı dosya (repo köküne göre). */
  dosya: string;
  /** Nöbet bunun TANIM rolünde var olduğunu sınar. */
  tanimSembolu: string;
  /** Çağrı yüzeyi — varlık ≠ rol; en az bir ÇAĞRI ayrıca sayılır. */
  cagriDosyasi: string;
  /** Çağrı kalıbı (sembol + ilk argüman). */
  cagriKalibi: string;
  /** Bayrak arkasında mı — `null` = bayraksız (doğrudan açık). */
  bayrak: string | null;
}

export const KANAL_KANITI: readonly KanalKaniti[] = [
  {
    kanal: 'LFA_COMBO',
    dosya: 'src/features/lfa/lfa.leaderboard.ts',
    tanimSembolu: 'updateRank',
    cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
    cagriKalibi: 'LFALeaderboardService.updateRank(userId',
    bayrak: null,
  },
  {
    kanal: 'STREAK',
    dosya: 'src/features/mission/mission.progress.service.ts',
    tanimSembolu: 'recordActivity',
    cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
    cagriKalibi: "recordActivity(userId, 'EXECUTE'",
    bayrak: null,
  },
  {
    // İKİNCİ GEÇİŞ'in birimi: günlük operasyonun zincir sayacı.
    kanal: 'ZINCIR',
    dosya: 'src/features/daily-challenge/daily-challenge.service.ts',
    tanimSembolu: 'bugunkuZincir',
    cagriDosyasi: 'src/features/daily-challenge/daily-challenge.service.ts',
    cagriKalibi: 'bugunkuZincir(progress)',
    bayrak: null,
  },
  {
    kanal: 'DUSUS',
    dosya: 'src/features/user/user-record.service.ts',
    tanimSembolu: 'yuksekSuIsaretiYaz',
    cagriDosyasi: 'src/features/leverage/activeMission/activeMission.service.ts',
    cagriKalibi: "yuksekSuIsaretiYaz(userId, 'ceremony.firstFall'",
    bayrak: null,
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 3. ARŞİV MASASI — kurulu, boş, migration'sız
// ═══════════════════════════════════════════════════════════════════════════

export const ARSIV_MASASI = {
  model: 'LFAScoreEntry',
  /** Şemadaki kolonlar — nöbet birebir eşler. */
  kolonlar: ['id', 'userId', 'score', 'mr', 'scoredAt'] as readonly string[],
  /** Kayıt duvarının istediği iki indeks; migration SQL'inde de aranır. */
  indeksler: [
    '[userId, scoredAt]',
    '[userId, score, mr]',
  ] as readonly string[],
  migrationDosyasi: 'prisma/migrations/0_baseline/migration.sql',
  /** 🔴 Bu bildirimin omurgası: masa kurulu ⇒ yeni migration YOK. */
  yeniMigrationGerekir: false,
  /** Bugün tabloyu yazan/okuyan satır sayısı (ölçüm anı: 2026-09-10). */
  bugunkuKullanan: 0,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 4. DÖRT KATMAN — dördü de ÜCRETSİZ
// ═══════════════════════════════════════════════════════════════════════════

export interface Katman {
  kimlik: 'ROW' | 'FALL_FILE' | 'PATTERN' | 'SECOND_PASS';
  ad: string;
  adTR: string;
  /** Ücretli mi. DÖRDÜ DE `false` — "neden düştüğünü" kapı ardına koymak
   *  SESSİZ KAYIPtır (ağırlık merdiveni 1. basamak). */
  ucretli: boolean;
  /** Bayrak/kapı arkasında mı. */
  kilitli: boolean;
  /** Kısaltılmış/örneklenmiş gösterilip "tamamını aç" diye satılır mı. */
  kirpilir: boolean;
  /** Bulanıklaştırılıp açılır mı. */
  bulanik: boolean;
  /** Saklama penceresi (gün). `null` ZORUNLU: pencere bir kıtlık kaldıracıdır. */
  saklamaPenceresiGun: number | null;
  /** Boş durum metninin `METINLER` içindeki kimliği. */
  bosDurumKimligi: string;
}

export const KATMANLAR: readonly Katman[] = [
  {
    kimlik: 'ROW',
    ad: 'THE ROW',
    adTR: 'SATIR',
    ucretli: false,
    kilitli: false,
    kirpilir: false,
    bulanik: false,
    saklamaPenceresiGun: null,
    bosDurumKimligi: 'bos-satir',
  },
  {
    kimlik: 'FALL_FILE',
    ad: 'THE FALL FILE',
    adTR: 'DÜŞÜŞ DOSYASI',
    ucretli: false,
    kilitli: false,
    kirpilir: false,
    bulanik: false,
    saklamaPenceresiGun: null,
    bosDurumKimligi: 'bos-dosya',
  },
  {
    kimlik: 'PATTERN',
    ad: 'THE PATTERN',
    adTR: 'DESEN',
    ucretli: false,
    kilitli: false,
    kirpilir: false,
    bulanik: false,
    saklamaPenceresiGun: null,
    bosDurumKimligi: 'bos-desen',
  },
  {
    kimlik: 'SECOND_PASS',
    ad: 'SECOND PASS',
    adTR: 'İKİNCİ GEÇİŞ',
    ucretli: false,
    kilitli: false,
    kirpilir: false,
    bulanik: false,
    saklamaPenceresiGun: null,
    bosDurumKimligi: 'bos-ikinci-gecis',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 5. ALANLAR — her alan ya ŞEMADAN gelir ya PARK'tır (uydurma yok)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * `ARSIVDE`   — bugün, sıfır şema değişikliğiyle yazılabilir.
 * `PARK-SEMA` — kolonu yok; yazılabilmesi bir ŞEMA kararı ister (yeni kolon).
 * `PARK-KAYNAK` — verinin KENDİSİ hiçbir yerde saklanmıyor.
 */
export type AlanDurumu = 'ARSIVDE' | 'PARK-SEMA' | 'PARK-KAYNAK';

export interface Alan {
  kimlik: string;
  /** Oyuncuya görünen etiket — EN kanonik. */
  etiket: string;
  etiketTR: string;
  /** `Model.kolon` — PARK olanlarda `null`. */
  kaynak: string | null;
  durum: AlanDurumu;
  /** PARK ise SEBEP zorunlu (≥40 karakter). Park bir sessizlik değil CÜMLEDİR. */
  parkSebebi: string | null;
}

/** Katman 1 — koşu satırı. */
export const SATIR_ALANLARI: readonly Alan[] = [
  {
    kimlik: 'tarih',
    etiket: 'DATE',
    etiketTR: 'TARİH',
    kaynak: 'LFAScoreEntry.scoredAt',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'skor',
    etiket: 'SCORE',
    etiketTR: 'SKOR',
    kaynak: 'LFAScoreEntry.score',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'tepe-aps',
    etiket: 'PEAK APS',
    etiketTR: 'TEPE APS',
    kaynak: 'LFAScoreEntry.mr',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'tepe-zincir',
    etiket: 'PEAK CHAIN',
    etiketTR: 'TEPE ZİNCİR',
    kaynak: null,
    durum: 'PARK-SEMA',
    parkSebebi:
      'Koşunun tepe combo değeri BUGÜN yalnız iki yerde yaşıyor: kuyruk ' +
      'yükünde (leaderboardQueue lfa-score payload) ve TÜM-ZAMANLAR yüksek-su ' +
      'işaretinde (UserRecord lfa.peakCombo). Koşu BAŞINA kolonu YOKTUR; ' +
      'yazmak LFAScoreEntry üzerinde yeni kolon = MIGRATION demektir. Bu ' +
      'bildirimin sözü "yeni migration yok" olduğu için karar YAZILI park edildi.',
  },
  {
    kimlik: 'drop',
    etiket: 'DROP',
    etiketTR: 'DÜŞEN',
    kaynak: null,
    durum: 'PARK-SEMA',
    parkSebebi:
      'O koşuda düşen parça UserItem tarafında upsert ile birikir; hangi ' +
      'KOŞUYA ait olduğu hiçbir yerde tutulmaz. Zaman damgasıyla eşleştirmek ' +
      'bir TAHMİNDİR ve tahmin bir kayıt satırında kanıt kılığına girer.',
  },
  {
    kimlik: 'yemin',
    etiket: 'VOW OF THE DAY',
    etiketTR: 'GÜNÜN YEMİNİ',
    kaynak: null,
    durum: 'PARK-SEMA',
    parkSebebi:
      'Mantra havuzu iOS tarafında UserDefaults ile yaşıyor (MantraVault); ' +
      'o günün hangi mantrayla oynandığı sunucuda HİÇ kayıtlı değil. İstemci ' +
      'yereli sunucu kaydı gibi gösterilirse ikinci cihazda satır yalan söyler.',
  },
];

/**
 * Katman 2 — düşüş dosyası. Hepsi `model ActiveMission` kolonları; Postgres'te
 * KALICI, çürümez. Nöbet her `kaynak`ı şemada ARAR.
 */
export const DOSYA_ALANLARI: readonly Alan[] = [
  {
    kimlik: 'giris',
    etiket: 'ENTRY',
    etiketTR: 'GİRİŞ',
    kaynak: 'ActiveMission.deploymentIndex',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'likidasyon-cizgisi',
    etiket: 'LIQUIDATION LINE',
    etiketTR: 'LİKİDASYON ÇİZGİSİ',
    kaynak: 'ActiveMission.failureThreshold',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'hedef',
    etiket: 'YOUR TARGET',
    etiketTR: 'HEDEFİN',
    kaynak: 'ActiveMission.takeProfit',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'cizgi',
    etiket: 'YOUR LINE',
    etiketTR: 'ÇİZGİN',
    kaynak: 'ActiveMission.stopLoss',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'kapanis',
    etiket: 'THE TICK THAT CLOSED IT',
    etiketTR: 'KAPATAN TICK',
    kaynak: 'ActiveMission.closePrice',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'kapanis-sebebi',
    etiket: 'HOW IT ENDED',
    etiketTR: 'NASIL BİTTİ',
    kaynak: 'ActiveMission.closeReason',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'acilis-ani',
    etiket: 'OPENED',
    etiketTR: 'AÇILIŞ',
    kaynak: 'ActiveMission.openedAt',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'kapanis-ani',
    etiket: 'CLOSED',
    etiketTR: 'KAPANIŞ',
    kaynak: 'ActiveMission.closedAt',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'el-agirligi',
    etiket: 'POWER',
    etiketTR: 'GÜÇ',
    kaynak: 'ActiveMission.powerMultiplier',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'sembol',
    etiket: 'PAIR',
    etiketTR: 'PARİTE',
    kaynak: 'ActiveMission.symbol',
    durum: 'ARSIVDE',
    parkSebebi: null,
  },
  {
    kimlik: 'fiyat-yolu',
    etiket: 'PRICE PATH',
    etiketTR: 'FİYAT YOLU',
    kaynak: null,
    durum: 'PARK-KAYNAK',
    parkSebebi:
      'Pozisyonun açık kaldığı aralıkta BTC/ETH/SOL fiyat serisi hiçbir yerde ' +
      'SAKLANMIYOR — kapsam prisma/schema.prisma, yöntem model-adı taraması ' +
      '(Candle|PriceHistory|Kline|PriceTick|MarketPrice|PriceSnapshot|Ohlc) ' +
      'sıfır eşleşme. Var olan tek OHLC ucu getOHLCData, prisma.marketExchange ' +
      'yani OYUN İÇİ pazar takaslarından mum üretir; kripto fiyatı değildir. ' +
      'Alakasız bir seriyi "senin kaybın" diye çizmek dosyanın tek işini ' +
      '(kanıt olmak) yok eder. Çizilmez; sayılar ve mesafeler durur.',
  },
];

/** Kapanış sebebi kanonu — dosyayı AÇAN değer. */
export const DUSUS_SEBEBI = 'LIQUIDATION' as const;

// ═══════════════════════════════════════════════════════════════════════════
// 6. DESENLER — yalnız SAKLANAN kolonlardan okunur
// ═══════════════════════════════════════════════════════════════════════════

export interface Desen {
  kimlik: string;
  ad: string;
  adTR: string;
  /** Deseni üreten ölçüt — SADECE `DOSYA_ALANLARI` içindeki ARSIVDE kaynaklar. */
  olcut: readonly string[];
  /** Oyuncuya söylenen cümle (EN kanonik). */
  enMetin: string;
  trMetin: string;
  /** Hedefli seans — bir ATAMA, mekanik değişikliği DEĞİL. */
  seansEN: string;
  seansTR: string;
}

/**
 * ⚠ NİYE YEDİ DOSYA (bkz. `ESIKLER` → `desen`): yedi satırdan az veriyle
 * "desen" demek uydurma bir iddiadır ([[feedback_ham_sayi_yaniltir]]).
 * Altı dosya bir hikâyedir; salon hikâye anlatmaz.
 */
export const DESENLER: readonly Desen[] = [
  {
    kimlik: 'cizgisiz',
    ad: 'NO LINE',
    adTR: 'ÇİZGİSİZ',
    olcut: ['ActiveMission.stopLoss', 'ActiveMission.closeReason'],
    enMetin:
      'You opened without a line. The line still existed — it was drawn for ' +
      'you, at the liquidation price, by something that does not know you.',
    trMetin:
      'Çizgisiz açtın. Çizgi yine de vardı — senin yerine, likidasyon ' +
      'fiyatında, seni tanımayan bir şey tarafından çizildi.',
    seansEN: 'Next position: set the line before you set the size.',
    seansTR: 'Sıradaki pozisyon: boyutu kurmadan ÖNCE çizgiyi kur.',
  },
  {
    kimlik: 'hedefsiz',
    ad: 'NO TARGET',
    adTR: 'HEDEFSİZ',
    olcut: ['ActiveMission.takeProfit', 'ActiveMission.closeReason'],
    enMetin:
      'No target was set on these. A position with no exit above it can only ' +
      'end below it.',
    trMetin:
      'Bunlarda hedef kurulmamış. Üstünde çıkışı olmayan bir pozisyon ancak ' +
      'altından biter.',
    seansEN: 'Next position: name the exit price out loud before you enter.',
    seansTR: 'Sıradaki pozisyon: girmeden önce çıkış fiyatını yüksek sesle söyle.',
  },
  {
    kimlik: 'uzun-tutus',
    ad: 'HELD TOO LONG',
    adTR: 'UZUN TUTUŞ',
    olcut: ['ActiveMission.openedAt', 'ActiveMission.closedAt', 'ActiveMission.closeReason'],
    enMetin:
      'Your falls stayed open longer than your closes. Holding was not ' +
      'patience here; patience has a line and waiting does not.',
    trMetin:
      'Düşüşlerin, kapanışlarından daha uzun açık kaldı. Buradaki tutuş sabır ' +
      'değildi; sabrın bir çizgisi vardır, beklemenin yoktur.',
    seansEN: 'One position today. Close it at your line, early or not at all.',
    seansTR: 'Bugün tek pozisyon. Çizgide kapat — erken ya da hiç.',
  },
  {
    kimlik: 'agir-el',
    ad: 'HEAVY HAND',
    adTR: 'AĞIR EL',
    olcut: ['ActiveMission.powerMultiplier', 'ActiveMission.closeReason'],
    enMetin:
      'The power you carried into the falls was higher than the power you ' +
      'carried into the closes. The size chose the outcome before the market did.',
    trMetin:
      'Düşüşlere taşıdığın güç, kapanışlara taşıdığından yüksekti. Sonucu ' +
      'piyasadan önce boyut seçti.',
    seansEN: 'Next three positions: the same power on all three. Any power. The same one.',
    seansTR: 'Sıradaki üç pozisyon: üçünde de aynı güç. Hangisi olursa. Aynısı.',
  },
  {
    kimlik: 'ayni-parite',
    ad: 'SAME PAIR',
    adTR: 'AYNI PARİTE',
    olcut: ['ActiveMission.symbol', 'ActiveMission.closeReason'],
    enMetin:
      'The files are different days and the same pair. You are not losing to ' +
      'the market. You are losing to one habit that happens to have a ticker.',
    trMetin:
      'Dosyalar farklı günler, aynı parite. Piyasaya kaybetmiyorsun. Tek bir ' +
      'alışkanlığa kaybediyorsun; o alışkanlığın bir sembolü var, o kadar.',
    seansEN: 'Next session: any pair but that one.',
    seansTR: 'Sıradaki seans: o parite hariç herhangi biri.',
  },
  {
    kimlik: 'dar-cizgi',
    ad: 'LINE TOO CLOSE',
    adTR: 'ÇİZGİ ÇOK YAKIN',
    olcut: [
      'ActiveMission.stopLoss',
      'ActiveMission.deploymentIndex',
      'ActiveMission.failureThreshold',
    ],
    enMetin:
      'The line was set, and it was set where the ordinary noise of the pair ' +
      'reaches. A line that close is not a decision: it is the noise, and the ' +
      'noise does not negotiate.',
    trMetin:
      'Çizgi kuruldu — ve paritenin sıradan gürültüsünün ulaştığı yere ' +
      'kuruldu. O kadar yakın bir çizgi karar değildir: gürültünün ta kendisidir, ' +
      've gürültü pazarlık etmez.',
    seansEN: 'Next position: put the line where being wrong would actually mean something.',
    seansTR: 'Sıradaki pozisyon: çizgiyi, yanılmanın gerçekten bir anlamı olacağı yere koy.',
  },
];

/** Seansın kapanış mührü — bir KAYIT, bir ödeme DEĞİL. */
export const MUHUR = {
  kimlik: 'LESSON_TAKEN',
  ad: 'LESSON TAKEN',
  adTR: 'DERS ALINDI',
  /** Mühür P1X/ödül öder mi. */
  odulOder: false,
  /** Mühür geri alınabilir mi (rekor doktrini: alınabilseydi rekor olmazdı). */
  geriAlinir: false,
  token: 'brandGold',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 7. EŞİKLER — beşi de bu depoda YAYINLANMIŞ sabitler (tek sayı uydurulmadı)
// ═══════════════════════════════════════════════════════════════════════════

export type EsikOlcusu = 'ZINCIR' | 'GUN' | 'OLAY';

export interface Esik {
  kimlik: string;
  olcu: EsikOlcusu;
  /** `OLAY` ölçüsünde `null` — o eşiği takvim değil DÜŞÜŞ açar. */
  deger: number | null;
  /** Ne açılır. */
  acilan: string;
  /** Dayanak — dosya/sembol adıyla. Nöbet ≥40 karakter ister. */
  dayanak: string;
}

/**
 * TABAN ÖLÇÜ — 1 zincir ≥ 3,7 sn. `daily-challenge.config.ts` kalibrasyon
 * bloğu (2026-08-22, koddan): "Omegatsu FAZI 3,7 sn ⇒ chain'in ALT SINIRI
 * 3,7 sn; 50 chain ≈ 3 dakika · 100 chain ≈ 6 dakika."
 */
export const TABAN_OLCU = {
  zincirAltSinirSn: 3.7,
  dayanakDosyasi: 'src/features/daily-challenge/daily-challenge.config.ts',
  /** Kıyas: günlük meydan okuma hedef bandı (çalıştırılabilir sabitlerden). */
  gunlukHedefAlt: 50,
  gunlukHedefUst: 100,
} as const;

export const ESIKLER: readonly Esik[] = [
  {
    kimlik: 'ilk-satir',
    olcu: 'ZINCIR',
    deger: 1,
    acilan: 'THE ROW',
    dayanak:
      'mission.progress.service.ts `isFirstChainOfDay` ilk EXECUTE\'ta true ' +
      'olur; salon BOŞ DOĞMAZ, ilk zincirde (~4 sn oyun) bir satırı olur.',
  },
  {
    kimlik: 'yemin-1',
    olcu: 'ZINCIR',
    deger: 10,
    acilan: 'VOW FIELD (first)',
    dayanak:
      'MantraVault.earnable `zanshin`, earnedBy "10 Omegatsu chains" — ' +
      '~37 sn temiz oyun, yani İLK OTURUM.',
  },
  {
    kimlik: 'yemin-2',
    olcu: 'ZINCIR',
    deger: 25,
    acilan: 'VOW FIELD (second)',
    dayanak:
      'MantraVault.earnable `enso`, earnedBy "25 Omegatsu chains" — ~1,5 dk.',
  },
  {
    kimlik: 'dusus-dosyasi',
    olcu: 'OLAY',
    deger: null,
    acilan: 'THE FALL FILE',
    dayanak:
      'activeMission.service.ts `yuksekSuIsaretiYaz(userId, ' +
      "'ceremony.firstFall', '1', 'server')` gerçek LIQUIDATION kapanışında " +
      'ZATEN yazılıyor; YENİ EŞİK YOK. Kaçıncı gün olduğu oyuncuya göre ' +
      'değişir ve DEĞİŞMESİ doğrudur: dosyayı takvim değil DÜŞÜŞ açar.',
  },
  {
    kimlik: 'desen',
    olcu: 'GUN',
    deger: 7,
    acilan: 'THE PATTERN + targeted session',
    dayanak:
      'MantraVault.earnable `ember`, earnedBy "a 7-day return streak", metni ' +
      'birebir "Track the pain. Ask again: HOW?" — kayıp deseni okumanın kendisi.',
  },
  {
    kimlik: 'duvar',
    olcu: 'GUN',
    deger: 30,
    acilan: 'THE WALL (full hall)',
    dayanak:
      'MantraVault.earnable `certainty`, earnedBy "a 30-day return streak".',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 8. İKİNCİ GEÇİŞ — ödül TEKRARLANMAZ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Bitmiş bir günlük operasyon yeniden koşulur. İkinci tur P1X BASMAZ — ve bu
 * bir söz değil bir YAPI: `daily-challenge.service.ts` `claimRedisKey` +
 * `redisClient.set(key, '1', { NX: true, EX: ttlSec })` gün+oyuncu başına TEK
 * claim'e izin verir (atomik claim-if-absent). Kazanılan şey sıralama satırı,
 * kayıt ve mantra havuzudur.
 */
export const IKINCI_GECIS = {
  odulOder: false,
  p1xBasar: false,
  /** Sıralamaya ÇİĞ APS ile normal koşu gibi girer (skor satın alınamaz). */
  siralamayaGirer: true,
  kilitDosyasi: 'src/features/daily-challenge/daily-challenge.service.ts',
  kilitSembolu: 'claimRedisKey',
  kilitKalibi: 'NX: true',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 9. SATIŞ POLİTİKASI — SATILMAZ (kural MİRAS ALINIR)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * `user-record.service.ts` başlığı, bu alt sistemin YAZILI kuralını zaten
 * taşıyor: "EKONOMİYE DOKUNMAZ... Rekor satılmaz, rekorla ödül verilmez (para
 * etiği)." Kayıt salonu tam olarak o tablonun oturduğu yere oturur ve kuralı
 * MİRAS ALIR. İstisna ARANMADI.
 */
export const SATIS_POLITIKASI = {
  satilir: false,
  sku: null as string | null,
  /** Dosya kısaltılıp "tamamını aç" diye satılabilir mi. */
  kirpilipSatilir: false,
  /** Saklama penceresi — referansın "30 day(s)" kıtlık kaldıracı. */
  saklamaPenceresiGun: null as number | null,
  /** Kapı ardındaki katman sayısı. */
  kilitliKatmanSayisi: 0,
  mirasDosyasi: 'src/features/user/user-record.service.ts',
  /** Kısa ve KAYMAYAN parça: uzun cümle kaynakta satır sonuna bölünmüş. */
  mirasCumlesi: 'Rekor satılmaz',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 10. HAREKET — ölçülmemiş maliyet EKLENMEZ
// ═══════════════════════════════════════════════════════════════════════════

export interface HareketParcasi {
  kimlik: string;
  yuzey: string;
  /** RDLMotion yolu. `PARK-OLCUM`da `null`. */
  rdlYolu: string | null;
  durum: 'CANLI' | 'PARK-OLCUM';
  /** Kare bütçesi ÖLÇÜLDÜ mü (cihazda). */
  olculdu: boolean;
  /**
   * Bütçenin dayanağı. Ölçüm yoksa tek meşru dayanak `EMSAL:` ile başlar —
   * yani YENİ bir maliyet sınıfı değil, canlı bir kurulumun aynısı.
   */
  dayanak: string;
  /** Reduce Motion açıkken ne görünür — BOŞLUK değil, dürüst hâl. */
  reduceMotionHali: string;
  yasamDongusu: string;
  repeatForever: boolean;
  timelineViewVeyaCanvas: boolean;
  /** İzole ses = gürültü; kutlama achievement host'a bağlanır. */
  izoleSes: boolean;
}

export const HAREKET: readonly HareketParcasi[] = [
  {
    kimlik: 'satir-varisi',
    yuzey: 'Record Hall › rows',
    rdlYolu: 'RDLMotion.honest(RDLMotion.reveal.delay(RDLMotion.staggerDelay(indeks)))',
    durum: 'CANLI',
    olculdu: false,
    dayanak:
      'EMSAL: canlı SicilKaidesi.swift varışının BİREBİR aynısı — yalnız ' +
      'opaklık + 6pt kayma, kademe tavanı 6 × 0.035 = 210 ms, tek atış. Yeni ' +
      'bir per-frame iş sınıfı EKLENMİYOR; ana iş parçacığına eklenen yük, ' +
      'aynı ekranda zaten kabul edilmiş kurulumun yükü kadardır. Cihaz ölçümü ' +
      'YOK ⇒ bu satır bir ÖLÇÜM İDDİASI DEĞİL, bir yeniden-kullanım iddiasıdır.',
    reduceMotionHali:
      'Kayma sıfırlanır, opaklık kalır, süre honest() kapısında 120 ms\'e iner. ' +
      'Oyuncu boşluk görmez: satırlar yerinde ve okunur gelir.',
    yasamDongusu:
      'onAppear tek atış (varildi = true); onDisappear\'da bayrak sıfırlanır. ' +
      'repeatForever YOK ⇒ durdurulacak süreklilik yok.',
    repeatForever: false,
    timelineViewVeyaCanvas: false,
    izoleSes: false,
  },
  {
    kimlik: 'dosya-acilisi',
    yuzey: 'Record Hall › row → fall file',
    rdlYolu: 'RDLMotion.akici(RDLMotion.panel)',
    durum: 'CANLI',
    olculdu: false,
    dayanak:
      'EMSAL: RDLMotion.panel (spring 0.34/0.86) bu depodaki her çekmece/panel ' +
      'girişinin kanonik yoludur; dosya bir panel açılışıdır, yeni bir sınıf değil.',
    reduceMotionHali:
      'Panel kayması 120 ms çapraz geçişe iner; dosya aynı içerikle anında yerinde durur.',
    yasamDongusu: 'Sunum kapanınca state ile birlikte biter; süreklilik yok.',
    repeatForever: false,
    timelineViewVeyaCanvas: false,
    izoleSes: false,
  },
  {
    kimlik: 'muhur-basimi',
    yuzey: 'Record Hall › fall file › LESSON TAKEN',
    rdlYolu: 'RDLMotion.akici(RDLMotion.state)',
    durum: 'CANLI',
    olculdu: false,
    dayanak:
      'EMSAL: RDLMotion.state (0.14 s, yalnız renk+opaklık) — mühür bir DURUM ' +
      'değişimidir, bir tören değil. Kutlama grameri istenirse achievement ' +
      'host\'a bağlanır; bu yüzeyde izole overlay/ses AÇILMAZ.',
    reduceMotionHali:
      'Renk geçişi anında olur; mühür yerinde belirir. Kayma zaten yok.',
    yasamDongusu: 'Tek atış; mühür kalıcı bir durumdur, animasyon değildir.',
    repeatForever: false,
    timelineViewVeyaCanvas: false,
    izoleSes: false,
  },
  {
    kimlik: 'fiyat-yolu-cizimi',
    yuzey: 'Record Hall › fall file › price path',
    rdlYolu: null,
    durum: 'PARK-OLCUM',
    olculdu: false,
    dayanak:
      'İKİ KEZ PARK: (1) KAYNAK yok — fiyat serisi saklanmıyor (bkz. ' +
      'DOSYA_ALANLARI fiyat-yolu). (2) MALİYET ölçülmedi — bir çizim yüzeyi ' +
      '(Canvas/Path) bu depoda kare bütçesi ölçülmemiş YENİ bir sınıftır ve ' +
      '"muhtemelen ucuz" bu deponun yasak listesindedir.',
    reduceMotionHali:
      'Park. Dosyada çizim yerine sayılar ve mesafeler durur — parkta bile ' +
      'oyuncu boşluk görmez, dosya eksiksiz okunur.',
    yasamDongusu: 'Yok (park).',
    repeatForever: false,
    timelineViewVeyaCanvas: false,
    izoleSes: false,
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 11. YÜZEY — kaç dokunuş, hangi hedef alanı
// ═══════════════════════════════════════════════════════════════════════════

export interface Yuzey {
  katman: Katman['kimlik'];
  yol: string;
  /** Oyuncunun oraya varması için gereken dokunuş. Kazanılmış şey uzakta durmaz. */
  dokunusSayisi: number;
  hedefAlaniPt: number;
  voiceOverRolu: string;
}

export const YUZEYLER: readonly Yuzey[] = [
  {
    katman: 'ROW',
    yol: 'Profile › Record Hall',
    dokunusSayisi: 1,
    hedefAlaniPt: 44,
    voiceOverRolu: 'DÜĞME',
  },
  {
    katman: 'FALL_FILE',
    yol: 'Profile › Record Hall › row',
    dokunusSayisi: 2,
    hedefAlaniPt: 44,
    voiceOverRolu: 'DÜĞME',
  },
  {
    katman: 'PATTERN',
    yol: 'Profile › Record Hall › PATTERN',
    dokunusSayisi: 2,
    hedefAlaniPt: 44,
    voiceOverRolu: 'DÜĞME',
  },
  {
    katman: 'SECOND_PASS',
    yol: 'Profile › Record Hall › row › SECOND PASS',
    dokunusSayisi: 2,
    hedefAlaniPt: 44,
    voiceOverRolu: 'DÜĞME',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 12. OYUNCU METİNLERİ — EN kanonik, TR paritesi
// ═══════════════════════════════════════════════════════════════════════════

export interface IcerikParcasi {
  kimlik: string;
  enMetin: string;
  /** `null` = [K-BLOK] BİLEREK ÇEVRİLMEZ (kazanılmış mantra, ustanın sesi). */
  trMetin: string | null;
  kanal: KazanimKanali;
  gorselDil: GorselDil;
  token: string;
  yuzey: string;
}

export const METINLER: readonly IcerikParcasi[] = [
  {
    kimlik: 'baslik',
    enMetin: 'THE RECORD HALL',
    trMetin: 'KAYIT SALONU',
    kanal: 'LFA_COMBO',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall',
  },
  {
    kimlik: 'tanim',
    enMetin:
      'Every chain you closed has a row here. The run writes it. Nothing you ' +
      'can buy adds one, and nothing removes one.',
    trMetin:
      'Kapattığın her zincirin burada bir satırı var. Satırı koşunun kendisi ' +
      'yazar. Satın alınabilecek hiçbir şey satır eklemez, hiçbir şey de silmez.',
    kanal: 'LFA_COMBO',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall',
  },
  {
    kimlik: 'satir-tanimi',
    enMetin:
      'One run, one row: the day, the score, the peak you reached. Measured ' +
      'by the server that ran it, not by the phone that showed it.',
    trMetin:
      'Bir koşu, bir satır: gün, skor, ulaştığın tepe. Onu gösteren telefon ' +
      'değil, koşturan sunucu ölçtü.',
    kanal: 'LFA_COMBO',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall › rows',
  },
  {
    kimlik: 'bos-satir',
    enMetin:
      'NO ROWS YET. One chain writes the first one — about four seconds of ' +
      'play. There is nothing here to unlock and nothing here to wait for.',
    trMetin:
      'HENÜZ SATIR YOK. İlkini tek bir zincir yazar — yaklaşık dört saniyelik ' +
      'oyun. Burada açılacak bir kilit de, beklenecek bir şey de yok.',
    kanal: 'LFA_COMBO',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall (empty)',
  },
  {
    kimlik: 'dosya-tanimi',
    enMetin:
      'Where you went in. Where the liquidation line was. Where you put your ' +
      'own line — or that you put none. And the tick that closed it.',
    trMetin:
      'Nereden girdin. Likidasyon çizgisi neredeydi. Kendi çizgini nereye ' +
      'koydun — ya da koymadığın. Ve onu kapatan tick.',
    kanal: 'DUSUS',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall › fall file',
  },
  {
    kimlik: 'bos-dosya',
    enMetin:
      'NO FALL YET. This file opens the first time a position is liquidated. ' +
      'It cannot be opened early, and nothing you can buy opens it.',
    trMetin:
      'HENÜZ DÜŞÜŞ YOK. Bu dosya bir pozisyon ilk kez likide olduğunda açılır. ' +
      'Erken açılamaz ve satın alınabilecek hiçbir şey onu açmaz.',
    kanal: 'DUSUS',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall › fall file (empty)',
  },
  {
    kimlik: 'fiyat-yolu-park-cumlesi',
    enMetin:
      'THE PRICE PATH IS NOT DRAWN HERE. We do not store the price of your ' +
      'pair minute by minute, and we will not draw a line from somewhere else ' +
      'and call it yours. What is stored is exact, and it is all here.',
    trMetin:
      'FİYAT YOLU BURADA ÇİZİLMEZ. Paritenin fiyatını dakika dakika ' +
      'saklamıyoruz; başka bir yerden çizip "seninki" demeyiz. Saklanan şey ' +
      'kesindir ve tamamı burada.',
    kanal: 'DUSUS',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall › fall file › price path',
  },
  {
    kimlik: 'desen-tanimi',
    enMetin:
      'Seven files make a pattern. The hall names the pattern and writes one ' +
      'session against it. The session is an assignment, not a setting.',
    trMetin:
      'Yedi dosya bir desen eder. Salon deseni adlandırır ve ona karşı tek bir ' +
      'seans yazar. Seans bir atamadır, bir ayar değil.',
    kanal: 'DUSUS',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall › PATTERN',
  },
  {
    kimlik: 'bos-desen',
    enMetin:
      'NOT ENOUGH FILES. A pattern needs seven. Six is a story, and a story ' +
      'will tell you whatever you already believe.',
    trMetin:
      'DOSYA YETMİYOR. Bir desen yedi ister. Altı bir hikâyedir; hikâye sana ' +
      'zaten inandığın şeyi söyler.',
    kanal: 'DUSUS',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall › PATTERN (empty)',
  },
  {
    kimlik: 'muhur-tanimi',
    enMetin:
      'LESSON TAKEN. The session is closed and the file keeps the mark. It ' +
      'pays nothing. It is not a reward; it is a record, and it does not come off.',
    trMetin:
      'DERS ALINDI. Seans kapandı, mühür dosyada kaldı. Hiçbir şey ödemez. ' +
      'Ödül değildir; kayıttır ve çıkmaz.',
    kanal: 'DUSUS',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall › fall file › seal',
  },
  {
    kimlik: 'ikinci-gecis-tanimi',
    enMetin:
      'SECOND PASS. Run a day you already finished. It pays nothing the second ' +
      'time — the day was already paid, once, to the person you were then. ' +
      'What you get is the row.',
    trMetin:
      'İKİNCİ GEÇİŞ. Bitirdiğin bir günü yeniden koş. İkinci kez hiçbir şey ' +
      'ödemez — o gün bir kez, o zamanki sana ödendi. Senin aldığın şey satır.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall › SECOND PASS',
  },
  {
    kimlik: 'bos-ikinci-gecis',
    enMetin:
      'NOTHING FINISHED YET. A day can be run again once it is behind you. ' +
      'Finish one first; the hall will keep it.',
    trMetin:
      'HENÜZ BİTEN YOK. Bir gün ancak geride kaldığında yeniden koşulabilir. ' +
      'Önce birini bitir; salon onu saklar.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall › SECOND PASS (empty)',
  },
  {
    kimlik: 'lore',
    enMetin:
      'The hall was not built to keep your best day. Your best day was already ' +
      'kept, and one number is a poor witness. The hall keeps the ordinary ' +
      'ones: the run that ended at forty, the position you opened without a ' +
      'line, the seven files that turned out to be the same file wearing seven ' +
      'dates. A record is not a trophy. It is the only thing that lets the ' +
      'next attempt begin with evidence instead of a guess. It is not sold ' +
      'here, and it never could be: it was measured off you, and it is only ' +
      'being handed back.',
    trMetin:
      'Bu salon en iyi gününü saklamak için kurulmadı. En iyi günün zaten ' +
      'saklanıyordu ve tek bir sayı zayıf bir tanıktır. Salon sıradan olanları ' +
      'saklar: kırkta biten koşuyu, çizgisiz açtığın pozisyonu, aynı dosya ' +
      'olduğu anlaşılan yedi dosyayı. Kayıt bir kupa değildir. Bir sonraki ' +
      'denemeye tahminle değil kanıtla başlamanı sağlayan tek şeydir. Burada ' +
      'satılmaz ve satılamazdı da: senden ölçüldü, yalnızca sana geri veriliyor.',
    kanal: 'LFA_COMBO',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Profile › Record Hall › info',
  },
  {
    kimlik: 'mantra',
    // DİL [K-BLOK] — BİLEREK ÇEVRİLMEZ. "— The Reader" imzalı KAZANILMIŞ
    // mantra; MantraVault.earnable kanonu (ustanın sesi tek dilde konuşur).
    enMetin: 'Bring the file, not the feeling. — The Reader',
    trMetin: null,
    kanal: 'DUSUS',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'MantraVault.earnable (achievement host)',
  },
  {
    kimlik: 'mantra-kazanim-tarifi',
    // MantraVault.earnable `earnedBy` biçimi — yeni id: `kiroku`.
    enMetin: 'your first sealed lesson',
    trMetin: null,
    kanal: 'DUSUS',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'MantraVault.earnable (earnedBy)',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 13. KOPYALANMAYANLAR — referanstan ALMADIĞIMIZ ve NİYE
// ═══════════════════════════════════════════════════════════════════════════

export interface Kopyalanmayan {
  kimlik: string;
  ne: string;
  niye: string;
}

export const KOPYALANMAYANLAR: readonly Kopyalanmayan[] = [
  {
    kimlik: 'rakip-dosyasi',
    ne: 'Rakibin künyesini tek dokunuşla hazır açan panel.',
    niye:
      'Bilgi bir özellik değil bir BECERİ olsun ve satın alınamasın diye. Ayrıca ' +
      'bu depoda rakiplik ZATEN kazanılıyor: leaderboard.service.ts ' +
      '`rakipGunSayisi` gerçek satırlardan türer, yeni tablo yok. Salon o hattı ' +
      'genişletmez; bulaştırılmadı.',
  },
  {
    kimlik: 'saklama-penceresi',
    ne: 'Referansın "30 day(s)" saklama penceresi.',
    niye:
      'O pencere bir kıtlık kaldıracıdır. Dosya kısaltılmış/bulanık verilip ' +
      'sonra "tamamını aç" diye satılamaz: zorluk gizlenemez ve kaybın kaydı ' +
      'zaten oyuncunun MÜLKİYET KANITIDIR.',
  },
  {
    kimlik: 'savunma-dizilimi',
    ne: 'Çevrimdışıyken sınanan savunma kadrosu.',
    niye:
      'Bizde ancak "kaybedilen şey YALNIZ sıralama puanı" şartıyla doğabilir. ' +
      'Bu AYRI bir karardır ve bu adaya bulaştırılmadı.',
  },
  {
    kimlik: 'ikinci-tur-odulu',
    ne: 'Ustalık turunun ikinci kez ödül ödemesi.',
    niye:
      'İkinci geçiş P1X basmaz; sunucudaki gün+oyuncu kilidi (claimRedisKey + ' +
      'SET NX) bunu zaten YAPISAL olarak imkânsız kılıyor. Kazanılan şey ' +
      'sıralama satırı, kayıt ve mantra havuzudur.',
  },
  {
    kimlik: 'inceleme-kilidi',
    ne: 'İncelemenin bir kapının ardına konması.',
    niye:
      '"Neden düştüğünü" ödeme kapısının ardına koymak SESSİZ KAYIPtır ' +
      '(ağırlık merdiveni 1. basamak). Dört katman da ücretsizdir.',
  },
  {
    kimlik: 'referans-ip',
    ne: 'Referansın özel adları ve gazete formatındaki topluluk akışı.',
    niye:
      'IP ASLA taşınmaz: karakter/şehir/hamle adı, ikonografi, özel isim. ' +
      'Alınan şey MEKANİZMA ve İLKEdir (emsal: LFA Laser).',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 14. YASAK SÖZLÜKLER — nöbetin taradığı dil
// ═══════════════════════════════════════════════════════════════════════════

/** Sahte aciliyet / kota dili. Anayasa: geri sayım · "son şans" YASAK. */
export const YASAK_ACILIYET: readonly string[] = [
  'last chance', 'son şans', 'son sans',
  'limited time', 'sınırlı süre', 'sinirli sure',
  'hurry', 'acele et',
  'countdown', 'geri sayım', 'geri sayim',
  'only 1 left', 'only 2 left', 'son 1 hak', 'son 2 hak',
  'ends in', 'bitmesine',
];

/** Zar dili. Salonda ölçülmüş sayı vardır; olasılık cümlesi giremez. */
export const YASAK_ZAR: readonly string[] = [
  'chance', 'random', 'odds', 'luck', 'lucky',
  'şans', 'sans', 'rastgele', 'zar', 'ihtimal', 'olasılık', 'olasilik',
];

/** "Sakinleştirme" dili. Zorluk bir bedel değil MÜLKİYET KANITIDIR. */
export const YASAK_SAKINLESTIRME: readonly string[] = [
  "don't worry", 'dont worry', 'no pressure', 'take it easy', 'relax',
  'it happens to everyone', 'merak etme', 'endişelenme', 'endiselenme',
  'rahat ol', 'herkesin başına gelir', 'herkesin basina gelir',
];

/** Saklama/çürüme dili — kayıt penceresi YOKTUR, olduğunu ima eden dil de. */
export const YASAK_SAKLAMA: readonly string[] = [
  'expires', 'expired', 'retention', 'older than', 'purge', 'archive is full',
  'süresi doluyor', 'suresi doluyor', 'arşiv dolu', 'arsiv dolu', 'silinecek',
];

/**
 * Referans IP'si — özel adlar. Bunlar oyuncu metinlerinde GEÇEMEZ; alınan şey
 * mekanizmadır, ad değil.
 */
export const YASAK_REFERANS_IP: readonly string[] = [
  'battle report', 'master trial', 'honor shop', 'newsflash',
  'battle log', 'trial of the master', 'hall of honor',
];
