/**
 * KANIT RAFLARI — kozmetik koleksiyonun TEK kanonik kaynağı.
 * (F21.6 hattı · kanit-kozmetikleri · 2026-09-10)
 *
 * ═══ NE ÜRETİYOR ═══════════════════════════════════════════════════════════
 * Kozmetik bu oyunda TEK bir raf değil ÜÇ BAĞIMSIZ RAFTIR. Her rafın kendi
 * `n/N` doluluk sayacı ve kendi BESLEYİCİSİ vardır; hiçbiri diğerinin
 * sayacını beslemez ve üçü de üç AYRI tabloya yaslanır:
 *
 *   ① FORGE MARK   ← refinement level          (UserItem.level)
 *   ② PERIOD SEAL  ← sıralama dönemi kapanışı  (LfaLeaderboard + dağıtım defteri)
 *   ③ GILD COUNT   ← Omegatsu zinciri          (UserItem.masteryCount / gildedAt)
 *
 * Aynı relic iki ayrı hatta koleksiyonlaşır (dövme izi ↔ yaldız) — böylece
 * kozmetik, GÜCÜ HİÇ KİRLETMEDEN kalıcı bir ilerleme ekseni olur.
 *
 * ═══ SIFIR YENİ SUNUCU YÜZEYİ ══════════════════════════════════════════════
 * 🔴 ÖLÇÜLDÜ (2026-09-10): bu koleksiyon için YENİ BİR UÇ NOKTA GEREKMİYOR.
 * Üç rafın ham verisi istemciye ZATEN gidiyor:
 *   · level / masteryCount / gildedAt → user.item.service.ts:81-82 → UserItem
 *   · sealed[] → statistics.service.ts getLfaSealedRanks → UserLeaderboardStatistics
 * Raflar bu iki yükten TÜRETİLİR. Yeni tablo yok, yeni route yok, yeni yazma
 * yok. Bu dosya VERİ değil SÖZLEŞME taşır: ad · metin · kanal · eşik · dil.
 *
 * ═══ LFA DONUK ═════════════════════════════════════════════════════════════
 * Üç rafın üçü de OKUR. Hiçbiri combo/drop/tier/sıralama/quantum/pasif
 * matematiğine dokunmaz, hiçbiri bir çarpan üretmez. Raf, LFA'nın ETRAFINDA
 * durur; İÇİNDE değil.
 *
 * ═══ SATILMAZ ══════════════════════════════════════════════════════════════
 * Hiçbir raf bir FİYAT taşımaz — bir EŞİK taşır. Bu dosyada `fiyat/price/
 * sku/cost/p1x` biçiminde bir alan bulunması nöbeti (YASA-K2) kırar.
 *
 * NÖBET: tests/kozmetik/kanit-raflari.test.ts (8 yasa, mutasyon-kanıtlı)
 */

/** Rafın görsel dili — kazanılan ile satın alınan ASLA aynı dili paylaşmaz. */
export type GorselDil = 'brandGold' | 'notr';

/** Kod çapası: iddianın kodda nerede ve HANGİ ROLLE durduğu. */
export interface KanalCapasi {
  /** Depo köküne göre yol. */
  dosya: string;
  /** Aranan sembol — yorumlar AYIKLANDIKTAN sonra aranır. */
  sembol: string;
  /** `tanim` = burada tanımlı · `cagri` = burada çağrılıyor/kullanılıyor. */
  rol: 'tanim' | 'cagri';
}

/** Kilitli karonun oyuncuya gösterdiği ŞART — boş olamaz. */
export interface KaroSarti {
  /** EN kanonik şart cümlesi (kilitli karoda görünür). */
  en: string;
  /** TR paritesi. */
  tr: string;
}

export interface RafKarosu {
  /** Kararlı kimlik — i18n anahtarı bundan türer. */
  kod: string;
  /** EN kanonik ad. */
  adEN: string;
  /** TR paritesi. */
  adTR: string;
  /** EN kanonik mantra — doktrin damgası, [K] çevrilmez. */
  mantraEN: string;
  /** Kilitliyken görünen şart. */
  sart: KaroSarti;
  /** Bu karoyu hangi kanal açar (raf kanalının alt kırılımı). */
  kanal: string;
  /** Kanalın kod çapası. */
  capalar: KanalCapasi[];
}

