/**
 * SEFER HATTI — "THE OUTBOUND" · içerik katmanı (2026-09-10)
 *
 * ═══ BU DOSYA NE ═════════════════════════════════════════════════════════════
 * Oyuncunun GÖRDÜĞÜ her kelime ve her sayı burada, TEK yerde durur. Kural
 * (`sefer.hesap.ts`) ile içerik (burası) ayrıdır: kural sayıyı ÜRETİR, içerik
 * onu ADLANDIRIR. İkisi tek dosyada dursaydı bir metin düzeltmesi bir ekonomi
 * değişikliğiyle aynı diff'te görünürdü.
 *
 * ═══ FİİL ════════════════════════════════════════════════════════════════════
 * Oyuncu KAZANDIĞI bir parçayı aktif kurulumundan ÇEKER ve süreli bir yola
 * yollar (4/8/12 saat). O süre boyunca parça kurulumda YOKTUR — vuruş gücü
 * gerçekten düşer (`lfa.service.ts#getEquippedItemEffects`: comboDamageBonus ·
 * mugetsuMultiplier · phaseMultiplierBonus · goldBonusPercent). Dönüşte gelen
 * P1X ÜÇ KAZANILMIŞ girdiden türer ve üçü de ekranda rakamla yazılır.
 *
 * ⚠ SEFER, LFA PASİFİNİN İÇİNE DEĞİL ETRAFINA KURULUR. `tycoon.service.ts`
 *   satır satır aynı kalır (`MAX_OFFLINE_HOURS = 12` · `P1X_PER_HOUR =
 *   1_500_000` · `hesaplaBirikim`). Bu dosya oraya ne yazar ne oradan okur;
 *   nöbet (`tests/sefer/sefer-hatti.test.ts` · yasa S5) bunu çiviler.
 *   Pasif ORANI yükseltmek Reader'ın veto kapısıdır — kilidi sessizce delmeyiz;
 *   kalibrasyon YALNIZ bu yeni katmanın kendi oranını yükseltir.
 *
 * ═══ YOKLUK KANITI (kapsam + yöntem, 2026-09-10) ════════════════════════════
 * `grep -rniE "expedition|sortie|\bsefer\b" src/ --exclude-dir=logs` → 1 isabet
 * ve o da bir deyim (`photon/rift/rift.config.ts` "bu sefer"). Süreli konuşlandırma
 * hattı gerçekten yoktu. `Deployment` / `ActiveMission` adları ALINMADI — onlar
 * kaldıraçlı emir hattının adıdır (glossary_naming: her feature'ın TEK ismi).
 *
 * ═══ REFERANSTAN ALINMAYANLAR ═══════════════════════════════════════════════
 * `KOPYALANMAYANLAR` sabitine bak — altı kalem, her biri gerekçesiyle.
 * Alınan tek şey MEKANİZMADIR: "sahadan çekilen birim orana dönüşür".
 */

// ─── Kazanım kanalları ───────────────────────────────────────────────────────

/**
 * İçerik bir kanala BAĞLIDIR. Kanalsız içerik ölü içeriktir
 * ([[feedback_icerik_kazanimla_gelir]]) — bu yüzden kanal bir yorum değil bir
 * TİPTİR ve nöbet her içerik parçasında dolu olmasını sınar (yasa S1).
 *
 * Listedeki beş kanalın beşi de BUGÜN CANLI ve BAYRAKSIZ. Ölçüm:
 *  · LFA_DROP        `lfa.socket.ts` → `lfa.drop.ts#resolveDrop` →
 *                    `kazanimIziniYukselt(..., 'EARNED_DROP')`; uç `app.ts`
 *                    `app.use('/lfa', lfaRouter)` — FeatureFlag YOK.
 *  · EARNED_RANK     `workers/lfa-leaderboard-reward.worker.ts#REWARD_TABLE`
 *                    (1 · 2-3 · 4-10 · 11-25 kuşanılabilir; 26-100 yalnız
 *                    tüketilen); worker `run-worker.ts` içinde AYAKTA.
 *  · STREAK          `mission.progress.service.ts#recordActivity`, LFA ana
 *                    yolunun içinden çağrılıyor; bayrak okuması yok.
 *  · QUANTUM_REFORGE `refinement.service.ts#refineItem`; uç `/refinement`.
 *  · ZINCIR          `UserMissionProgress` zincir sayaçları;
 *                    `daily-challenge.config.ts` ölçüsü: 50 zincir ≈ 3 dk.
 */
