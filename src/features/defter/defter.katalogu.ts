/**
 * WHAT REMAINS — SIFIRLANMAYAN DEFTER KATALOĞU (içerik, koddan AYRI)
 * ==========================================================================
 *
 * ═══ BU DOSYA NE ══════════════════════════════════════════════════════════
 * Oyunun bugün İKİ ritmi var ve ikisi de SIFIRLANIYOR:
 *
 *   · GÜN   — `dailyChainCount` UTC gece yarısında 1'e döner
 *             (`mission.progress.service.ts`, alanın kendi künyesi yazıyor)
 *   · HAFTA — `daily-challenge` haftalık rayı `% 7` ile başa sarar
 *             (`getModifierForDate`; ray bir TAKVİMDİR, bir birikim değil)
 *
 * Bu katalog ÜÇÜNCÜ ritmi kurar: **hiç sıfırlanmayan katman.** Sayaçlar
 * ömür boyu birikir, gece yarısı onlara dokunamaz ve her eşikte GERÇEKTEN
 * ödeyen bir düğüm durur. Alınan basamak bir daha sıfırlanmaz — çünkü onu
 * tutan şey bir tablo satırı değil, ekonominin kendi idempotency anahtarıdır
 * (`EconomyMutation.idempotencyKey @unique`).
 *
 * İçerik burada, yazan taraf ayrı — `quest.katalogu.ts` emsali. İçeriği
 * SINAYAN test veritabanı açmak zorunda kalmaz, bu yüzden nöbet gerçekten
 * yazılabilir: `tests/defter/sifirlanmayan-defter.test.ts`.
 *
 * ═══ ADI NİYE "WHAT REMAINS" ══════════════════════════════════════════════
 * Katman bir sayaç yığını değil, günün ve haftanın ALDIKTAN SONRA geriye
 * bıraktığı şeydir. Ad o cümleden doğdu; referansın hiçbir özel adı, hat
 * adı, rozet ikonografisi taşınmadı (kopyalama değil ilke-çıkarma).
 *
 * ⚠ Adda "COUNT/SAYIM" sözcüğü BİLEREK YOK. [[user_sinav_cekme_doktrini]]
 * 6. kural "SAYMA YOK"tur ve `tests/tme/sayma-yok-kurali.test.ts` yasağın
 * kapsamını yazıyor: yasak olan ÇABANIN ORTASINDAKİ geri sayım sorusudur.
 * Bu defter çabanın ortasında değil, çaba bittikten sonra okunan bir
 * DURUMDUR — ama adını sayımdan almaz.
 *
 * ═══ 🔴 KAZANIM EĞRİSİ — ÖLÇÜLDÜ, UYDURULMADI ═════════════════════════════
 * Tempo `daily-challenge.config.ts`ten (2026-08-22, LFA kodundan çıkarılmış):
 *   *"Omegatsu FAZI 3,7 sn ⇒ chain'in ALT SINIRI 3,7 sn ·
 *     50 chain ≈ 3 dakika · 100 chain ≈ 6 dakika kesintisiz oyun"*
 * Günlük görev tavanı 10 zincir (`quest.katalogu.ts` → `daily_omegatsu_10`),
 * günlük meydan okuma hedefi 50–100 zincir. Yani bir günün gerçek aralığı
 * **10 (taban) – 100 (tavan)** zincirdir.
 *
 *   basamak 1 →     50  ⇒ ölçülen 3 dakikalık TEK oturuş — **1. GÜN**
 *   basamak 2 →    250  ⇒ 50/gün'de 5 gün · 10/gün'de 25 gün — **1. hafta**
 *   basamak 3 →  1.000  ⇒ 50/gün'de 20 gün — ~3. hafta
 *   basamak 4 →  4.000  ⇒ 50/gün'de 80 gün — ~3. ay
 *   basamak 5 → 16.000  ⇒ 50/gün'de 320 gün — ~1 yıl
 *
 * İlk basamağın 1. GÜNDE açılması bir konfor değil bir YAŞAM ŞARTIDIR:
 * sıfır oyunculu bir oyunda haftalar süren ilk basamak ölü vaattir
 * (`quest.katalogu.ts` ulaşılabilirlik yasasının aynısı).
 *
 * ⚠ Bu sayılar İLK KOHORTLA yeniden ölçülür — kaynak dosyanın kendi uyarısı
 * aynen geçerli: *"Gerçek kalibrasyon verisi ilk kohortla gelir; o güne kadar
 * yazılı olan uygulanır — sayı UYDURULMAZ."*
 *
 * ═══ 🔴 ÖDÜL EĞRİSİ — BİRİM BAŞINA DÜŞER ══════════════════════════════════
 * `quest.katalogu.ts`in yazılı kuralı: *"hiçbir görev 'uzun oyna, orantısız
 * kazan' demez"*. Bu defter aynı eğriyi sürdürür ve daha da sertleştirir:
 *
 *   basamak    eşik      Gold    Gold/zincir
 *   1            50       500      10
 *   2           250     1.250       5
 *   3         1.000     3.000       3
 *   4         4.000     8.000       2
 *   5        16.000    16.000       1
 *
 * Birim ödül 10 → 1'e iner (onda bir). Ömür boyu TOPLAM ödeme 28.750 Gold;
 * aynı dönemde günlük görev rayı zincir başına ~140 Gold öder
 * (150/1 · 400/3 · 800/5 · 1400/10). Yani bu defter günlük rayın ORANININ
 * **yüzde biri mertebesinde** kalır — bir gelir musluğu değil bir İŞARETTİR.
 *
 * ═══ 🚫 ANAYASA ÇİTİ — BU KATALOĞUN DEĞİŞTİREMEYECEĞİ ŞEYLER ══════════════
 * · **P1X ASLA.** `quest.katalogu.ts`in yazılı kuralı; o para yalnız oyunun
 *   içinden kazanılır, defterden dağıtılmaz. Her basamağın `odulP1x`i 0'dır.
 * · **SATILMAZ.** Basamak, eşik ve sayaç hiçbir rayda fiyatlanmaz. Üç yasak
 *   aynı yere basıyor: skor satın alınamaz · zorluk satılamaz (mülkiyet
 *   kanıtıdır) · erteleme kolaylığı satılamaz. Bir basamağı parayla atlatmak
 *   üçünü birden çiğner. Bu yüzden katalogda fiyat/SKU ALANI YOKTUR — olmayan
 *   alan doldurulamaz.
 * · **ÖDÜL ITEM VERMEZ.** Yalnız Gold. Refinement scroll'u BİLEREK yok:
 *   scroll ekonomisi (`BOOST_CHANCE_PER_SCROLL` · garanti yolu) aynı turda
 *   başka bir hattın altındadır ve garanti taahhüdünün aritmetiğini taşır;
 *   ona ikinci bir musluk açmak o hattın ölçümünü sessizce bozar.
 * · **LFA DONUK.** Defter combo/drop/tier/sıralama/quantum/pasif OKUMAZ bile
 *   değiştirmez; LFA'nın ETRAFINA kurulur, içine değil. Sıralama çiğ APS
 *   kalır (`project_lfacore_score_truth`).
 * · **GERİ SAYIM YOK.** Basamak süreye bağlı değildir: bugün ulaşmayan yarın
 *   ulaşır. "son şans" / "süre doluyor" dili yasaktır ve nöbet onu ölçer.
 * · **ERTELEME KOLAYLIĞI YOK.** Kaçırılan gün telafi edilmez, dondurulmaz;
 *   defter zaten kaçırmayı CEZALANDIRMAZ — yalnız yapılanı tutar. Pencere
 *   bir kez açılır ([[user_pencere_bir_kez_acilir]]).
 *
 * ═══ KANAL — kanalı olmayan içerik ÜRETİLMEZ ══════════════════════════════
 * Her sayaç ve her basamak bir kazanım kanalının ADINI ve KANITINI taşır;
 * kanıt SEMBOLLE çapalanır, satır numarasıyla değil
 * ([[feedback_satir_referansi_curur]]).
 */