export interface KanitRafi {
  kod: string;
  adEN: string;
  adTR: string;
  /** Rafın tek cümlelik EN açıklaması (başlık altı). */
  aciklamaEN: string;
  aciklamaTR: string;
  /** EN kanonik raf mantrası — [K], çevrilmez. */
  mantraEN: string;
  /** Rafın lore'u — TME tonu; zorluk bir bedel değil bir MÜLKİYET KANITI. */
  loreEN: string;
  loreTR: string;
  /** Besleyici kanalın ADI — boş olamaz (YASA-K1). */
  kanal: string;
  /** Kanalın kod çapaları — en az biri `tanim`, en az biri `cagri`. */
  capalar: KanalCapasi[];
  /** Rafın eşiği (sunucu gerçeği). Fiyat DEĞİL. */
  esik: number;
  /** Eşiğin canlı sabit adı — nöbet bu sabiti kaynaktan okuyup karşılaştırır. */
  esikSembolu: string;
  /** Eşik sabitinin yaşadığı dosya. */
  esikDosyasi: string;
  /** `n/N` sayacının N'i. */
  hedef: number;
  /** N'in NE olduğunu söyleyen tek cümle — payda uydurulamaz. */
  hedefGerekce: string;
  /** Kazanılan → brandGold. Satın alınan bu rafta YOK. */
  gorselDil: GorselDil;
  /** Yapısal: raf satın alınamaz. */
  satinAlinabilir: false;
  /** LFA'ya temas biçimi — üçü de yalnız OKUR. */
  lfaTemasi: 'okur';
  /**
   * İlk karonun düşmesi için ÖLÇÜLMÜŞ gün sayısı. Ölçülmediyse `null` —
   * ekrana ASLA yazılmaz (YASA-K7). Uydurma bir "N gün kaldı" oyuncuya
   * yalan söyler.
   */
  gunSayisi: number | null;
  /** Gün sayısının dayanağı ya da NEDEN ölçülemediği. */
  gunSayisiGerekce: string;
  /** Boş raf metni — teselli DEĞİL, dürüst hâl. */
  bosDurumEN: string;
  bosDurumTR: string;
  karolar: RafKarosu[];
}

/* ═════════════════════════════════════════════════════════════════════════
 * ① FORGE MARK — dövme izi
 * Besleyici: Quantum Reforge. Eşik: level 10 = PARAGON +0.
 * Determinizm: level 0..9 arası ON adımın ONU da %100
 * (`calcBaseChance` → `if (level < STANDARD_MAX) return 100`).
 * ⇒ Bu raf bir KUMAR rafı değildir; garantili on adımın izidir.
 * ═════════════════════════════════════════════════════════════════════════ */