export type SeferKanal =
  | 'LFA_DROP'
  | 'EARNED_RANK'
  | 'STREAK'
  | 'QUANTUM_REFORGE'
  | 'ZINCIR';

export const CANLI_KANALLAR: readonly SeferKanal[] = [
  'LFA_DROP',
  'EARNED_RANK',
  'STREAK',
  'QUANTUM_REFORGE',
  'ZINCIR',
] as const;

/**
 * BAYRAK ARKASINDA DOĞAN kanallar. Bu hat onların HİÇBİRİNE yaslanmaz —
 * `feature-flag.service.ts#PHASE_FLAG_SEED` hepsini kapalı doğuruyor
 * (SEASON/VIP/EVENTS/FIGHTARENA/CLASH) ve `quest.service.ts` QUESTS_ENABLED
 * okuyor. Karanlık bir kanala bağlanan içerik, kanalı VARMIŞ gibi görünür ama
 * teslim edilmez — nöbet bu adları içerikte yasaklar (yasa S1b).
 */
export const KARANLIK_KANALLAR: readonly string[] = [
  'SEASON',
  'VIP',
  'EVENTS',
  'FIGHTARENA',
  'CLASH',
  'QUESTS',
] as const;

// ─── İçerik parçasının şekli ─────────────────────────────────────────────────

/**
 * EN kanoniktir (doktrin damgası/mantra EN kalır). Oyuncuya görünen normal
 * metinlerin TR paritesi ZORUNLUDUR — nöbet ikisinin de dolu olmasını sınar.
 */
export interface IcerikParcasi {
  /** Kod: koda ve teste konuşan ad. Oyuncu görmez. */
  readonly kod: string;
  /** Oyuncuya görünen ad — EN kanonik. */
  readonly en: string;
  /** TR paritesi. */
  readonly tr: string;
  /** Bu parça hangi KAZANIM kanalıyla gelir. */
  readonly kanal: SeferKanal;
  /** Kanalın koddaki çapası — sembolle, satır numarasıyla DEĞİL. */
  readonly kanalKaniti: string;
}

// ─── Kimlik ──────────────────────────────────────────────────────────────────

/**
 * Sistem adı. "Deployment/Dispatch/Mission/Order" ADLARI ALINMADI: dördü de bu
 * depoda BAŞKA bir şeyin adı (kaldıraçlı emir · sinyal · tarikat).
 */
export const SEFER_KIMLIK = {
  kod: 'SEFER',
  en: 'THE OUTBOUND',
  tr: 'GİDİŞ',
  /** Mekaniğin tamamı tek cümlede. Damga — EN kalır. */
  mantra: 'It only pays while it is gone.',
  /** Seçim ekranının yasası. Bedel ısırmıyorsa karar yoktur. */
  bedelMantra: 'A thing you can spare was never a cost.',
  /** Kalibrasyonun yasası — satılamazlığın kendi cümlesi. */
  kalibrasyonMantra: 'The counter does not answer to gold. It answers to chains.',
} as const;

// ─── Üç pencere ──────────────────────────────────────────────────────────────