// ─────────────────────────────────────────────────────────────────────────
// TİPLER
// ─────────────────────────────────────────────────────────────────────────

/** Defterin üç ritmi. Bu katalog yalnız `OMUR` ritmini KURAR; ilk ikisi
 *  zaten canlıdır ve defter onları yalnız aynı yüzeyde OKUR. */
export type DefterRitmi = 'GUN' | 'HAFTA' | 'OMUR';

/** Ömür sayaçları — kapalı küme. Yeni sayaç = bilinçli karar + test. */
export type DefterSayacKodu = 'CHAINS' | 'DEEPEST_CHAIN' | 'LONGEST_WATCH' | 'PEAK_COMBO';

/**
 * Sayacın cinsi. `TOPLAM` biriken (yalnız artan) bir toplamdır; `ZIRVE`
 * bir yüksek-su işaretidir (yalnız yükselir). İkisi de sıfırlanmaz ama
 * AYNI ŞEY DEĞİLDİR — merdiven yalnız `TOPLAM` üzerine kurulur, çünkü bir
 * ZİRVEYİ ödüllendirmek rekoru fiyatlandırmak olurdu.
 */
export type DefterSayacTuru = 'TOPLAM' | 'ZIRVE';

export interface DefterSayacTanimi {
  kod: DefterSayacKodu;
  /** Oyuncuya görünen ad — EN kanonik. */
  adEn: string;
  /** Oyuncuya görünen ad — TR paritesi ZORUNLU (normal metin). */
  adTr: string;
  tur: DefterSayacTuru;
  /** 🔴 KANAL — kanalı olmayan sayaç ÜRETİLMEZ. Boş bırakılamaz. */
  kanal: string;
  /** Kanal kanıtı — SEMBOL çapası (satır numarası DEĞİL). */
  kanit: string;
  /**
   * Sunucudaki kaynak alan. Defter kendi sayacını TUTMAZ — ikinci bir
   * gerçek üretmek bu deponun defalarca ödediği kusur sınıfıdır
   * ([[feedback_ikiz_ekran]]).
   */
  kaynakAlani: string;
  /** DAİMA false. Bu katmanın tanımı budur; K2 yasası çiviler. */
  sifirlanir: boolean;
  /** Bu sayacın üstünde ödeyen bir merdiven var mı. */
  merdiveniVar: boolean;
}