const FORGE_MARK: KanitRafi = {
  kod: 'forge_mark',
  adEN: 'FORGE MARK',
  adTR: 'DÖVME İZİ',
  aciklamaEN: 'One relic carried to Paragon marks its whole line.',
  aciklamaTR: 'Paragon’a taşınan tek bir relic o hattın tamamını işaretler.',
  mantraEN: 'TEN STEPS. NONE OF THEM A GAMBLE.',
  loreEN:
    'The first ten steps are guaranteed and that is exactly what makes them ' +
    'a test. Nothing here can be blamed on luck, so nothing here can be ' +
    'explained away. The mark does not say you were fortunate. It says you ' +
    'kept feeding the fire after the outcome stopped being interesting.',
  loreTR:
    'İlk on adımın onu da garantilidir — onları bir sınav yapan şey tam ' +
    'olarak budur. Burada hiçbir şey şansa yıkılamaz, dolayısıyla hiçbir şey ' +
    'geçiştirilemez. İz, şanslı olduğunu söylemez. Sonuç ilgi çekici olmayı ' +
    'bıraktıktan sonra da ateşi beslemeye devam ettiğini söyler.',
  kanal: 'Quantum Reforge',
  capalar: [
    { dosya: 'src/features/refinement/refinement.service.ts', sembol: 'STANDARD_MAX', rol: 'tanim' },
    { dosya: 'src/features/refinement/refinement.service.ts', sembol: 'calcBaseChance', rol: 'tanim' },
    { dosya: 'src/app.ts', sembol: 'refinementRouter', rol: 'cagri' },
  ],
  esik: 10,
  esikSembolu: 'STANDARD_MAX',
  esikDosyasi: 'src/features/refinement/refinement.service.ts',
  hedef: 3,
  hedefGerekce:
    'Kimlik hattı sayısı — identity-mastery.service.ts IDENTITY_PREFIXES: ' +
    'BUSHIDO_ · TEMPEST_ · TETSU_. Hat başına BİR iz.',
  gorselDil: 'brandGold',
  satinAlinabilir: false,
  lfaTemasi: 'okur',
  gunSayisi: null,
  gunSayisiGerekce:
    'ÖLÇÜLEMEDİ: bu rafın hızı P1X akışına bağlı (Σ(1..10) = 55.000.000.000 P1X ' +
    '+ 55 Gold + on eşit-seviye kurban) ve sunucuda bir "P1X/koşu" sabiti YOK — ' +
    'birikim LFA skor tarafında oluşuyor. Sunucu-taraflı tek P1X musluğu ' +
    'DAILY_STREAK_P1X_PER_DAY = 1000 (mission.progress.service.ts) ve o asıl ' +
    'musluk değil. Ölçülmemiş gün sayısı ekrana YAZILMAZ.',
  bosDurumEN: 'NO MARK YET. THE FIRST TEN STEPS ARE ALREADY GUARANTEED.',
  bosDurumTR: 'HENÜZ İZ YOK. İLK ON ADIM ZATEN GARANTİLİ.',
  karolar: [
    {
      kod: 'forge_mark_bushido',
      adEN: 'TEMPERED EDGE',
      adTR: 'SU VERİLMİŞ AĞIZ',
      mantraEN: 'IT HELD AT TEN.',
      sart: {
        en: 'CARRY ONE BUSHIDO RELIC TO PARAGON.',
        tr: 'BİR BUSHIDO RELIC’İNİ PARAGON’A TAŞI.',
      },
      kanal: 'Quantum Reforge · BUSHIDO hattı',
      capalar: [
        { dosya: 'src/features/leaderboard/leaderboard.service.ts', sembol: 'BUSHIDO_ZANSHIN_BLADE', rol: 'cagri' },
      ],
    },
    {
      kod: 'forge_mark_tempest',
      adEN: 'GROUNDED STRIKE',
      adTR: 'TOPRAKLANMIŞ VURUŞ',
      mantraEN: 'THE STORM FOUND A FLOOR.',
      sart: {
        en: 'CARRY ONE TEMPEST RELIC TO PARAGON.',
        tr: 'BİR TEMPEST RELIC’İNİ PARAGON’A TAŞI.',
      },
      kanal: 'Quantum Reforge · TEMPEST hattı',
      capalar: [
        { dosya: 'src/features/leaderboard/leaderboard.service.ts', sembol: 'TEMPEST_RAIKO_FANG', rol: 'cagri' },
      ],
    },
    {
      kod: 'forge_mark_tetsu',
      adEN: 'SETTLED IRON',
      adTR: 'OTURMUŞ DEMİR',
      mantraEN: 'TEN TIMES. NO LUCK INVOLVED.',
      sart: {
        en: 'CARRY ONE TETSU RELIC TO PARAGON.',
        tr: 'BİR TETSU RELIC’İNİ PARAGON’A TAŞI.',
      },
      kanal: 'Quantum Reforge · TETSU hattı',
      capalar: [
        { dosya: 'src/features/leaderboard/leaderboard.service.ts', sembol: 'TETSU_ANVIL', rol: 'cagri' },
      ],
    },
  ],
};

/* ═════════════════════════════════════════════════════════════════════════
 * ② PERIOD SEAL — dönem mührü
 * Besleyici: sıralama dönemi KAPANIŞI. Mühür anı sunucudan gelir
 * (`LeaderboardRewardDistribution.processedAt`, yalnız COMPLETED*).
 *
 * 🔴 ADAY İDDİASI ÇÜRÜTÜLDÜ (2026-09-10 ölçümü): aday "bir sıralama
 * döneminde EŞİĞİ GEÇMEK" diyordu. KOD BÖYLE DEMİYOR. `getLfaSealedRanks`
 * kapanmış her dönem için satır döndürür; satır ise skorlanan HER koşuda
 * doğar (leaderboard.handler.ts `lfaLeaderboard.create`). Ödül tablosu
 * top-100'dür ama MÜHÜR ödül değildir — dönem düzeyinde bir defter damgasıdır.
 * ⇒ Metin bir eşik İDDİA ETMEZ. Derinliği SIRA sayısı taşır, uydurma bir
 * kapı değil. Sahte bir eşik yazmak "zorluk sahte olamaz" hükmünü kırardı.
 *
 * 🔴 12 BİR PAYDA DEĞİLDİR: `MUHUR_SAYISI = 12` bir GÖRÜNTÜLEME penceresidir.
 * "Son 12 dönem, sonra kaybolur" yazmak kaçırma korkusu satmaktır (YASA-K5).
 * ═════════════════════════════════════════════════════════════════════════ */