export interface SeferPenceresi extends IcerikParcasi {
  /** Sefer süresi (saat). Tavan `SEFER_TAVAN_SAAT` ile aynı — büyütülmez. */
  readonly saat: number;
  /** Bu pencereyi açan seri (streak) günü. Para ile AÇILMAZ. */
  readonly acilisSeriGunu: number;
  readonly loreEn: string;
  readonly loreTr: string;
}

/**
 * ÜÇ PENCERE — süre bir ÜRÜN değil bir KAZANIMDIR.
 *
 * Pencereyi açan tek şey seri günüdür (`UserMissionProgress.currentStreak`,
 * `recordActivity` ile artar). Satılmaz, hızlandırılmaz, telafi edilmez —
 * *"erteleme kolaylığı satılamaz"* maddesi streak-freeze yasağıyla aynı madde.
 *
 * 12 saatlik pencere `SEFER_TAVAN_SAAT`'e eşittir ve o da pasifin bugünkü
 * tavanıyla (`MAX_OFFLINE_HOURS = 12`) BİLEREK aynıdır: hat tavanı BÜYÜTMEZ,
 * yalnız oranı kazanıma bağlar. Tavanı satmak yokluğu satmaktır.
 *
 * Lore "sakinleştirme" dili KULLANMAZ: üç cümlenin üçü de kaybın gerçek
 * olduğunu söyler ([[user_zorluk_gece_bekcisi]] — zorluk gizlenemez).
 */
export const SEFER_PENCERELERI: readonly SeferPenceresi[] = [
  {
    kod: 'YAKIN_YOL',
    en: 'NEAR ROAD',
    tr: 'YAKIN YOL',
    saat: 4,
    acilisSeriGunu: 1,
    kanal: 'STREAK',
    kanalKaniti: 'mission.progress.service.ts#recordActivity → currentStreak',
    loreEn: 'Four hours without it. Long enough to feel the hand go light.',
    loreTr: 'Dört saat onsuz. Elin hafiflediğini fark etmene yeter.',
  },
  {
    kod: 'UZUN_YOL',
    en: 'LONG ROAD',
    tr: 'UZUN YOL',
    saat: 8,
    acilisSeriGunu: 3,
    kanal: 'STREAK',
    kanalKaniti: 'mission.progress.service.ts#recordActivity → currentStreak',
    loreEn: 'Eight hours. You will finish a session missing it, and still finish.',
    loreTr: 'Sekiz saat. Bir oturumu onsuz bitireceksin — ve yine bitireceksin.',
  },
  {
    kod: 'UZAK_YOL',
    en: 'FAR ROAD',
    tr: 'UZAK YOL',
    saat: 12,
    acilisSeriGunu: 7,
    kanal: 'STREAK',
    kanalKaniti: 'mission.progress.service.ts#recordActivity → currentStreak',
    loreEn: 'Twelve hours — the whole ceiling. Nothing you own covers the gap.',
    loreTr: 'On iki saat — tavanın tamamı. Sahip olduğun hiçbir şey bu boşluğu kapatmaz.',
  },
] as const;

// ─── Kalibrasyon ─────────────────────────────────────────────────────────────

export interface KalibrasyonBasamagi extends IcerikParcasi {
  /** 0 = başlangıç (bedelsiz). 1..3 kazanılır. */
  readonly basamak: number;
  /** Bu basamakta seferin saatlik TEMEL oranı (P1X/saat). */
  readonly saatlikP1x: number;
  /** Basamağı AÇMAK için yatırılan P1X (emek parası — sink). 0 = başlangıç. */
  readonly bedelP1x: number;
  /** Sayaç hedefi: bu pencerede atılması gereken ZİNCİR sayısı. */
  readonly zincirHedefi: number;
  readonly loreEn: string;
  readonly loreTr: string;
}