export interface DefterBasamak {
  /** Kalıcı kod — idempotency anahtarının parçası. ASLA yeniden adlandırılmaz. */
  kod: string;
  sayac: DefterSayacKodu;
  /** Basamağın açıldığı ömür-boyu değer. Kesin artan. */
  esik: number;
  /** Basamak adı — EN [K], çevrilmez (ad bir KİMLİKTİR). */
  adEn: string;
  /** Basamak satırı — oyuncuya görünen normal metin, TR paritesi ZORUNLU. */
  satirEn: string;
  satirTr: string;
  /** Ödül — YALNIZ Gold. */
  odulGold: number;
  /** DAİMA 0. P1X görevden/defterden dağıtılmaz. */
  odulP1x: number;
  /**
   * DAİMA boş. Item ödülü yok (scroll ekonomisi ayrı bir hattın altında).
   * Tip bilerek `string[]` — literal tip kuralı derleyiciye taşısaydı nöbet
   * MUTASYONLA SINANAMAZDI (derlenmeyen mutasyon kanıt değildir).
   */
  odulItemKodlari: string[];
  /** Kazanılmışın görsel dili. DAİMA `brandGold`. */
  rozetTokeni: string;
  /** 🔴 KANAL — basamağı hangi fiil doldurur. */
  kanal: string;
}

export type ButceSinifi = 'OLCULDU' | 'DEVRALINAN' | 'OLCULMEDI';
export type HareketDurumu = 'URETILDI' | 'PARK-OLCUM';