const PERIOD_SEAL: KanitRafi = {
  kod: 'period_seal',
  adEN: 'PERIOD SEAL',
  adTR: 'DÖNEM MÜHRÜ',
  aciklamaEN: 'A closed board keeps the number you left on it.',
  aciklamaTR: 'Kapanan tahta, üzerinde bıraktığın sayıyı saklar.',
  mantraEN: 'THE BOARD CLOSED. THE NUMBER STAYED.',
  loreEN:
    'A rank is a rumour while the board is open. It becomes a record the ' +
    'moment the period closes and the server writes the hour. You cannot ' +
    'edit it, you cannot repeat that day, and no wallet on earth reaches ' +
    'the date. The plate is not a reward for winning. It is the receipt of ' +
    'a day you actually showed up for.',
  loreTR:
    'Tahta açıkken bir sıra yalnızca bir söylentidir. Dönem kapanıp sunucu ' +
    'saati yazdığı an bir kayda dönüşür. Düzeltemezsin, o günü tekrar ' +
    'edemezsin, o tarihe hiçbir cüzdan ulaşamaz. Plaka kazanmanın ödülü ' +
    'değildir; gerçekten göründüğün bir günün makbuzudur.',
  kanal: 'Sıralama dönemi kapanışı',
  capalar: [
    { dosya: 'src/features/statistics/statistics.service.ts', sembol: 'getLfaSealedRanks', rol: 'tanim' },
    { dosya: 'src/features/statistics/statistics.service.ts', sembol: 'MUHUR_SAYISI', rol: 'tanim' },
    { dosya: 'src/workers/lfa-leaderboard-reward.worker.ts', sembol: 'leaderboardRewardDistribution', rol: 'cagri' },
  ],
  /** Kapanmış dönemin mühürlenmesi için gereken TEK şart: dağıtım COMPLETED. */
  esik: 1,
  esikSembolu: 'MUHUR_SAYISI',
  esikDosyasi: 'src/features/statistics/statistics.service.ts',
  hedef: 3,
  hedefGerekce:
    'Mühürlenebilir dönem TÜRÜ sayısı — statistics.service.ts KAPANAN_DONEMLER: ' +
    'DAILY · WEEKLY · MONTHLY. N, 12 DEĞİLDİR: 12 bir görüntüleme penceresidir.',
  gorselDil: 'brandGold',
  satinAlinabilir: false,
  lfaTemasi: 'okur',
  gunSayisi: 2,
  gunSayisiGerekce:
    'İlk DAILY mühür: ilk sıralanan koşudan sonraki 00:00 UTC dağıtımında düşer ' +
    '(lfa-leaderboard-reward.worker.ts; scheduler.ts LFA’yı `continue` ile atlar) ' +
    '⇒ 2. gün. WEEKLY `yest.getUTCDay() === 0` ⇒ en geç 8. gün; MONTHLY ' +
    '`today.getUTCDate() === 1` ⇒ en geç 32. gün.',
  bosDurumEN: 'NO PERIOD HAS CLOSED ON YOU YET.',
  bosDurumTR: 'HENÜZ ÜZERİNDE KAPANMIŞ BİR DÖNEM YOK.',
  karolar: [
    {
      kod: 'period_seal_daily',
      adEN: 'DAY PLATE',
      adTR: 'GÜN PLAKASI',
      mantraEN: 'ONE DAY IS ENOUGH TO BE COUNTED.',
      sart: {
        en: 'BE ON THE BOARD WHEN A DAY CLOSES.',
        tr: 'BİR GÜN KAPANIRKEN TAHTADA OL.',
      },
      kanal: 'DAILY dönem kapanışı',
      capalar: [
        { dosya: 'src/features/statistics/statistics.service.ts', sembol: 'KAPANAN_DONEMLER', rol: 'tanim' },
      ],
    },
    {
      kod: 'period_seal_weekly',
      adEN: 'WEEK PLATE',
      adTR: 'HAFTA PLAKASI',
      mantraEN: 'SEVEN DAYS DECIDE WHAT ONE DAY GUESSED.',
      sart: {
        en: 'BE ON THE BOARD WHEN A WEEK CLOSES.',
        tr: 'BİR HAFTA KAPANIRKEN TAHTADA OL.',
      },
      kanal: 'WEEKLY dönem kapanışı',
      capalar: [
        { dosya: 'src/jobs/scheduler.ts', sembol: 'getUTCDay', rol: 'cagri' },
      ],
    },
    {
      kod: 'period_seal_monthly',
      adEN: 'MONTH PLATE',
      adTR: 'AY PLAKASI',
      mantraEN: 'A MONTH DOES NOT ASK HOW YOU FELT.',
      sart: {
        en: 'BE ON THE BOARD WHEN A MONTH CLOSES.',
        tr: 'BİR AY KAPANIRKEN TAHTADA OL.',
      },
      kanal: 'MONTHLY dönem kapanışı',
      capalar: [
        { dosya: 'src/jobs/scheduler.ts', sembol: 'getUTCDate', rol: 'cagri' },
      ],
    },
  ],
};