/**
 * 🔴 KALİBRASYON BİR SAYAÇTIR, BİR ZAMANLAYICI DEĞİLDİR.
 *
 * Bu ayrım hattın en pahalı tasarım kararıdır ve doğrudan anayasadan gelir.
 * Bir ZAMANLAYICI satılabilir — referansta tam olarak öyle: hızlandırma
 * jetonları AYRI bir mağaza sekmesidir ve tesis yükseltmesi saatlerce bekletir.
 * Bir SAYAÇ satılamaz: onu yalnız OYNAMAK doldurur. Mekanikten zamanı
 * çıkararak satılacak yüzeyi yok ettik — jeton yasaklamakla değil.
 *
 * ⇒ Kalibrasyon iki kazanılmış girdiyle ilerler:
 *    (a) yatırılan P1X — emek parası, satılamaz (anayasa: "P1X satılmaz"),
 *    (b) o pencerede atılan ZİNCİR sayısı — yalnız vuruşla dolar.
 *    GOLD sayacı KISALTMAZ. Gerçek para sayacı KISALTMAZ. Bekleme de kısaltmaz.
 *
 * Zincir hedefleri deponun KENDİ ölçüsüne yaslanır (`daily-challenge.config.ts`:
 * *"50 chain ≈ 3 dakika · 100 chain ≈ 6 dakika kesintisiz oyun"*) — yani
 * 50/150/400 zincir ≈ 3/9/24 dakika kesintisiz odak. Bu bir bekleme değil bir
 * ANTRENMANDIR.
 *
 * ⚠ ORAN TABANI NEREDEN: pasif hasat 1.500.000 P1X/saat. Sefer TABANI onun
 *   altıda birinden (250.000) başlar ve KAZANIMLA üçe katlanır (500.000).
 *   Sebep: seferin tabanı boş boş beklemeyi cezalandırıyor gibi görünmemeli
 *   (sefer pasifin YERİNE geçmez, ÜSTÜNE gelir), tavanı ise ancak üç kanıtı
 *   birden taşıyan oyuncuya açılmalı. Pasifin kendi oranı DEĞİŞMEZ.
 */
export const KALIBRASYON_BASAMAKLARI: readonly KalibrasyonBasamagi[] = [
  {
    kod: 'KALIBRASYON_0',
    basamak: 0,
    en: 'UNCALIBRATED',
    tr: 'KALİBRASYONSUZ',
    saatlikP1x: 250_000,
    bedelP1x: 0,
    zincirHedefi: 0,
    kanal: 'ZINCIR',
    kanalKaniti: 'UserMissionProgress.dailyChainCount (daily-challenge.config.ts ölçüsü)',
    loreEn: 'The road is open. Nothing has been tuned yet.',
    loreTr: 'Yol açık. Henüz hiçbir şey ayarlanmadı.',
  },
  {
    kod: 'KALIBRASYON_1',
    basamak: 1,
    en: 'THE FIRST THRESHOLD',
    tr: 'İLK EŞİK',
    saatlikP1x: 320_000,
    bedelP1x: 25_000_000,
    zincirHedefi: 50,
    kanal: 'ZINCIR',
    kanalKaniti: 'UserMissionProgress.dailyChainCount + memoryCore havuz düşümü',
    loreEn: 'Fifty chains and the money you already earned. Gold buys none of it.',
    loreTr: 'Elli zincir ve zaten kazandığın para. Altın bunun hiçbirini almaz.',
  },
  {
    kod: 'KALIBRASYON_2',
    basamak: 2,
    en: 'THE MIDDLE OF THE LOOP',
    tr: 'DÖNGÜNÜN ORTASI',
    saatlikP1x: 400_000,
    bedelP1x: 120_000_000,
    zincirHedefi: 150,
    kanal: 'ZINCIR',
    kanalKaniti: 'UserMissionProgress.dailyChainCount + memoryCore havuz düşümü',
    loreEn: 'The middle is where the counter stops moving on its own.',
    loreTr: 'Döngünün ortası, sayacın kendi kendine ilerlemeyi bıraktığı yerdir.',
  },
  {
    kod: 'KALIBRASYON_3',
    basamak: 3,
    en: 'THE LONG PATIENCE',
    tr: 'UZUN SABIR',
    saatlikP1x: 500_000,
    bedelP1x: 500_000_000,
    zincirHedefi: 400,
    kanal: 'ZINCIR',
    kanalKaniti: 'UserMissionProgress.dailyChainCount + memoryCore havuz düşümü',
    loreEn: 'Four hundred chains. The rate stops here; the proof does not.',
    loreTr: 'Dört yüz zincir. Oran burada durur; kanıt durmaz.',
  },
] as const;

