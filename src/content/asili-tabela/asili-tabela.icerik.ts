/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ASILI TABELA — THE POSTED BOARD · İÇERİK BİLDİRİMİ (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok ·
 *   LFA'ya tek satır dokunuş yok. Yalnız İÇERİK + KURAL bildirir ve
 *   `tests/icerik/asili-tabela-nobet.test.ts` tarafından okunur.
 *   Ev üslubu emsali: `src/content/kul-rafi/kul-rafi.icerik.ts`.
 *
 * İLKE — "Oran kımıldamaz."
 *   Tabela oyuncu masaya gelmeden ÖNCE asılır. Ne kademe var, ne kayma, ne
 *   zar. Kişiye özel kota dolunca satır KAPANIR ve oyuncu o günün işini
 *   BİTİRİR. Bitirilebilirlik bir kolaylık değil, kazanılanı koruyan tavandır
 *   ([[user_zorluk_gece_bekcisi]]).
 *
 * ═══ AD — NİYE BU AD, NİYE ÖTEKİLER DEĞİL ══════════════════════════════════
 * Kanonik ad **THE POSTED BOARD / ASILI TABELA**. Ölçüldü, iki depoda da
 * sıfır çakışma (`grep -rniE "posted board|asili tabela|POSTED_"` → 0).
 * Alınamayan adlar:
 *   · "THE STANDING" → `prisma model TmeStandAttempt` + `tme.service.ts`
 *     (`openStandAttempt`) TUTUYOR; ayrıca bir plan dalgasının adı.
 *   · "THE BOARD" tek başına → jenerik; ama kelime ZATEN CANLI oyuncu
 *     metnimizde: `daily-challenge.config.ts` BOSS_RUSH açıklaması
 *     *"No edge, no penalty. **The board** pays exactly what it says."*
 *     Yani bu ad ithal değil, kendi dilimizin devamı.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 🔴 BU BİLDİRİM BRIEF'TEN NEREDE AYRILIYOR — VE ÖLÇÜMÜ
 * ═══════════════════════════════════════════════════════════════════════════
 * Brief girdiyi şöyle veriyordu: *"Fazlalık = aynı item + aynı seviyede
 * biriken `quantity` yığını."* O girdi ÖLÇÜLDÜ ve TERK EDİLDİ. İki bağımsız
 * sebep, ikisi de bu depoda kanıtlı:
 *
 * ① KOPYA BAŞINA KÖKEN AYIRT EDİLEMİYOR (şema duvarı).
 *    `UserItem @@unique([userId, itemId, level])` — bir yığın TEK satırdır ve
 *    köken alanları SATIR başınadır, KOPYA başına değil. Kardeş hat aynı
 *    duvara bugün çarptı ve kendi kapısını PARK etti:
 *    `src/content/kul-rafi/kul-rafi.icerik.ts` → `UC_KAPI` `SPLIT.parkSebebi`.
 *    Aynı duvarın önünde ikinci bir kapı açmak, kardeşin kapattığı rayı
 *    yeniden açmak olurdu.
 *
 * ② BRIEF'İN ÖNERDİĞİ MİRAS KAPI BU SORUYU CEVAPLAMIYOR (kendi ölçümüm).
 *    Brief `user.item.service.ts` `origin === 'PURCHASE'` rayının miras
 *    alınmasını istiyordu. O kapı DOĞRU ama BAŞKA bir soruyu cevaplıyor:
 *    *"bu kopya NAKİT rayında mı geldi"*. Tezgâhın sorusu farklı:
 *    *"oyuncu bunu KAZANDI mı"*. `src/features/user/item/kazanim.ts` başlığı
 *    bunu zaten yazıyor: **iki kafes ZIT YÖNLERDEDİR.**
 *    Ölçüm: `matching.engine.ts` alıcı satırını
 *      `origin: 'EARNED', acquisition: 'PURCHASED_GOLD'`
 *    ile yazıyor. Yani Gold'la satın alınmış bir parça `origin === 'EARNED'`
 *    kapısından SERBESTÇE geçer. Gold gerçek parayla alınabildiğine göre
 *    (`CONSUMABLE` IAP: 1.000/7.500/25.000) brief'in (c) maddesi TEK BAŞINA
 *    o kapıyla kurulamaz.
 *    Ve `acquisition` eklemek de yetmez: `matching.engine.ts`in `update` dalı
 *    yalnız `quantity: { increment }` yazar — zaten `EARNED_DROP` olan bir
 *    satıra satın alınmış kopyalar İZ BIRAKMADAN karışır. Kusur BİRİM
 *    başınadır, satır başına konan hiçbir bayrak onu yakalayamaz
 *    ([[feedback_idempotency_kapsami]]: anahtar SATIR başınayken korunması
 *    gereken şey BİRİM başınaysa, "güvenli" kod iki kez öder).
 *
 * ⇒ HÜKÜM: item fazlalığı bu tezgâhın girdisi OLAMAZ. Ama tezgâhın İLKESİ
 *   (ilan edilmiş sabit oran + kişiye özel kota + bitirilebilirlik) bloklu
 *   DEĞİLDİR — yalnız girdisi değişir.
 *
 * ═══════════════════════════════════════════════════════════════════════════
 * 🟢 SEÇİLEN GİRDİ: GÜNÜN HEDEFİNİ AŞAN ZİNCİR — "FAZLA SAYIM"
 * ═══════════════════════════════════════════════════════════════════════════
 * Bu girdi YAPISAL OLARAK satın alınamaz. Bir kural değil, bir imkânsızlık:
 *   · Zincir yalnız LFA vuruşundan doğar (`lfa.socket.ts` `isOmegatsuTriggered`
 *     → `recordActivity(userId, 'EXECUTE', peakApsValue)`), zincirin ALT SINIRI
 *     Omegatsu fazının kendisidir: 3,7 sn (`daily-challenge.config.ts` ölçümü).
 *   · Hiçbir paket, eşya, abonelik ya da Gold bir zinciri KISALTMAZ. LFA
 *     mekaniği DONUK; üstelik `daily-challenge.config.ts`in kendi ölçümü yedi
 *     modifier'ın motorda HİÇ okunmadığını yazıyor — yani "hızlandırıcı"
 *     kavramının bu oyunda kod karşılığı YOK.
 *   · Girdi bir EŞYA DEĞİL bir SAYAÇ olduğu için nakit girişinin ŞEKLİ bile
 *     yoktur. Brief'in (c) maddesi burada bir kurala değil bir mimariye
 *     dayanır — kural drift eder, mimari etmez.
 *
 * ═══ FAZLALIK GERÇEKTEN ÇÖPE GİDİYOR MU — EVET, ÖLÇÜLDÜ ════════════════════
 *   · `mission.progress.service.ts` `computeDailyStreakP1xReward` YALNIZ
 *     `isFirstChainOfDay` iken ödüyor. Günün İKİNCİ zincirinden itibaren
 *     P1X ödemesi **0**.
 *   · `daily-challenge.service.ts` günde TEK talep (`redisClient.set(key,'1',
 *     { NX })`). Hedef 50–100 zincir; hedefin üstündeki her zincir kesenin
 *     üstüne HİÇBİR ŞEY koymuyor.
 *   ⇒ 300 zincir yapan oyuncu ile 100 zincir yapan oyuncu bugün AYNI parayı
 *     alıyor. Tabelanın kapattığı boşluk budur.
 *
 * ═══ SAYAÇ DÜŞÜRÜLMEZ — KARDEŞ HAT ÇAKIŞMASI ÖNLENDİ ═══════════════════════
 * `src/features/sefer/sefer.icerik.ts` (SEFER HATTI, aynı gün) `dailyChainCount`
 * değerini bir EŞİK olarak okuyor (`zincirHedefi: 50 · 150 · 400`). Tabela o
 * sayacı ASLA azaltmaz — yalnız OKUR ve kendi kota satırını yürütür. Sayacı
 * tüketmek Sefer'in eşiklerini sessizce kırardı. Nöbet YASA-9 bunu çiviler.
 */

// ⚠ KASITLI BAĞ (kopya DEĞİL): kazanım kanalı sözlüğü, görsel dil token'ları
//   ve yasak sözlükler bu depoda TEK yerde yaşar. İkinci bir kopya açmak
//   "aynı gerçeğin iki defteri" demektir ve bir gün ayrışır
//   ([[feedback_mutasyon_yesil_kalirsa]]: kural İKİ YERDE ise mutasyon yeşil
//   kalır). Kaynak: kül rafı bildirimi.
export {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  YASAK_ACILIYET,
  YASAK_ZAR,
  YASAK_SAKINLESTIRME,
} from '../kul-rafi/kul-rafi.icerik';

import type { KazanimKanali, GorselDil } from '../kul-rafi/kul-rafi.icerik';

export type { KazanimKanali, GorselDil };

// ═══════════════════════════════════════════════════════════════════════════
// 0. KİMLİK — TEK GERÇEK, İKİ AD (2026-09-11 doğrulama turu)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Üretim hattı bu kalemi `sabit-tabela-tezgahi` adıyla açtı (I1 çaprazı,
 * "USTANIN TEZGÂHI" hükmü); dosya `asili-tabela` adıyla doğdu (ad gerekçesi
 * başlıkta). Plan defteri (`selam-vast-kay.md`) ilk adı, ağaç ikincisini
 * taşıyordu ve ikisini bağlayan makine-okur tek satır YOKTU — aynı gerçeğin
 * iki adı bir gün ayrışır. Bu sabit o bağdır; nöbet YASA-11 onu sınar
 * (`grep -r sabit-tabela-tezgahi src/` artık bu dosyayı bulur).
 *
 * 2026-09-11 doğrulaması ayrıca brief'in girdi reddini YENİDEN ÖLÇTÜ ve
 * ayakta buldu: `matching.engine.ts` alıcı satırı `origin: 'EARNED',
 * acquisition: 'PURCHASED_GOLD'` (kod, yorum değil) · `vendor-liquidity.config.ts`
 * `GOLD_PRICES` tier havuzunun relic'lerini satıyor (OMEGATSU_MASTER 90 ·
 * FIRE_MASTER 35 · APS_MASTER 55 …) · Gold IAP (`packdefinition.seed.json`
 * `gold: 5000`). Nakit → Gold → relic kopyası → `origin === 'EARNED'` kapısı
 * GEÇER. Relic yığını girdisi bu yüzden bu dosyada YOKTUR (YASA-4) ve
 * mutasyon M5 tam o girdiyi deneyip nöbetin ısırdığını gösterir.
 */