/* ═════════════════════════════════════════════════════════════════════════
 * ③ GILD COUNT — yaldız sayacı
 * Besleyici: relic TAKILIYKEN tamamlanan Omegatsu zinciri.
 * Eşik: GILD_THRESHOLD = 25. Kalıcı (`gildedAt` null-guard'lı, idempotent).
 * Kodun kendi cümlesi: "yaldız SATIN ALINAMAZ — yalnız kullanımla kazanılır".
 * ═════════════════════════════════════════════════════════════════════════ */
const GILD_COUNT: KanitRafi = {
  kod: 'gild_count',
  adEN: 'GILD COUNT',
  adTR: 'YALDIZ SAYACI',
  aciklamaEN: 'Twenty-five chains finished while it was on you.',
  aciklamaTR: 'Üzerindeyken tamamlanmış yirmi beş zincir.',
  mantraEN: 'IT WAS NOT BOUGHT. IT WAS WORN OUT.',
  loreEN:
    'Gilding is not applied to a relic. It is taken out of one. Twenty-five ' +
    'chains have to end while the thing is on you, which means the count ' +
    'only moves in the middle of the loop, where nobody is watching and ' +
    'nothing is being announced. That is the whole point. A shelf full of ' +
    'gild is a shelf full of ordinary days you did not skip.',
  loreTR:
    'Yaldız bir relic’e eklenmez, ondan çıkarılır. Yirmi beş zincirin, o şey ' +
    'üzerindeyken bitmesi gerekir; yani sayaç yalnızca döngünün ortasında ' +
    'ilerler — kimsenin bakmadığı ve hiçbir şeyin duyurulmadığı yerde. ' +
    'Meselenin tamamı budur. Yaldızla dolu bir raf, atlamadığın sıradan ' +
    'günlerle dolu bir raftır.',
  kanal: 'Omegatsu zinciri',
  capalar: [
    { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'GILD_THRESHOLD', rol: 'tanim' },
    { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'registerIdentityMasteryTick', rol: 'tanim' },
    { dosya: 'src/features/lfa/lfa.socket.ts', sembol: 'registerIdentityMasteryTick', rol: 'cagri' },
  ],
  esik: 25,
  esikSembolu: 'GILD_THRESHOLD',
  esikDosyasi: 'src/features/user/item/identity-mastery.service.ts',
  hedef: 15,
  hedefGerekce:
    'Yaldızlanabilir relic sayısı — 3 kimlik hattı × 5 parça (leaderboard.service.ts ' +
    'hat kod listeleri; iOS IdentitySet.codes ile birebir). Yaldız PARÇA başınadır.',
  gorselDil: 'brandGold',
  satinAlinabilir: false,
  lfaTemasi: 'okur',
  gunSayisi: 1,
  gunSayisiGerekce:
    'İlk yaldız: GILD_THRESHOLD = 25 zincir; günlük meydan okuma hedefleri ' +
    '50–100 zincir/gün (daily-challenge.config.ts targetScore: 50,60,80,70,90,100,50) ' +
    've daily-challenge.service.ts "recordActivity(\'EXECUTE\') her Omegatsu’da" ' +
    'diyor ⇒ hedefini tutturan oyuncu 25’i EN HAFİF GÜNÜN YARISINDA geçer. ' +
    'Ön koşul: takılı bir kimlik hattı relic’i.',
  bosDurumEN: 'NOT YET — EARNED IN USE.',
  bosDurumTR: 'HENÜZ DEĞİL — KULLANIMLA KAZANILIR.',
  karolar: [
    {
      kod: 'gild_count_worn_floor',
      adEN: 'THE WORN FLOOR',
      adTR: 'AŞINMIŞ ZEMİN',
      mantraEN: 'THE FLOOR REMEMBERS THE STANDING.',
      sart: {
        en: 'GILD ONE RELIC.',
        tr: 'BİR RELIC’İ YALDIZLA.',
      },
      kanal: 'Omegatsu zinciri · ilk yaldız',
      capalar: [
        { dosya: 'src/features/user/item/user.item.service.ts', sembol: 'gildedAt', rol: 'cagri' },
      ],
    },
    {
      kod: 'gild_count_bushido',
      adEN: 'BUSHIDO WEAR',
      adTR: 'BUSHIDO AŞINMASI',
      mantraEN: 'FIVE QUIET THINGS, ALL OF THEM USED.',
      sart: {
        en: 'GILD ALL FIVE BUSHIDO RELICS.',
        tr: 'BEŞ BUSHIDO RELIC’İNİN HEPSİNİ YALDIZLA.',
      },
      kanal: 'Omegatsu zinciri · BUSHIDO hattı',
      capalar: [
        { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'IDENTITY_PREFIXES', rol: 'tanim' },
      ],
    },
    {
      kod: 'gild_count_tempest',
      adEN: 'TEMPEST WEAR',
      adTR: 'TEMPEST AŞINMASI',
      mantraEN: 'NOISE IS CHEAP. REPETITION IS NOT.',
      sart: {
        en: 'GILD ALL FIVE TEMPEST RELICS.',
        tr: 'BEŞ TEMPEST RELIC’İNİN HEPSİNİ YALDIZLA.',
      },
      kanal: 'Omegatsu zinciri · TEMPEST hattı',
      capalar: [
        { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'IDENTITY_PREFIXES', rol: 'tanim' },
      ],
    },
    {
      kod: 'gild_count_tetsu',
      adEN: 'TETSU WEAR',
      adTR: 'TETSU AŞINMASI',
      mantraEN: 'IRON DOES NOT ARGUE. IT OUTLASTS.',
      sart: {
        en: 'GILD ALL FIVE TETSU RELICS.',
        tr: 'BEŞ TETSU RELIC’İNİN HEPSİNİ YALDIZLA.',
      },
      kanal: 'Omegatsu zinciri · TETSU hattı',
      capalar: [
        { dosya: 'src/features/user/item/identity-mastery.service.ts', sembol: 'IDENTITY_PREFIXES', rol: 'tanim' },
      ],
    },
  ],
};