// ─── Slotlar ─────────────────────────────────────────────────────────────────

export interface SeferSlotu extends IcerikParcasi {
  readonly sira: number;
  /** Açılış koşulunun insan dili — ekranda AYNEN yazılır. */
  readonly acilisEn: string;
  readonly acilisTr: string;
}

/**
 * ÜÇ SLOT — hiçbiri satılmaz. Ek slot gerçek parayla da GOLD'la da alınmaz;
 * *"erteleme kolaylığı satılamaz"* maddesinin slot karşılığı budur: paralel
 * kapasite satmak, kazanılmamış bir hızı satmaktır.
 */
export const SEFER_SLOTLARI: readonly SeferSlotu[] = [
  {
    kod: 'SLOT_1',
    sira: 1,
    en: 'FIRST SLOT',
    tr: 'BİRİNCİ YUVA',
    kanal: 'STREAK',
    kanalKaniti: 'mission.progress.service.ts#recordActivity → currentStreak ≥ 1',
    acilisEn: 'Open on the first day of your streak.',
    acilisTr: "Streak'in ilk gününde açılır.",
  },
  {
    kod: 'SLOT_2',
    sira: 2,
    en: 'SECOND SLOT',
    tr: 'İKİNCİ YUVA',
    kanal: 'EARNED_RANK',
    kanalKaniti: 'lfa-leaderboard-reward.worker.ts#REWARD_TABLE (rank ≤ 25)',
    acilisEn: 'Open once the daily board has paid you — rank 25 or better.',
    acilisTr: 'Günlük tablo sana bir kez ödediğinde açılır — 25 ve üstü.',
  },
  {
    kod: 'SLOT_3',
    sira: 3,
    en: 'THIRD SLOT',
    tr: 'ÜÇÜNCÜ YUVA',
    kanal: 'ZINCIR',
    kanalKaniti: 'KALIBRASYON_2 tamamlandığında (zincir sayacı)',
    acilisEn: 'Open at the middle of the loop.',
    acilisTr: 'Döngünün ortasında açılır.',
  },
] as const;

// ─── Ekran metinleri ─────────────────────────────────────────────────────────

/**
 * EKRAN METİNLERİ — her biri EN kanonik + TR parite.
 *
 * ⚠ SAHTE ACİLİYET YOK: bu sözlükte geri sayım, "son şans", "kaçırma", "acele"
 *   dili YOKTUR ve nöbet (yasa S8) yasak sözlüğü tarar. Ekran KALAN SÜREYİ
 *   tıklatan bir sayaçla değil, MUTLAK DÖNÜŞ SAATİYLE söyler — bu hem dürüst
 *   (sayı bir geçmiş/gelecek olgusudur, yanıp sönen bir baskı değil) hem de
 *   bedavadır (saniyede bir yeniden çizen sayaç ana iş parçacığı ister).
 */