/** Hareket künyesi — ölçülmemiş maliyet EKLENMEZ, ama künyesi YAZILIR. */
export interface DefterHareket {
  ad: string;
  /** Hangi RDL yolundan geçer. Doğrudan `withAnimation(.easeInOut(...))` YASAK. */
  rdlYolu: string;
  /** Yol alan mı (travel) — Reduce Motion kapısının ayrımı budur. */
  travel: boolean;
  butceSinifi: ButceSinifi;
  /** Kare bütçesi dayanağı — NEYE dayanarak. Boş bırakılamaz. */
  butceDayanagi: string;
  /** Reduce Motion açıkken ne GÖRÜNÜR — boşluk değil, DÜRÜST hâl. */
  reduceMotion: string;
  yasamDongusu: string;
  repeatForever: boolean;
  onDisappear: boolean;
  disablesAnimations: boolean;
  durum: HareketDurumu;
}

// ─────────────────────────────────────────────────────────────────────────
// ① İÇERİK — KATMAN KİMLİĞİ
// ─────────────────────────────────────────────────────────────────────────

/** Oyuncuya görünen katman adı. EN kanonik, çevrilmez. */
export const DEFTER_ADI = 'WHAT REMAINS';

/** TR yüzeyde başlık paritesi (normal metin — ad değil, BAŞLIK). */
export const DEFTER_BASLIK_TR = 'GERİYE KALAN';

/**
 * Katman mantrası — doktrin damgası, EN [K], çevrilmez.
 * Mekanizmayı söyler, teselli etmez: gün sıfırlanır, bu sıfırlanmaz.
 */
export const DEFTER_MANTRA = 'MIDNIGHT TAKES THE DAY. IT DOES NOT TAKE THIS.';

/**
 * Katman lore'u — EN [K]. Ton: TME. "Sakinleştirme" dili YOK; zorluk bir
 * bedel değil bir MÜLKİYET KANITIDIR ([[user_zorluk_gece_bekcisi]]).
 */
export const DEFTER_LORE = [
  'Two clocks run under this game and both of them forget.',
  'The day forgets at midnight. The week forgets on the seventh turn.',
  '',
  'This page is the third clock. It has no hands and it does not turn.',
  'It only holds what you already did, in the order you did it.',
  '',
  'Nothing here can be bought, shortened, frozen or paid back later.',
  'That is not a rule against you. That is the only reason it is worth anything.',
].join('\n');

/**
 * Boş durum — ZeroLaw: rakam değil KELİME (`ZeroLaw.notYet` = "NOT YET").
 * "0 / 50" bir duvardır; ilk oturuşta açılan bir basamağı duvar gibi
 * göstermek yalan olurdu.
 */
export const DEFTER_BOS_DURUM = {
  zeroLawKelimesi: 'NOT YET',
  en: 'NOT YET — the third clock has nothing yet. One chain starts it, and nothing takes it back.',
  tr: 'NOT YET — üçüncü saatte henüz bir şey yok. Bir zincir onu başlatır ve kimse geri alamaz.',
} as const;

// ─────────────────────────────────────────────────────────────────────────
// ② İÇERİK — ÖMÜR SAYAÇLARI (hepsi CANLI yolda, FLAG YOK)
// ─────────────────────────────────────────────────────────────────────────

/**
 * ⚠ BAYRAK ÖLÇÜMÜ (2026-09-10): yazıcı zincirin hiçbir halkasında
 * `*_ENABLED` okuması YOKTUR — `lfa.socket.ts` (yazıcı) · `mission.progress
 * .service.ts` (sayaç) · `user-record.service.ts` (monotonik defter) ·
 * `user.route.ts /me/records` (okuma ucu). Quest/season/events/daily'nin
 * AKSİNE bu hat karanlık bir bayrağın arkasında doğmaz.
 *
 * ⚠ ÜRETİLMEYEN İKİ SAYAÇ — ve niye (ölçüm, tahmin değil):
 *   · **toplam drop**: sunucuda ömür-boyu düşüş sayacı YOK. `UserItem`
 *     satırlarından türetmek SATIR sayardı, düşüş değil (tüketilebilirler
 *     `quantity` içinde birleşir) ⇒ yanlış sayı, sayısızlıktan kötüdür.
 *   · **toplam seans**: seans diye kaydedilen bir şey YOK. `signalXp` hem
 *     EXECUTE hem REACTION'dan besleniyor; onu "seans" diye okumak
 *     [[feedback_var_olmak_anlamli_degil]]'in tarifidir.
 * Kanalı ölçülemeyen sayaç ÜRETİLMEDİ. Ölü içerik yazmaktansa eksik yazıldı.
 */