export const KIMLIK = {
  uretimAdi: 'sabit-tabela-tezgahi',
  icAd: 'asili-tabela',
  adEN: 'THE POSTED BOARD',
  adTR: 'ASILI TABELA',
  dogum: '2026-09-10',
  dogrulama: '2026-09-11',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 1. KANAL KANITI — sembolle çapalı (satır kayar, sembol kalır)
// ═══════════════════════════════════════════════════════════════════════════

export interface KanalKaniti {
  kanal: KazanimKanali;
  /** Kanalın yaşadığı dosya (repo köküne göre). */
  dosya: string;
  /** Tanımın sembolü — nöbet bunun TANIM olarak var olduğunu sınar. */
  tanimSembolu: string;
  /** Çağrı yüzeyi — nöbet en az bir ÇAĞRI olduğunu sınar (varlık ≠ rol). */
  cagriDosyasi: string;
  cagriKalibi: string;
  /** Bayrak arkasında mı — `null` = bayraksız (doğrudan açık). */
  bayrak: string | null;
}

/**
 * ÜÇ KANIT, üçü de CANLI ve BAYRAKSIZ. Hiçbiri karanlık bir kanala
 * yaslanmıyor — QUESTS_ENABLED · SEASON_ENABLED · EVENTS rotasyonu ·
 * FIGHTARENA_ENABLED bu hattın hiçbir yerinde geçmez.
 */
export const KANAL_KANITLARI: readonly KanalKaniti[] = [
  {
    // Zincirin kendisi: fazlalığın DOĞDUĞU yer.
    kanal: 'ZINCIR',
    dosya: 'src/features/mission/mission.progress.service.ts',
    tanimSembolu: 'recordActivity',
    cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
    cagriKalibi: "recordActivity(userId, 'EXECUTE'",
    bayrak: null,
  },
  {
    // Dönem mandalı: hangi güne ait olduğunu söyleyen canlı sayaç.
    kanal: 'ZINCIR',
    dosya: 'src/features/daily-challenge/daily-challenge.service.ts',
    tanimSembolu: 'bugunkuZincir',
    cagriDosyasi: 'src/app.ts',
    cagriKalibi: "app.use('/daily-challenge', dailyChallengeRouter)",
    bayrak: null,
  },
  {
    // Ödemenin ölçüsü: tabelanın kestiği rakamın CANLI çıpası.
    kanal: 'STREAK',
    dosya: 'src/features/mission/mission.progress.service.ts',
    tanimSembolu: 'computeDailyStreakP1xReward',
    cagriDosyasi: 'src/features/mission/mission.progress.service.ts',
    cagriKalibi: 'computeDailyStreakP1xReward(newStreak)',
    bayrak: null,
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 2. ÖDEME ÖLÇÜSÜ — YENİ SABİT YOK, CANLI ÇIPA VAR
// ═══════════════════════════════════════════════════════════════════════════

/**
 * 🔴 TABELA HİÇBİR YENİ EKONOMİ SABİTİ DOĞURMAZ.
 *
 * Bir take'in kesesi, oyunun BUGÜN ödediği rakamın KATIDIR:
 *   `computeDailyStreakP1xReward(streak)` = `streak × DAILY_STREAK_P1X_PER_DAY`
 *   (`mission.progress.service.ts`, `DAILY_STREAK_P1X_PER_DAY = 1000`)
 * Yani "birim kese" = günün İLK zincirinin ödediği şeyin ta kendisi.
 *
 * ⚠ NİYE BİR SAYI UYDURMADIM: P1X'in gerçek arz ölçeği bu hatta ÖLÇÜLEMEZ.
 *   Ölçülebilen üç musluk şunlar ve aralarında üç mertebe fark var —
 *     pasif  `tycoon.service.ts` P1X_PER_HOUR = 1.500.000 (tavan 12 saat)
 *     streak `DAILY_STREAK_P1X_PER_DAY` = 1.000 × seri, günde BİR kez
 *     meydan `DAILY_REWARD_BASE_P1X` = 100 × çarpan(0,5–1,5), günde BİR kez
 *   Bu tabloya bakıp yeni bir mutlak sayı yazmak, ölçmediğim bir maliyeti
 *   "muhtemelen doğru" diye eklemek olurdu. Bunun yerine tabela mutlak sayı
 *   DEĞİL, canlı çıpanın KATINI ilan eder. Böylece ekonominin ölçeği bir gün
 *   düzeltilirse tabela KENDİLİĞİNDEN hizalanır ve iki defter ayrışmaz.
 */
export const KESE_CIPASI = {
  /** Çıpanın yaşadığı dosya — nöbet sembolü orada TANIM olarak arar. */
  dosya: 'src/features/mission/mission.progress.service.ts',
  sembol: 'computeDailyStreakP1xReward',
  /** Tabelanın ödediği para birimi. */
  birim: 'P1X' as const,
  /** Mutlak sayı YASAK — `null` kalmalı (nöbet YASA-2b). */
  mutlakKese: null as number | null,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 3. TABELA — İKİ SATIR, İLAN EDİLMİŞ, SABİT, ZARSIZ
// ═══════════════════════════════════════════════════════════════════════════

export type SatirDurumu = 'ACIK' | 'KAPALI';

export interface TabelaSatiri {
  kod: string;
  /** Oyuncuya görünen ad — EN kanonik. */
  ad: string;
  adTR: string;

  /** Bir take'in istediği FAZLA zincir (günün hedefinin ÜSTÜNDEKİ zincir). */
  fazlaZincir: number;
  /**
   * Bir take'in ödediği kese, `KESE_CIPASI` cinsinden KAT.
   * Mutlak P1X DEĞİL — gerekçe `KESE_CIPASI` başlığında.
   */
  keseKati: number;
  /** Kişiye özel, DÖNEM başına tavan. */
  kota: number;

  /**
   * Kota GENİŞLETİLEBİLİR Mİ — her zaman `null`. Bir kod yazıldığı an kota
   * satılabilir olur ve iki hüküm birden ihlal edilir: "zorluk satılamaz" +
   * "erteleme kolaylığı satılamaz". Nöbet YASA-3 bunu sınar.
   */
  kotaGenisletmeKodu: null;

  durum: SatirDurumu;
  /** KAPALI ise SEBEP zorunlu — kapalı bir satır sessiz kalamaz. */
  kapaliSebebiEn: string | null;
  kapaliSebebiTr: string | null;

  /** Satırın tabela metni — oyuncu masaya gelmeden ÖNCE okur. */
  tabelaEn: string;
  tabelaTr: string;

  kanal: KazanimKanali;
  token: string;
}

/**
 * ⚖ KALİBRASYON — ÖLÇÜLEBİLENİ YAZDIM, ÖLÇEMEDİĞİMİ PARK ETTİM.
 *
 * Ölçülebilen (repoda yazılı): zincirin alt sınırı **3,7 sn**
 * (`daily-challenge.config.ts`). Buradan:
 *   · KISA SAYIM  60 fazla zincir  ≈ 3,7 dakika kesintisiz ek oyun
 *   · UZUN SAYIM 240 fazla zincir  ≈ 14,8 dakika kesintisiz ek oyun
 *   · Günün tamamı (3 kısa + 1 uzun) = 420 fazla zincir ≈ **25,9 dakika**
 *     ve bunun ÜSTÜNE günün hedefi (50–100 zincir ≈ 3–6 dk) gelir.
 *     ⇒ tabelanın tamamı ~30 dakikalık odaklı bir günde BİTİRİLEBİLİR.
 * Günlük tavan: 3×1 + 1×5 = **8 birim kese**, yani bugünkü streak ödülünün
 * sekiz katı. Bu bir mertebe patlaması DEĞİL, canlı bir musluğun sınırlı
 * katıdır — ve tavan yazılıdır.
 *
 * 🔴 PARK-OLCUM: bu üç sayının (60 · 240 · kota) gerçek oyuncuya nasıl
 *    düştüğü BUGÜN ÖLÇÜLEMEZ. `dailyChainCount` dağılımı prod'da yok;
 *    `daily-challenge.config.ts`in kendi notu da aynısını söylüyor
 *    (*"Gerçek kalibrasyon verisi ilk kohortla gelir"*). İlk kohortta bu üç
 *    sayı YENİDEN BAKILIR. Sayı UYDURULMADI: türetildiği tek ölçü 3,7 sn.
 *
 * ⚠ UZUN SATIRIN PRİMİ — TEK PRİM, VE SATILAMAZ:
 *    kısa satır zincir başına 1/60 = 0,01667 birim kese
 *    uzun satır zincir başına 5/240 = 0,02083 birim kese  ⇒ **+%25**
 *    Prim SABIRA ödenir. Bu oyunda parayla alınabilen bir prim yoktur ve
 *    tabela bunu oyuncuya AÇIKÇA yazar (bkz. `METINLER` → `prim-cumlesi`).
 */
export const TABELA: readonly TabelaSatiri[] = [
  {
    kod: 'KISA_SAYIM',
    ad: 'THE SHORT COUNT',
    adTR: 'KISA SAYIM',
    fazlaZincir: 60,
    keseKati: 1,
    kota: 3,
    kotaGenisletmeKodu: null,
    durum: 'ACIK',
    kapaliSebebiEn: null,
    kapaliSebebiTr: null,
    tabelaEn: '60 chains past today\'s target → one day\'s streak purse. Three times a day.',
    tabelaTr: 'Günün hedefini aşan 60 zincir → bir günlük Streak kesesi. Günde üç kez.',
    kanal: 'ZINCIR',
    token: 'brandMuted',
  },
  {
    kod: 'UZUN_SAYIM',
    ad: 'THE LONG COUNT',
    adTR: 'UZUN SAYIM',
    fazlaZincir: 240,
    keseKati: 5,
    kota: 1,
    kotaGenisletmeKodu: null,
    durum: 'KAPALI',
    // 🔴 BRIEF'İN "KAPALI-VE-SEBEBİ-YAZILI" HÜKMÜ: ikinci raf boş bir ekran
    //    olarak doğmaz. Kapı bir TAKVİM değil bir KANITTIR — para da, bekleme
    //    de açmaz; yalnız günün hedefini bir kez bitirmek açar.
    kapaliSebebiEn:
      'This line opens the first day you finish the day\'s target. It is not a ' +
      'timer and there is nothing to buy that opens it.',
    kapaliSebebiTr:
      'Bu satır, günün hedefini ilk kez bitirdiğin gün açılır. Bir sayaç ' +
      'değildir ve onu açan satın alınabilir hiçbir şey yoktur.',
    tabelaEn: '240 chains past today\'s target → five days\' streak purse. Once a day.',
    tabelaTr: 'Günün hedefini aşan 240 zincir → beş günlük Streak kesesi. Günde bir kez.',
    kanal: 'ZINCIR',
    token: 'brandMuted',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 4. DÖNEM MANDALI — CANLI DESEN KOPYALANIR, YENİSİ İCAT EDİLMEZ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Kota UTC gününe bağlıdır ve deseni İCAT EDİLMEZ: quest motorunun kanıtlı
 * üçlü kilidi kopyalanır — `UserQuestAssignment @@unique([userId, questId,
 * dayKeyUtc])`. Aynı şekil: `(userId, satirKodu, dayKeyUtc)`.
 * Sunucu-UTC sınırı, saat dilimi kaydırmasını imkânsız kılar.
 */
export const DONEM = {
  /** Dönem anahtarı — quest motorunun alan adı birebir. */
  anahtar: 'dayKeyUtc',
  /** Sıfırlanma cümlesi: bir GERÇEK, bir baskı aracı değil. */
  sifirlanmaEn: 'Lines reset at 00:00 UTC.',
  sifirlanmaTr: 'Satırlar 00:00 UTC\'de sıfırlanır.',
  /** Geri sayım gösterilir mi — ASLA. Nöbet YASA-6. */
  geriSayimGosterilir: false,
  /** Kaçan dönem telafi edilebilir mi — HAYIR; erteleme kolaylığı satılamaz. */
  telafiEdilir: false,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 5. ÜÇ ÇİVİ — girdi · kota · çıktı
// ═══════════════════════════════════════════════════════════════════════════

export const CIVILER = {
  /**
   * ÇİVİ-1 · GİRDİ SATIN ALINAMAZ — bir kural değil bir MİMARİ.
   * Girdi bir eşya değil bir sayaçtır; nakit girişinin ŞEKLİ yoktur.
   * `girdiKodu` bir itemCode alırsa o an bir aklama rayı doğar.
   */
  girdiKodu: null as string | null,
  girdiSayaci: 'UserMissionProgress.dailyChainCount',

  /**
   * ÇİVİ-2 · KOTA GENİŞLETİLEMEZ. Kota dönem başına sabittir ve tabelada
   * YAZILIDIR. Genişletme satılırsa "zorluk satılamaz" + "erteleme kolaylığı
   * satılamaz" hükümlerinin İKİSİ birden ihlal olur.
   */
  kotaSatilir: false,
  kotaGenisletmeKodu: null as string | null,

  /**
   * ÇİVİ-3 · ÇIKTI QUANTUM REFORGE SARFI DEĞİLDİR.
   * Yasak küme ELLE YAZILMAZ — canlı kaynaktan okunur
   * (`lfa.drop.ts` `BASIC_CONSUMABLE_CODES`). Elle yazılan ikinci bir liste
   * bir gün ayrışır ve nöbet yeşil kalır.
   * Sebep: `refinement.service.ts` `BOOST_CHANCE_PER_SCROLL` ·
   * `MAX_BOOST_SCROLLS` · `EQUAL_LEVEL_BONUS` sabitleri gizlilik
   * politikasında + Apple inceleme notunda + dört oyuncu metninde YAZILI
   * *"%100 garantili"* beyanının aritmetiğidir. Scroll arzını bir tezgâha
   * bağlamak YAYINLANMIŞ bir uyum taahhüdünün ekonomisine dokunmaktır.
   */
  ciktiBirimi: 'P1X' as const,
  ciktiItemKodu: null as string | null,
  yasakCiktiKaynagi: 'src/features/lfa/lfa.drop.ts#BASIC_CONSUMABLE_CODES',

  /** Ters yön (satın alma → tabela girdisi) var mı — arbitraj rayı. */
  tersYon: false,

  /** Tabela sıralamaya/skora dokunur mu — HAYIR. `scoreBN += 1n` ham vuruştur. */
  skoraDokunur: false,

  /** Tabela `dailyChainCount` sayacını DÜŞÜRÜR MÜ — HAYIR (Sefer çakışması). */
  sayaciDusurur: false,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 6. REFERANSTAN ALINMAYANLAR — her biri gerekçesiyle
// ═══════════════════════════════════════════════════════════════════════════

export interface Alinmayan {
  kalem: string;
  sebep: string;
}

export const KOPYALANMAYANLAR: readonly Alinmayan[] = [
  {
    kalem: 'Sekme başına geri sayım tiyatrosu ("Event Ends: 05:44:58")',
    sebep:
      'Sahte aciliyet anayasada yasak. Pencere bir GERÇEK olarak yazılır ' +
      '("Lines reset at 00:00 UTC"), bir baskı aracı olarak değil.',
  },
  {
    kalem: 'Ters yön takas (sandık ver → kristal al)',
    sebep: 'Kapalı-kutu ekonomisini besler; loot box/gacha yasağının komşusu.',
  },
  {
    kalem: 'Tezgâhın girdisine gerçek para kolu (Comeback Pack emsali)',
    sebep:
      'Emek rafını nakit→para aklama rayına çevirirdi. Bizde bu bir kural ' +
      'değil bir imkânsızlık: girdi bir eşya değil bir SAYAÇ.',
  },
  {
    kalem: 'Çadır/şehir/onur adları ve ikonografi',
    sebep:
      'Referansın IP\'si ASLA alınmaz. Kendi evrenimizin dili: odak · sabır · ' +
      'zincir · eşik · döngünün ortası.',
  },
  {
    kalem: 'Kademeli/artan fiyat merdiveni (aldıkça pahalanan raf)',
    sebep:
      'Kımıldayan bir oran ilan edilmiş oran değildir. Kervan rafı merdiven ' +
      'kullanıyor (`vendor-liquidity.config.ts` DEPTH [3×1.00, 4×1.06, ' +
      '5×1.15]) ve defter kayma uyguluyor; tabelanın TÜM anlamı bunun ' +
      'olmamasıdır.',
  },
  {
    kalem: 'Aynı ekranda "istersen satın da alabilirsin" çapraz satışı',
    sebep:
      'Kazanılan ile satın alınan aynı yüzeyde aynı dili konuşamaz. Bu ' +
      'yüzeyde satın alma çağrısı YOKTUR (nöbet YASA-8).',
  },
  {
    kalem: 'Global raf yarışı (hızlı olan alır, geç kalan boş rafa bakar)',
    sebep:
      'Kota KİŞİYE aittir, DÜNYAYA değil. Bugünkü kervan rafı tersini ' +
      'yapıyor (`remainingQty` global); tabela o yarışı taşımaz.',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 7. HAREKET — TABELA KIMILDAMAZ (efekt PARK-OLCUM)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * 🔴 TASARIM KARARI: TABELA STATİK DOĞAR.
 * İçeriğin tezi *"oran kımıldamaz"*. Kımıldayan bir tabela, sözünü hareketle
 * yalanlar. Bu yüzden varsayılan hâl ANİMASYONSUZDUR ve bu bir eksik değil
 * bir hükümdür.
 *
 * Tek aday efekt: take onayında sayacın 0/3 → 1/3 geçişi.
 * 🔴 PARK-OLCUM — 2026-09-11 DOĞRULAMASINDA SEBEP GÜNCELLENDİ, KARAR DEĞİL.
 *    İlk yazım (2026-09-10) "kare bütçesi ÖLÇÜLEMEDİ, iOS ana iş parçacığı
 *    izi yok" diyordu. O cümle ARTIK YANLIŞ: iOS tabanı ÖLÇÜLDÜ ve KIRMIZI
 *    (`CryptoHighwayIOS/karne/perf-taban-2026-08-22/OLCUM.md`, build 360,
 *    iPhone Air, 69 örnek: min 107 fps · hitch ORT medyan 14,5 ms/s; kapı
 *    min ≥110 ∧ hitch ≤5 ms/s → ✗). "Ölçmedim" ile "ölçtüm, kırmızı" aynı
 *    şekle sahip olamaz; ikincisi SAYISINI yazar (nöbet YASA-11). Kırmızı
 *    tabana yeni maliyet EKLENMEZ. Açılış yolu planın BLOK B'si: önce/sonra
 *    HUD, aynı sahne; `min` düşer ya da `H` > 5 ms/s ise geri parka.
 *    Efekt bir `state` geçişidir (renk/sayı, travel=false, 140 ms, tek atış,
 *    yeni çizim katmanı 0) — ama "0 yeni katman" bir maliyetin YOKLUĞU değil
 *    ÖLÇÜLMEMİŞ bir maliyettir.
 *    ⇒ Efekt PARK. İçerik ve UX tam; sevk edilen hâl Reduce Motion hâlidir.
 */
export const HAREKET = {
  varsayilanHal: 'STATIK' as const,

  /** Park edilen tek efekt. */
  parkEdilenEfekt: 'take onayında kota sayacının artışı (0/3 → 1/3)',
  parkSebebi:
    'iOS taban ölçümü VAR ve KIRMIZI — build 360: min 107 fps · hitch ORT 14,5 ms/s ' +
    '(kapı min ≥110 ∧ hitch ≤5 ms/s). Kırmızı tabana ölçülmemiş maliyet EKLENMEZ; ' +
    'BLOK B önce/sonra HUD örneğiyle açılır.',
  /** Ölçümün yaşadığı yer — sayı bir hikâye değil, dosyadır. */
  tabanOlcumu:
    'CryptoHighwayIOS/karne/perf-taban-2026-08-22/OLCUM.md · build 360 · iPhone Air · ' +
    '69 örnek · min 107 fps · hitch ORT medyan 14,5 ms/s (p90 17,0 · max 19,8)',
  /** Parktan çıkış şartı — plan BLOK B, tek cümle. */
  acilisKosulu:
    'Önce/sonra HUD, aynı sahne (Activity › Daily Challenge); min düşer ya da ' +
    'H > 5 ms/s ise geri parka. Tek atış · repeatForever yok · ekran başına bir akici.',

  /** Efekt bir gün açılırsa TEK izinli yol. Doğrudan `withAnimation` YASAK. */
  izinliYol: 'RDLMotion.honest(RDLMotion.state, travel: false)',
  /** RDL token'ı: `state` = renk/opaklık/sayı durumu, 140 ms (RDLMotion.swift). */
  rdlToken: 'state' as const,
  /** ms iddiası YOK — bu efekt için önce/sonra HUD örneği alınmadı. */
  kareButcesiMs: null as number | null,
  yeniKatman: 0,
  yasakYol: 'withAnimation(.easeInOut(duration:))',
  yasakYolSebebi: 'Reduce Motion kapısını atlar; bu depoda o kaçak 8 yerde bulundu.',

  /**
   * Reduce Motion hâli = VARSAYILAN hâl. Boşluk DEĞİL, dürüst bir hâl:
   * sayaç anında değişir, brandGold kanıt işareti satırda ZATEN yerindedir,
   * TAKE denetimi düz bir "TAKEN 1 OF 3" etiketine döner.
   */
  reduceMotionHali:
    'Sayaç anında değişir; brandGold kanıt işareti yerinde; TAKE denetimi ' +
    'düz "TAKEN 1 OF 3" etiketine döner. Hiçbir bilgi kaybolmaz.',

  /** `repeatForever` kullanılmaz ⇒ süresiz döngü yok, durdurulacak şey yok. */
  repeatForeverKullanilir: false,
  yasamDongusu:
    'Tek atımlık geçiş; başlangıç take onayı, bitiş aynı karede. Süresiz ' +
    'döngü olmadığı için onDisappear ile durdurulacak animasyon YOK. Efekt ' +
    'açılırsa disablesAnimations altında snap eder.',

  /**
   * Kutlama YOK — ve bu bir unutma değil bir karar.
   * Take rutin, ilan edilmiş bir işlemdir; bir başarı değildir. İzole bir
   * kutlama bu yüzeyde gürültü olurdu. Bir gün kutlama gerekirse achievement
   * host'a bağlanır, kendi sesini kurmaz.
   */
  kutlamaVar: false,
  kutlamaSebebi:
    'Take bir başarı değil rutin bir işlem; izole kutlama gürültüdür. ' +
    'Gerekirse achievement host\'a bağlanır (PnLCelebrationOverlay grameri).',
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 8. UX — YÜZEY · DOKUNUŞ · ERİŞİLEBİLİRLİK
// ═══════════════════════════════════════════════════════════════════════════

export const UX = {
  /**
   * Tabela, girdisinin sayacıyla AYNI ekranda durur. Sayacı bir yerde
   * gösterip tabelayı başka yerde asmak, oyuncuya iki defter okutur.
   */
  yuzey: 'Activity › Daily Challenge › The Posted Board',
  yuzeyKaniti:
    'iOS ActivityView.swift:436 → View/Main/DailyChallenge/DailyChallengeView; ' +
    'sunucu ucu app.ts app.use(\'/daily-challenge\', dailyChallengeRouter) — bayraksız.',

  /** Activity sekmesi (1) → Daily Challenge (2) → tabela görünür. */
  dokunusSayisi: 2,
  /** TAKE üçüncü dokunuştur; onay ekranı YOK (geri alınamaz bir şey yapmıyor). */
  takeDokunusu: 3,

  /** Hedef alanı — RDL tabanı. */
  minHedefAlaniPt: 44,
  satirYuksekligiPt: 56,

  /** Tap jesti VoiceOver'a DÜĞME der. */
  voiceOverRolu: 'button',
  voiceOverEtiketi:
    'Tabela satırı: {ad}. {tabelaMetni}. Bu dönem alınan: {alinan} / {kota}.',
  voiceOverKapaliEtiketi: 'Tabela satırı: {ad}. Kapalı. {kapaliSebebi}',

  /**
   * Görsel dil ayrımı — anayasa: kazanılan ile satın alınan AYNI dili
   * konuşmaz. Bu yüzeyde SATIN ALINAN HİÇBİR ŞEY YOK, dolayısıyla nötr
   * token yalnız BİLGİ için kullanılır (oran metni), kanıt için değil.
   */
  kanitTokeni: 'brandGold',
  bilgiTokeni: 'brandMuted',
  kanitTasiyanUnsurlar: ['alinan-sayaci', 'bitmis-satir-isareti'],
  bilgiTasiyanUnsurlar: ['tabela-orani', 'kapali-sebebi', 'sifirlanma-cumlesi'],

  /** Bu yüzeyde satın alma çağrısı VAR MI — HAYIR (nöbet YASA-8). */
  satinAlmaCagrisiVar: false,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 9. OYUNCU METİNLERİ — EN kanonik, TR paritesi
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
  /** Bu parçanın düştüğü yüzey. */
  yuzey: string;
}

export const METINLER: readonly IcerikParcasi[] = [
  {
    kimlik: 'baslik',
    enMetin: 'THE POSTED BOARD',
    trMetin: 'ASILI TABELA',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Activity › Daily Challenge › The Posted Board',
  },
  {
    kimlik: 'tanim',
    enMetin:
      'The day\'s target ends the work. This board is for what you did after.',
    trMetin:
      'Günün hedefi işi bitirir. Bu tabela, ondan sonra yaptıkların içindir.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Activity › Daily Challenge › The Posted Board',
  },
  {
    kimlik: 'oran-cumlesi',
    enMetin:
      'Every rate on this board is posted before you play and does not move. ' +
      'It is the same for you as it is for everyone, on your first day and on ' +
      'your thousandth.',
    trMetin:
      'Bu tabeladaki her oran sen oynamadan önce asılır ve kımıldamaz. Senin ' +
      'için de herkes için de aynıdır; ilk gününde de bininci gününde de.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandMuted',
    yuzey: 'Activity › Daily Challenge › The Posted Board › info',
  },
  {
    kimlik: 'prim-cumlesi',
    enMetin:
      'The long line pays a quarter more per chain than the short one. That ' +
      'is the only premium in this game, and it is paid for staying, not for ' +
      'spending.',
    trMetin:
      'Uzun satır, kısa satırdan zincir başına çeyrek kadar fazla öder. Bu ' +
      'oyundaki tek prim odur ve harcamaya değil KALMAYA ödenir.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandMuted',
    yuzey: 'Activity › Daily Challenge › The Posted Board › info',
  },
  {
    kimlik: 'girdi-cumlesi',
    enMetin:
      'The board only counts chains you made past today\'s target. Nothing ' +
      'you own and nothing you buy shortens a chain.',
    trMetin:
      'Tabela yalnız günün hedefini aştıktan sonra yaptığın zincirleri sayar. ' +
      'Sahip olduğun hiçbir şey ve satın aldığın hiçbir şey bir zinciri ' +
      'kısaltmaz.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandMuted',
    yuzey: 'Activity › Daily Challenge › The Posted Board › info',
  },
  {
    kimlik: 'bos-durum',
    enMetin:
      'YOU HAVE NOT PASSED TODAY\'S TARGET YET. The board starts counting on ' +
      'the chain after it. There is nothing here to open early.',
    trMetin:
      'GÜNÜN HEDEFİNİ HENÜZ AŞMADIN. Tabela, hedeften sonraki zincirden ' +
      'itibaren saymaya başlar. Burada erken açılacak hiçbir şey yok.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Activity › Daily Challenge › The Posted Board (empty)',
  },
  {
    kimlik: 'kota-dolu',
    enMetin:
      'TODAY\'S BOARD IS FINISHED. You took everything it had. Lines reset at ' +
      '00:00 UTC.',
    trMetin:
      'BUGÜNÜN TABELASI BİTTİ. Verebileceği her şeyi aldın. Satırlar 00:00 ' +
      'UTC\'de sıfırlanır.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Activity › Daily Challenge › The Posted Board (quota met)',
  },
  {
    kimlik: 'kapali-satir',
    enMetin:
      'THE LONG COUNT IS CLOSED. It opens the first day you finish the day\'s ' +
      'target. It is not a timer and there is nothing to buy that opens it.',
    trMetin:
      'UZUN SAYIM KAPALI. Günün hedefini ilk kez bitirdiğin gün açılır. Bir ' +
      'sayaç değildir ve onu açan satın alınabilir hiçbir şey yoktur.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandMuted',
    yuzey: 'Activity › Daily Challenge › The Posted Board › Long Count (closed)',
  },
  {
    kimlik: 'siralama-cumlesi',
    enMetin:
      'Nothing on this board touches your rank. The ladder counts what your ' +
      'hands did; the board pays for what you did after it stopped counting.',
    trMetin:
      'Bu tabeladaki hiçbir şey sıralamana dokunmaz. Merdiven ellerinin ne ' +
      'yaptığını sayar; tabela, o saymayı bıraktıktan sonra yaptığını öder.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandMuted',
    yuzey: 'Activity › Daily Challenge › The Posted Board › info',
  },
  {
    kimlik: 'lore',
    enMetin:
      'A board is a promise made before it can be tested. It is written when ' +
      'the writer has nothing to gain from you yet, and it does not change ' +
      'when you arrive tired, or late, or with more than anyone expected. ' +
      'Most of what a day gives you happens after the target is met, in the ' +
      'part nobody is counting: the middle of the loop, where the reason to ' +
      'keep going has to come from inside the room. The board was hung ' +
      'there. It does not know your name and it will not learn it. It ' +
      'knows one thing, which is how far past the line you went, and it pays ' +
      'the same for that today as it did yesterday.',
    trMetin:
      'Tabela, sınanmadan önce verilmiş bir sözdür. Yazanın senden henüz ' +
      'kazanacak bir şeyi yokken yazılır ve yorgun geldiğinde, geç ' +
      'geldiğinde ya da kimsenin beklemediği kadar çok getirdiğinde ' +
      'değişmez. Bir günün sana verdiğinin çoğu, hedef tutturulduktan sonra, ' +
      'kimsenin saymadığı yerde olur: döngünün ortasında, devam etme ' +
      'sebebinin odanın içinden gelmek zorunda olduğu yerde. Tabela oraya ' +
      'asıldı. Adını bilmez ve öğrenmeyecek. Tek bildiği ' +
      'şey, çizgiyi ne kadar aştığındır; ve bunun karşılığını bugün de dün ' +
      'ödediği kadar öder.',
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'Activity › Daily Challenge › The Posted Board › info',
  },
  {
    kimlik: 'mantra',
    // DİL [K-BLOK] — BİLEREK ÇEVRİLMEZ. "— The Reader" imzalı KAZANILMIŞ
    // mantra; MantraVault.earnable kanonu (ustanın sesi tek dilde konuşur).
    enMetin: 'The rate does not move. You did. — The Reader',
    trMetin: null,
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'MantraVault.earnable (achievement host)',
  },
  {
    kimlik: 'mantra-kazanim-tarifi',
    enMetin: 'Finish the whole board in one day',
    trMetin: null,
    kanal: 'ZINCIR',
    gorselDil: 'KAZANIM',
    token: 'brandGold',
    yuzey: 'MantraVault.earnable (earnedBy)',
  },
];