export const SEFER_METINLERI = {
  baslikEn: 'THE OUTBOUND',
  baslikTr: 'GİDİŞ',

  /** Seçim yüzeyi. */
  gonderEn: 'SEND IT OUT',
  gonderTr: 'GÖNDER',

  /** Kurulumdan çekilirken gösterilen bedel başlığı — altında gerçek rakamlar. */
  bedelBaslikEn: 'WHAT YOU GIVE UP',
  bedelBaslikTr: 'GÖZDEN ÇIKARDIĞIN',

  /** Satın alınmış teçhizat seçilemez — ve sebebi GİZLENMEZ, yazılır (KARAR 120 b; Blok 400). */
  satinAlinmisRetEn: 'Bought gear does not go out. Only what you won.',
  satinAlinmisRetTr: 'Satın alınmış teçhizat gönderilmez. Yalnız kazandığın gider.',

  /** Tüketilen eşya (GOLD · scroll) yola çıkmaz — feragati yok, bedeli sıfır olurdu (KARAR 125; Blok 410). */
  tuketilirRetEn: 'Spent items do not go out. The road takes only gear.', // KARAR 131 (c): bedel «spent»; «Consumables» 0
  tuketilirRetTr: 'Harcanan eşya gönderilmez. Yol yalnız teçhizat alır.', // onay 96 DÜZELT: bu rolün TR sözü «harcanır» (KARAR 57) · Onay 293: «sefere girmez» → «gönderilmez» (KARAR 44 b)

  /** Teçhizat olmayan eşya (SK kozmetiği · oyunsuz kod) yola çıkmaz (KARAR 124 + 125; Blok 410c). */
  techizatDegilRetEn: 'The road takes only gear.',
  techizatDegilRetTr: 'Yol yalnız teçhizat alır.',

  /** Boş durum: yol kapalı değil, elin boş. Fark ekranda yazılır. Nesne teçhizat / gear (KARAR 124; Blok 408).
   *  Genel «tablo» — «günlük» yalnız slot 2'nin kendi sözünde (onay 98 §D-1; Blok 417). */
  bosDurumEn:
    'Nothing to send out yet. The road takes only what you won — gear dropped in LFA, or gear the board paid you.',
  bosDurumTr:
    "Gönderecek teçhizat yok. Yol yalnız kazandığını alır: LFA'da düşen ya da tablonun ödediği teçhizat.",

  /** Dönüş olayı. */
  donusBaslikEn: 'RETURNED',
  donusBaslikTr: 'DÖNDÜ',
  donusAltEn: '{saat} hours without it. This is what the absence paid.',
  donusAltTr: '{saat} saat onsuz. Yokluğun ödediği bu.',
  /** Çoğul `one` biçimi (Blok 166; `SEFER_COGUL`): {saat} === 1. TR'de sayıdan sonra ad tekil → TR aynı. */
  donusAltBirEn: '{saat} hour without it. This is what the absence paid.',
  donusAltBirTr: '{saat} saat onsuz. Yokluğun ödediği bu.',

  /** Kırılım satırları — üç kazanılmış girdi, üçü de rakamla. */
  kirilimKademeEn: 'TIER',
  kirilimKademeTr: 'KADEME',
  kirilimSeriEn: 'STREAK',
  kirilimSeriTr: 'STREAK',
  kirilimSiralamaEn: 'RANK',
  kirilimSiralamaTr: 'SIRALAMA',
  kirilimTabanEn: 'BASE RATE',
  kirilimTabanTr: 'TABAN ORAN',

  /** Mutlak dönüş saati (geri sayım DEĞİL). */
  donusSaatiEn: 'BACK AT',
  donusSaatiTr: 'DÖNÜŞ',

  /** Kalibrasyon yüzeyi. */
  kalibrasyonBaslikEn: 'CALIBRATION',
  kalibrasyonBaslikTr: 'KALİBRASYON',
  kalibrasyonSayacEn: '{atilan} / {hedef} chains',
  kalibrasyonSayacTr: '{atilan} / {hedef} zincir',
  /** Çoğul `one` biçimi (Blok 166; `SEFER_COGUL`): {hedef} === 1. */
  kalibrasyonSayacBirEn: '{atilan} / {hedef} chain',
  kalibrasyonSayacBirTr: '{atilan} / {hedef} zincir',
  kalibrasyonGoldRetEn: 'Gold does not move this counter. Chains do.',
  kalibrasyonGoldRetTr: 'Bu sayacı altın ilerletmez. Zincir ilerletir.',
} as const;