export const DEFTER_SAYACLARI: DefterSayacTanimi[] = [
  {
    kod: 'CHAINS',
    adEn: 'CHAINS',
    adTr: 'ZİNCİR',
    tur: 'TOPLAM',
    kanal: 'LFA Omegatsu zinciri',
    kanit:
      "lfa.socket.ts → recordActivity(userId, 'EXECUTE', peakApsValue) (biyolojik dal — anti-cheat'li koşu bu dala girmez) ; " +
      'mission.progress.service.ts → totalExecutions: { increment: 1 } (TEK yazıcı; erken çıkış YOK, aynı gün tekrar çağrıda YİNE artar)',
    kaynakAlani: 'UserMissionProgress.totalExecutions',
    sifirlanir: false,
    merdiveniVar: true,
  },
  {
    kod: 'DEEPEST_CHAIN',
    adEn: 'DEEPEST CHAIN',
    adTr: 'EN DERİN ZİNCİR',
    tur: 'ZIRVE',
    kanal: 'LFA Omegatsu zinciri (kesintisiz seri)',
    kanit:
      'mission.progress.service.ts → longestChainCount = Math.max(progress.longestChainCount, newChainCount) — düşmez',
    kaynakAlani: 'UserMissionProgress.longestChainCount',
    sifirlanir: false,
    merdiveniVar: false,
  },
  {
    kod: 'LONGEST_WATCH',
    adEn: 'LONGEST WATCH',
    adTr: 'EN UZUN NÖBET',
    tur: 'ZIRVE',
    kanal: 'Streak — her gün en az bir zincir',
    kanit:
      'mission.progress.service.ts → longestStreak = Math.max(progress.longestStreak, newStreak) — seri kırılsa da zirve durur',
    kaynakAlani: 'UserMissionProgress.longestStreak',
    sifirlanir: false,
    merdiveniVar: false,
  },
  {
    kod: 'PEAK_COMBO',
    adEn: 'PEAK COMBO',
    adTr: 'ZİRVE KOMBO',
    tur: 'ZIRVE',
    kanal: 'LFA combo — zincirin derinliği',
    kanit:
      "user-record.service.ts → yuksekSuIsaretiYaz('lfa.peakCombo') ; tek SQL ifadesinde ON CONFLICT … GREATEST ⇒ düşme İMKÂNSIZ ; " +
      'iOS taşıyıcısı canlı: RekorDefteri.esleme',
    kaynakAlani: "UserRecord['lfa.peakCombo']",
    sifirlanir: false,
    merdiveniVar: false,
  },
];

/**
 * ⚠ PEAK COMBO'NUN MERDİVENİ ZATEN CANLI VE BU DEFTER ONA DOKUNMAZ:
 * `LFATutorialView.comboLadderSection` + `ComboTier.forCombo` 11 basamak
 * çiziyor (1 · 10 · 100 · 1K · 10K · 100K · 1M · 10M · 100M · 1B+) ve
 * oyuncunun ulaştığı basamağı `lfaPeakCombo` ile işaretliyor
 * (nöbet: `tools/numbers/combo_merdiveni_sicili_guard.py`).
 * İkinci bir combo merdiveni kurmak İKİ GERÇEK üretirdi — defter o
 * merdiveni yalnız SAYIYLA anar, yeniden çizmez.
 */
export const PEAK_COMBO_MERDIVENI_SAHIBI =
  'LFATutorialView.comboLadderSection (ComboTier.forCombo) — defter bu merdiveni ÇİZMEZ';

// ─────────────────────────────────────────────────────────────────────────
// ③ İÇERİK — ÖDEYEN BASAMAKLAR (yalnız `CHAINS` üstünde)
// ─────────────────────────────────────────────────────────────────────────

/**
 * Basamak adları FİİLDİR ya da DURUMDUR — rütbe eki değil. "I / II / III"
 * kademesi kazanılmış olanı yeniden fiyatlandırmanın dilidir ve bu depoda
 * bir kez reddedildi; aynı gerekçe burada da geçerli.
 *
 * Ton: tekrar tekrar dönmenin bedeli SÖYLENİR, yumuşatılmaz.
 */