/** Üç raf — sıra EKRAN sırasıdır (en hızlı besleyici en üstte). */
export const KANIT_RAFLARI: readonly KanitRafi[] = [GILD_COUNT, PERIOD_SEAL, FORGE_MARK] as const;

/**
 * Koleksiyonun kendi başlığı ve boş durumu.
 * Boş durum TESELLİ ETMEZ — "sakinleştirme" dili bu depoda nöbetlidir.
 */
export const KANIT_KOLEKSIYONU = {
  adEN: 'PROOF SHELVES',
  adTR: 'KANIT RAFLARI',
  mantraEN: 'NOTHING HERE IS FOR SALE. NOTHING HERE IS FREE.',
  aciklamaEN: 'Three shelves. Three different feeders. No price on any of them.',
  aciklamaTR: 'Üç raf. Üç ayrı besleyici. Hiçbirinde fiyat yok.',
  bosDurumEN: 'THREE EMPTY SHELVES. EACH ONE OPENS SOMEWHERE ELSE.',
  bosDurumTR: 'ÜÇ BOŞ RAF. HER BİRİ BAŞKA BİR YERDEN AÇILIR.',
} as const;

/**
 * SATIN ALINANIN DİLİ — bu rafların YANINDA duran ama ASLA aynı dili
 * paylaşmayan tek şey: vitrin SLOT ADEDİ (Gold ile alınır,
 * cosmetic-purchase.service.ts `purchaseShowcaseSlot`). Burada yalnız
 * DİL sözleşmesi durur; satın alma akışına DOKUNULMAZ.
 */