/**
 * ÇOĞUL (Blok 166; i18n kataloğundaki `_one/_other` kuralının ham sözlük hâli).
 * Ad → sayıyı söyleyen yer tutucu. `<ad>En/Tr` = `other` biçimi (iOS bugün
 * onu okur, alan adları değişmez); `<ad>BirEn/BirTr` = `one` biçimi, yer
 * tutucunun değeri === 1 iken gösterilir (EN `Intl.PluralRules('en')` 'one').
 * TR'de sayıdan sonra ad tekildir: `BirTr` = `Tr` bayt bayt.
 */
export const SEFER_COGUL = {
  donusAlt: 'saat',
  kalibrasyonSayac: 'hedef',
} as const;

// ─── Kopyalanmayanlar ────────────────────────────────────────────────────────

export interface Kopyalanmayan {
  readonly kod: string;
  /** Referanstaki hâli — MEKANİZMA olarak tarif edilir, özel adla DEĞİL. */
  readonly referanstakiHal: string;
  /** Niye almadık. */
  readonly gerekce: string;
}

/**
 * ALMADIĞIMIZ — her üretim bu gerekçeyi taşır.
 * Referansın IP'si (özel ad · ikonografi · sahne · sekme adları) ASLA alınmaz;
 * alınan tek şey "sahadan çekilen birim orana dönüşür" mekanizmasıdır.
 */
export const KOPYALANMAYANLAR: readonly Kopyalanmayan[] = [
  {
    kod: 'SURE_SATISI',
    referanstakiHal: 'Süre kısaltan jetonlar ayrı bir mağaza sekmesidir; yükseltme saatlerce bekletir.',
    gerekce:
      'Erteleme kolaylığı satılamaz (streak-freeze yasağıyla AYNI madde). Bizde mekanikte ZAMAN yoktur: kalibrasyon bir sayaçtır, sayacı yalnız zincir doldurur.',
  },
  {
    kod: 'HEMEN_BITIR',
    referanstakiHal: '"Hemen bitir" paketi bekleyişi parayla kapatır.',
    gerekce: 'Bedeli kaldırmak kararı da kaldırır. Bedelsiz konuşlandırma sahte kıtlıktır.',
  },
  {
    kod: 'EK_SLOT_SATISI',
    referanstakiHal: 'Ek görev/işçi slotu satın alınır.',
    gerekce:
      'Paralel kapasite satmak kazanılmamış hızı satmaktır; üç slotun üçü de seri/sıralama/zincir ile açılır.',
  },
  {
    kod: 'TAVAN_SATISI',
    referanstakiHal: 'Depo/tavan yükseltmesi satılır; yokluk ürünleştirilir.',
    gerekce:
      'MAX_OFFLINE_HOURS = 12 sabit kalır. Tavanı satmak yokluğu satmaktır — oran kazanımla yükselir, tavan yükselmez.',
  },
  {
    kod: 'KAYBEDIYORSUN_DILI',
    referanstakiHal: 'Dolan tavan geri sayan kırmızı bir uyarıyla "kaybediyorsun" der.',
    gerekce:
      'tycoon.service.ts\'in kendi kayıtlı kararı: "capped bir ACİLİYET KALDIRACI DEĞİLDİR". Tavan dürüstçe yazılır, baskı üretilmez.',
  },
  {
    kod: 'IP_ADLARI',
    referanstakiHal: 'Tesis adları, izometrik üs sahnesi, birim sekmesi adları.',
    gerekce:
      'Özel ad · ikonografi · sahne ASLA taşınmaz. Bizim dilimiz: odak · sabır · zincir · eşik · döngünün ortası.',
  },
] as const;