export const DEFTER_BASAMAKLARI: DefterBasamak[] = [
  {
    kod: 'CHAINS_50',
    sayac: 'CHAINS',
    esik: 50,
    adEn: 'THE HAND LEARNS',
    satirEn: 'Fifty chains stand. The motion is yours now — none of it was given.',
    satirTr: 'Elli zincir duruyor. Hareket artık senin — hiçbiri sana verilmedi.',
    odulGold: 500,
    odulP1x: 0,
    odulItemKodlari: [],
    rozetTokeni: 'brandGold',
    kanal: 'LFA Omegatsu zinciri',
  },
  {
    kod: 'CHAINS_250',
    sayac: 'CHAINS',
    esik: 250,
    adEn: 'THE DAY RESETS, THIS DOES NOT',
    satirEn: 'Two hundred and fifty. Midnight cleared the day five times and this line never moved back.',
    satirTr: 'İki yüz elli. Gece yarısı günü beş kez sildi, bu satır bir kez bile geri gitmedi.',
    odulGold: 1250,
    odulP1x: 0,
    odulItemKodlari: [],
    rozetTokeni: 'brandGold',
    kanal: 'LFA Omegatsu zinciri',
  },
  {
    kod: 'CHAINS_1000',
    sayac: 'CHAINS',
    esik: 1000,
    adEn: 'THE FOURTH DIGIT',
    satirEn: 'One thousand. A digit nobody can hand you — it is only added by coming back.',
    satirTr: 'Bin. Kimsenin sana veremeyeceği bir basamak — yalnız geri dönerek eklenir.',
    odulGold: 3000,
    odulP1x: 0,
    odulItemKodlari: [],
    rozetTokeni: 'brandGold',
    kanal: 'LFA Omegatsu zinciri',
  },
  {
    kod: 'CHAINS_4000',
    sayac: 'CHAINS',
    esik: 4000,
    adEn: 'NO ONE ASKED YOU TO',
    satirEn: 'Four thousand. No streak shield protected this and no purchase shortened it.',
    satirTr: 'Dört bin. Bunu hiçbir Streak kalkanı korumadı, hiçbir satın alma kısaltmadı.',
    odulGold: 8000,
    odulP1x: 0,
    odulItemKodlari: [],
    rozetTokeni: 'brandGold',
    kanal: 'LFA Omegatsu zinciri',
  },
  {
    kod: 'CHAINS_16000',
    sayac: 'CHAINS',
    esik: 16000,
    adEn: 'STILL HERE',
    satirEn: 'Sixteen thousand. What made this hard is the same thing that keeps it yours.',
    satirTr: 'On altı bin. Bunu zorlaştıran şeyle onu senin kılan şey aynı şeydir.',
    odulGold: 16000,
    odulP1x: 0,
    odulItemKodlari: [],
    rozetTokeni: 'brandGold',
    kanal: 'LFA Omegatsu zinciri',
  },
];

// ─────────────────────────────────────────────────────────────────────────
// ④ HAREKET KÜNYESİ — ölçülmemiş maliyet EKLENMEZ
// ─────────────────────────────────────────────────────────────────────────

/**
 * Sevk edilen hâlde YENİ animasyon yoktur ve bu bir eksiklik değil bir
 * KARARDIR. Bu depoda taban kare-süresi ölçümü yok; "ana iş parçacığında
 * kaç ms" sorusunun cihazda koşulmadan verilecek cevabı bir TAHMİNDİR.
 * Verilebilen tek dürüst şey MALİYET SINIFIDIR.
 */