export const SATIN_ALINAN_DIL = {
  /** Nötr — brandGold DEĞİL. */
  gorselDil: 'notr' as GorselDil,
  /** Yıldız/mühür glifi kullanılamaz. */
  glifYasak: ['★', '✦', 'seal', 'gild'] as const,
  aciklamaTR:
    'Satın alınan = vitrin SLOT ADEDİ. Nötr mono, brandGold yok, tören yok. ' +
    'Kazanılan = zemin · plaka · iz. Aynı ekranda buluşurlar, aynı dili ASLA paylaşmazlar.',
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * HAREKET SÖZLEŞMESİ — RDL üzerinden, ölçülmemiş maliyet EKLENMEZ.
 *
 * GÖNDERİLEN (ölçülü, yeni maliyet sınıfı YOK):
 *   · Varış: RDLMotion.reveal (easeOut 0.22) + RDLMotion.staggerDelay(i).
 *   · Animasyonlu özellik SINIFI: yalnız `opacity` + `offset(y:)`.
 *     Bu, aynı ekranda ZATEN gönderilmiş şeklin kendisidir
 *     (ItemStageView `heroIn`: .opacity + .offset(y:)).
 *   · Kademe aritmetiği RDLMotion’ın kendi yazılı hesabı:
 *     stagger 0.035 × staggerCap 6 = 210 ms, panelin 0.34 s’i İÇİNDE biter
 *     ⇒ iki animasyon değil TEK jest.
 *   · Düğüm bütçesi ÜST SINIRLI ve KÜÇÜK: 3 raf başlığı + 3 + 3 + 15 = 24 düğüm,
 *     en çok 6’sı kademeli (staggerCap), düğüm başına 2 özellik.
 *   · Yeni gölge/blur/gradyan animasyonu YOK, yeni katman YOK, repeatForever YOK.
 *
 * PARK-OLCUM (eklenmedi):
 *   · Yaldızlı zeminde nefes/parıltı, mühür plakasında glow.
 *   · SEBEP: `glowShadow()` bir GÖLGE yeniden-çizimidir ve iPhone Air’de
 *     8.33 ms ana-iş-parçacığı bütçesine karşı TABAN ÖLÇÜMÜM YOK.
 *     "Muhtemelen ucuz" bu deponun yasak listesinde.
 *   · Park kalkarsa ZORUNLU: `.onDisappear { nefes = false }` +
 *     `.transaction { $0.disablesAnimations = true }` snap.
 *
 * REDUCE MOTION (dürüst hâl, boşluk DEĞİL):
 *   · RDLMotion.honest(...) travel animasyonu 0.12 s çapraz-geçişe indirir.
 *   · Kapalıyken karolar TAM OPAKLIKTA, y-kaymasız, kademesiz gelir.
 *     `n/N` sayacı, kilit şartı ve mantra AYNEN okunur — hiçbir bilgi
 *     hareketin ARKASINA saklanmaz.
 *
 * KUTLAMA: YOK — bilinçli.
 *   Kutlama tetikleri başka bir hattın elinde (çakışma listesi) VE doktrinen
 *   doğrusu da bu: PnLCelebrationOverlay DNA’sı DEĞER olayı içindir; kanıt
 *   rafı bir ödeme değil bir KAYITTIR. İzole ses = gürültü.
 *
 * LFA: tap zone’a jest EKLENMEZ. Raf LFA’nın ETRAFINDA durur.
 * ═════════════════════════════════════════════════════════════════════════ */
export const RAF_HAREKETI = {
  varisTokeni: 'RDLMotion.reveal',
  kademeTokeni: 'RDLMotion.staggerDelay',
  kademeTavani: 6,
  kademeAdimiSn: 0.035,
  kademeToplamMs: 210,
  animasyonluOzellikler: ['opacity', 'offset'] as const,
  dugumUstSiniri: 24,
  repeatForever: false,
  parkEdilen: ['zemin nefesi', 'plaka glow'] as const,
  parkSebebi:
    'glowShadow() gölge yeniden-çizimidir; 8.33 ms bütçesine karşı taban ölçümü YOK.',
  reduceMotionHali:
    'Tam opaklık · y-kayması yok · kademe yok. Sayaç, şart ve mantra aynen okunur.',
  yasakCagri: 'withAnimation(.easeInOut(duration:))',
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * UX SÖZLEŞMESİ
 *   YÜZEY   : Profil sekmesi · CODEX’in hemen ALTINDA yeni bölüm.
 *             (Vitrin SLOT satın alma akışına DOKUNULMAZ — o başka hattın elinde.)
 *   DOKUNUŞ : Profil sekmesi = 1 dokunuş ⇒ raflar görünür.
 *             Karo = 2. dokunuş ⇒ şart + mantra + kanal adı.
 *             Üçüncü dokunuş YOK; kazanılmış bir şeye üç adım uzaklık
 *             ulaşılabilirlik kusurudur (26.42 dersi).
 *   HEDEF   : Karo dokunma alanı ≥ 44×44 pt; karonun TAMAMI düğmedir.
 *   VOICEOVER: .accessibilityAddTraits(.isButton) + etiket
 *             "<karo adı>, <kilitli|kazanıldı>, <n>/<N>".
 *   BOŞ     : ZeroLaw.toTarget(N) — sıfır basmaz, HEDEF basar (codexRow emsali).
 *   DİL     : kazanılan → Color.brandGold (#FFD700) dolgu + Color.inkOnAccent yazı.
 *             satın alınan (vitrin slot adedi) → mono, .white.opacity(0.4), aksan YOK.
 *   YASAK   : geri sayım · "son şans" · "yenilenir" · fiyat · para birimi glifi · CTA.
 * ═════════════════════════════════════════════════════════════════════════ */
export const RAF_UX = {
  yuzey: 'Profil · CODEX altı',
  dokunusRafaKadar: 1,
  dokunusKaroDetayina: 2,
  hedefAlaniPt: 44,
  kazanilanDolgu: 'Color.brandGold',
  kazanilanYazi: 'Color.inkOnAccent',
  satinAlinanYazi: 'Color.white.opacity(0.4)',
  bosDurumKaynagi: 'ZeroLaw.toTarget',
  voiceOverTrait: '.isButton',
} as const;

/**
 * İNKÂR CÜMLELERİ — satış ailesinden bir kelimeyi taşımasına İZİN VERİLEN
 * tek küme, ve yalnız o kelimeyi REDDETMEK için.
 *
 * 🔴 BU LİSTE NEDEN VAR (nöbet beni bu dosyada yakaladı, 2026-09-10):
 * "satış kelimesi geçmesin" biçiminde düz bir yasak, *"NOTHING HERE IS FOR
 * SALE"* cümlesini de yasaklıyordu — yani doktrinin kendi cümlesini. Düz
 * yasağın oyuncuya maliyeti şudur: metin, söyleyebileceği en net şeyi
 * söyleyemez hâle gelir ve muğlaklığa kaçar.
 *
 * Ama muafiyet DOSYAYA değil CÜMLEYE verilir (mühür kapsamı dersi). Kural:
 * bir metin satış ailesinden bir kelime taşıyacaksa (a) BU LİSTEDE adıyla
 * duracak ve (b) içinde bir OLUMSUZLAMA işareti bulunacak. İki kapı birden.
 * Listeye "SALE TODAY" eklemek (a)'yı geçer, (b)'de düşer.
 */
export const INKAR_CUMLELERI: readonly string[] = [
  'NOTHING HERE IS FOR SALE. NOTHING HERE IS FREE.',
  'Üç raf. Üç ayrı besleyici. Hiçbirinde fiyat yok.',
  'Three shelves. Three different feeders. No price on any of them.',
  'IT WAS NOT BOUGHT. IT WAS WORN OUT.',
] as const;

/** Olumsuzlama işaretleri — inkâr cümlesinin GERÇEKTEN inkâr olduğunun sınavı. */
export const INKAR_ISARETLERI: readonly string[] = [
  'nothing', 'cannot', 'never', 'no price', 'not ',
  'yok', 'değil', 'alamaz', 'satılmaz', 'edemez', 'hiçbir',
] as const;

/** Nöbetin taradığı tüm oyuncu-görünür metinleri tek yerden verir. */
export function tumOyuncuMetinleri(): string[] {
  const parcalar: string[] = [
    KANIT_KOLEKSIYONU.adEN,
    KANIT_KOLEKSIYONU.adTR,
    KANIT_KOLEKSIYONU.mantraEN,
    KANIT_KOLEKSIYONU.aciklamaEN,
    KANIT_KOLEKSIYONU.aciklamaTR,
    KANIT_KOLEKSIYONU.bosDurumEN,
    KANIT_KOLEKSIYONU.bosDurumTR,
  ];
  for (const raf of KANIT_RAFLARI) {
    parcalar.push(
      raf.adEN, raf.adTR, raf.aciklamaEN, raf.aciklamaTR,
      raf.mantraEN, raf.loreEN, raf.loreTR, raf.bosDurumEN, raf.bosDurumTR,
    );
    for (const karo of raf.karolar) {
      parcalar.push(karo.adEN, karo.adTR, karo.mantraEN, karo.sart.en, karo.sart.tr);
    }
  }
  return parcalar;
}