export const DEFTER_HAREKETLERI: DefterHareket[] = [
  {
    ad: 'BASAMAK VARIŞI — dolan basamağın işareti bir kez oturur',
    rdlYolu: 'RDLMotion.akici(.reveal)',
    travel: false,
    butceSinifi: 'OLCULMEDI',
    butceDayanagi:
      "tools/perf/offscreen_baseline.txt sözlüğüne göre şerit hiçbir kovaya girmiyor: gölge yok · blur/material yok · gradyan yok · GeometryReader yok · Canvas/TimelineView yok · parçacık yok. Çizilen şey düz metin ve 1pt çizgidir. SINIF ucuz görünüyor; SAYI yok — sayı olmadan efekt girmez.",
    reduceMotion: 'İşaret SNAP eder — bugünkü sevkiyat hâli. Boşluk değil, dürüst hâl.',
    yasamDongusu: 'Tek atış; sürücü yok, ömür yok, durdurulacak bir şey yok.',
    repeatForever: false,
    onDisappear: false,
    disablesAnimations: true,
    durum: 'PARK-OLCUM',
  },
  {
    ad: 'BASAMAK ALINDI — kutlama',
    rdlYolu: 'AchievementUnlockPayload → .achievementUnlocked (achievement host)',
    travel: false,
    butceSinifi: 'DEVRALINAN',
    butceDayanagi:
      'Yeni kutlama ÜRETİLMEDİ. Var olan kutlama hostu kullanılır (PnLCelebrationOverlay grameri, RecordsLedger emsali) — izole ses YOK, ikinci kanal YOK. Maliyet hostun kendi ölçülmüş maliyetidir; defter ona yalnız BİR payload yollar.',
    reduceMotion: "Host'un kendi Reduce Motion yolu geçerlidir — defter ikinci bir yol açmaz.",
    yasamDongusu: "Host'un dwell'i (3,5 sn) — defterin ömrü yok.",
    repeatForever: false,
    onDisappear: false,
    disablesAnimations: true,
    durum: 'URETILDI',
  },
];

// ─────────────────────────────────────────────────────────────────────────
// ⑤ SAF MANTIK — merdiven ve ödeme anahtarı
// ─────────────────────────────────────────────────────────────────────────

/** İdempotency anahtarı ÖNEKİ. Ödenen basamağın tek kalıcı izidir. */
export const DEFTER_ANAHTAR_ONEKI = 'defter';

/**
 * Ödeme anahtarı — deterministik ve kullanıcı+basamak başına TEKTİR.
 *
 * 🔴 KAPSAM DERSİ ([[feedback_idempotency_kapsami]]): anahtar SATIR başına
 * değil KULLANICI+BASAMAK başınadır. Aynı basamak iki cihazdan aynı anda
 * istenirse `EconomyMutation.idempotencyKey @unique` ikinciyi `replayed`
 * yapar; para İKİ KEZ ÖDENMEZ.
 */
export function odemeAnahtari(userId: string, basamakKodu: string): string {
  return `${DEFTER_ANAHTAR_ONEKI}:${userId}:${basamakKodu}`;
}

/** Kapalı küme sorgusu — katalogda olmayan bir kod ödeme isteyemez. */
export function basamakBul(kod: string): DefterBasamak | undefined {
  return DEFTER_BASAMAKLARI.find(b => b.kod === kod);
}

/** Bir basamağın birim başına ödülü (Gold / eşik) — eğri sınavının konusu. */
export function birimBasinaOdul(basamak: DefterBasamak): number {
  return basamak.odulGold / basamak.esik;
}

/**
 * Sayaç değerine göre basamağın durumu. SAF — DB yok, tarih yok, rastgele
 * yok. Aynı girdi her zaman aynı çıktıyı verir.
 */
export function basamakUlasildi(basamak: DefterBasamak, sayacDegeri: number): boolean {
  return sayacDegeri >= basamak.esik;
}

/**
 * Oyuncuya görünen TÜM metinler — nöbet bu listeyi tarar. Ad/lore/mantra
 * [K] (EN, çevrilmez); satırlar TR pariteli.
 */
export function gorunenMetinler(): string[] {
  const cikti: string[] = [DEFTER_ADI, DEFTER_BASLIK_TR, DEFTER_MANTRA, DEFTER_LORE];
  cikti.push(DEFTER_BOS_DURUM.en, DEFTER_BOS_DURUM.tr);
  for (const s of DEFTER_SAYACLARI) cikti.push(s.adEn, s.adTr);
  for (const b of DEFTER_BASAMAKLARI) cikti.push(b.adEn, b.satirEn, b.satirTr);
  return cikti;
}
