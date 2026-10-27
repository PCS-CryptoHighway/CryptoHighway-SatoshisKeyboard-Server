/**
 * KAVŞAK HARİTASI — sezon rayının ÇATAL sözleşmesi.
 * (F21.6 hattı · kavsak-haritasi · 2026-09-10)
 *
 * ═══ NE ÜRETİYOR ═══════════════════════════════════════════════════════════
 * İlerleme bir LİSTEDE değil bir HARİTADA durur. Harita çatallanır; çatalda
 * seçmek bir şeyden VAZGEÇMEKTİR. Ve çatalı açan şey zaman ya da para değil,
 * GEÇİLEN BİR SINAVDIR.
 *
 * ═══ 🔴 BUGÜNKÜ HÂL: KAVŞAK ÇİZİLİ AMA BOŞ (ölçüm) ═════════════════════════
 * `HighwayPassView.swift` içinde `tollMarker` şunu tanımlıyor:
 *     let isInterchange = tier % 5 == 0
 * ve bu değişkenin TEK kullanımı ÜÇ GÖRSEL ÖZELLİKTİR: `lineWidth`,
 * `width/height`, `font size`. Yani her 5. kademede BÜYÜYEN BİR DAİRE var,
 * ardında hiçbir karar yok. Bu dosya o dairenin arkasına kararı koyar.
 *
 * ═══ 🔴 ÖLÇÜM DÜZELTMESİ: ÇATAL SAYISI 10 DEĞİL 9 ══════════════════════════
 * `tier % 5 == 0` elli kademede ON düğüm işaretler. Ama SON düğüm (tier 50)
 * aynı satırda `isFinish` de olur ve ARDINDA SEGMENT YOKTUR: orada açılacak
 * bir çatal, ödeyeceği beş düğümü olmayan bir vaattir. Dolayısıyla kavşaklar
 * 5..45 arasıdır ⇒ DOKUZ çatal, 9 × 5 = 45 düğüm (tier 6..50 tam kapanır).
 * Tier 1–5 çatalsız DÜZ YOLDUR; tier 50 damalı bayraktır, çatal değil.
 *
 * ═══ SIFIR YENİ EKONOMİ ════════════════════════════════════════════════════
 * Rota MİKTARA DOKUNMAZ. Segmentin ödeme miktarı (deltaGold + item adedi)
 * sezonun kendi tohumundan gelir ve bu dosyada HİÇ YOKTUR: rota yalnız
 * `itemCode`u canlı allowlist içinden seçer. Bu yüzden:
 *   · hiçbir rota diğerinden DAHA ÇOK ödemez (yapısal, iddia değil),
 *   · hiçbir rota GÜÇ vermez (ödül TÜRÜ değişir, ödül MİKTARI değil),
 *   · "skor satın alınamaz" ve "pay-to-win yapısal imkânsız" delinemez.
 * Bu dosyada `fiyat/price/sku/cost/adet/quantity/miktar` biçimli bir alan
 * bulunması nöbeti (YASA-C2) kırar.
 *
 * ═══ SATILMAZ ══════════════════════════════════════════════════════════════
 * Kavşağı para AÇMAZ. Premium şeridin bugünkü `pushPurchase` davranışı çatala
 * TAŞINMAZ; çatal yalnız ÜCRETSİZ hatta ve yalnız HXP + geçilen sınavla doğar.
 * Sınav ödeyene KOLAYLAŞMAZ, tekrarı SATILMAZ: atlama jetonu · kademe satın
 * alma · "sınavı geç" paketi · ekstra deneme hakkı YOKTUR.
 * Ücretsiz şeritte biriken kademe ÜCRETSİZ ŞERİTTE tahsil edilir.
 *
 * ═══ LFA DONUK ═════════════════════════════════════════════════════════════
 * Sınav LFA’nın kalıcı kaydını yalnız OKUR (`UserMissionProgress`). Hiçbir
 * satır combo/drop/tier/sıralama/quantum/pasif matematiğine dokunmaz, hiçbiri
 * çarpan üretmez, LFA’ya hiçbir şey YAZMAZ. Kavşak LFA’nın ETRAFINDA durur.
 *
 * ═══ EŞİK UYDURULMAZ ═══════════════════════════════════════════════════════
 * Sınav ŞARTININ BİÇİMİ bugün kesindir (üç canlı sütundan biri); SAYISI
 * ölçüme borçludur. Ölçülmemiş eşik `null` doğar, ekrana `{esik}` yer
 * tutucusuyla çıkar ve YAYINA HAZIR değildir. Ölçüm aleti:
 * `scripts/kavsak-esik-olcumu.ts` (yüzdelikler; ham ortalama DEĞİL).
 *
 * NÖBET: tests/season/kavsak-haritasi.test.ts (9 yasa, mutasyon-kanıtlı)
 * EMSAL: src/features/user/item/kanit-raflari.katalog.ts (aynı dalga, aynı
 *        şekil: kanal + çapa + görsel dil + ölçülmemişi `null` bırakma).
 */

import { SEASON_MAX_TIER, SEASON_XP_PER_TIER } from './season.config';

/** Kazanılan ile satın alınan ASLA aynı dili paylaşmaz. */
export type GorselDil = 'brandGold' | 'notr';

/** Kod çapası: iddianın NEREDE ve HANGİ ROLLE durduğu. */
export interface KanalCapasi {
  /** Hangi depo — sunucu çapaları her ortamda, iOS çapaları yalnız iOS deposu erişilebilirken doğrulanır. */
  depo: 'sunucu' | 'ios';
  /** Depo köküne göre yol. */
  dosya: string;
  /** Aranan sembol — yorumlar AYIKLANDIKTAN sonra aranır. */
  sembol: string;
  /** `tanim` = burada tanımlı · `cagri` = burada kullanılıyor. */
  rol: 'tanim' | 'cagri';
}

export interface IkiDil {
  /** EN kanonik. */
  en: string;
  /** TR paritesi. */
  tr: string;
}

/**
 * Sınavın ölçüsü — ÜÇ CANLI SÜTUNDAN BİRİ. Uydurma bir dördüncüsü yok:
 * üçü de `UserMissionProgress` üzerinde yaşıyor ve üçünü de LFA’nın kendi
 * temiz (“biyolojik”) dalı yazıyor.
 */
export type SinavOlcusu = 'bestPeakAps' | 'longestChainCount' | 'currentStreak';

/** Eşiğin hâli — ölçülmemiş sayı ekrana ÇIKMAZ. */
export type EsikDurumu = 'OLCULDU' | 'PARK-OLCUM';

export interface GiseSinavi {
  /** Hangi canlı sütun okunur. */
  olcu: SinavOlcusu;
  /** Sütunun şema çapası + yazan canlı yol. */
  capalar: readonly KanalCapasi[];
  /**
   * Eşik değeri. ÖLÇÜLMEDİYSE `null` — ve o hâlde şart cümlesi `{esik}` yer
   * tutucusuyla yazılır, hiçbir rakam ekrana sızmaz.
   */
  esik: number | null;
  esikDurumu: EsikDurumu;
  /** Eşiğin dayanağı ya da NEDEN ölçülemediği — boş olamaz. */
  esikGerekce: string;
  /** Kilitli kavşakta görünen şart cümlesi. */
  sart: IkiDil;
}

export interface Rota {
  kod: string;
  adEN: string;
  adTR: string;
  /** EN kanonik mantra — doktrin damgası, çevrilmez. */
  mantraEN: string;
  loreEN: string;
  loreTR: string;
  /**
   * Segmentin item yuvasının ÖDEME KODU. Yalnız canlı allowlist’ten
   * (`BASIC_CONSUMABLE_CODES`) seçilir — miktar bu dosyanın konusu DEĞİLDİR.
   */
  odemeKodu: string;
  /** Rotanın besleyici kanalı. */
  kanal: string;
  capalar: readonly KanalCapasi[];
  /** Yapısal: rota GÜÇ vermez. */
  guc: 'YOK';
  /** Kazanılan dil. Rota satılamaz, dolayısıyla nötr dil kullanamaz. */
  gorselDil: GorselDil;
  satinAlinabilir: false;
}

export interface Kavsak {
  kod: string;
  /** Çatalın durduğu kademe (5..45, beşin katı). */
  tier: number;
  adEN: string;
  adTR: string;
  mantraEN: string;
  loreEN: string;
  loreTR: string;
  /** Bu çatalın ödediği segment — [ilk, son] kademe. */
  segment: readonly [number, number];
  sinav: GiseSinavi;
  /** Kavşakta açılan rotalar (kod referansı — tek kaynak `ROTALAR`). */
  rotaKodlari: readonly string[];
  /** Kilitliyken görünen boş hâl — teselli değil, DÜRÜST hâl. */
  bosDurum: IkiDil;
}

/* ═════════════════════════════════════════════════════════════════════════
 * ARİTMETİK — TEK KAYNAKTAN TÜRETİLİR, ELLE YAZILMAZ
 * ═════════════════════════════════════════════════════════════════════════ */

/**
 * Çatal aralığı. Kaynağı iOS’un kendi cümlesidir: `tier % 5 == 0`.
 * ⚠ Bu sayı burada İCAT EDİLMEDİ; nöbet onu iOS kaynağından okuyup karşılaştırır
 * (iOS deposu erişilebilir olduğunda) ve HER ZAMAN sunucu aritmetiğiyle çapraz
 * doğrular: SEASON_MAX_TIER / KAVSAK_ARALIGI - 1 = kavşak sayısı.
 */
export const KAVSAK_ARALIGI = 5;

/** Segmentin boyu = çatal aralığı. Çatal, ARDINDAKİ beş düğümü ödetir. */
export const SEGMENT_UZUNLUGU = KAVSAK_ARALIGI;

/**
 * İlk kavşağa kadarki HXP — TÜRETİLİR (5 × 400 = 2.000).
 * `400` bir tercih değil S1 ölçümünün dayattığı düzeltmedir; bu yüzden
 * kopyalanmaz, `season.config.ts`ten okunur.
 */
export const KAVSAK_HXP = KAVSAK_ARALIGI * SEASON_XP_PER_TIER;

/** Sezon başına çatal sayısı — son kademe çatal DEĞİLDİR, o yüzden bir eksik. */
export const KAVSAK_SAYISI = SEASON_MAX_TIER / KAVSAK_ARALIGI - 1;

/**
 * ÖDÜL ALLOWLIST — canlı `BASIC_CONSUMABLE_CODES`in aynısı.
 *
 * İki canlı yerde AYNI liste yaşıyor (`lfa.drop.ts` ve
 * `lfa-leaderboard-reward.worker.ts`) ve ikisi de GÜÇ TAŞIMAYAN sarf
 * kalemleridir. Nöbet bu üçlüyü iki kaynaktan da AYIKLAYIP karşılaştırır:
 * biri değişirse katalog sessizce ayrışamaz.
 *
 * ⚠ `APS_MASTER` · `OMEGATSU_MASTER` · `ULTIMATE_MASTER` gibi ustalık
 * kalemleri BİLEREK DIŞARIDA: onlar pasif/güç eksenidir ve bir rotanın ödülü
 * olurlarsa rota seçmek GÜÇ seçmek olurdu.
 */
export const ODUL_ALLOWLIST = [
  'GOLD',
  'REFINEMENT_BOOST_SCROLL',
  'REFINEMENT_COPY_SCROLL',
] as const;

/* ═════════════════════════════════════════════════════════════════════════
 * ROTALAR — üç ödeme TÜRÜ, tek miktar
 *
 * Üçü de aynı yuvayı, aynı miktarı, aynı kademede öder. Fark yalnız NE
 * aldığındır. Bu yüzden çatal bir “güç seçimi” değil bir İHTİYAÇ BEYANIDIR:
 * oyuncu neye ihtiyacı olduğunu söyler ve karşılığında başka bir şeyden
 * VAZGEÇER. Vazgeçmenin olmadığı yerde seçim de yoktur.
 * ═════════════════════════════════════════════════════════════════════════ */

const VAULT_ROTASI: Rota = {
  kod: 'route_vault',
  adEN: 'VAULT ROUTE',
  adTR: 'KASA ROTASI',
  mantraEN: 'WEIGHT IS THE SLOWEST KIND OF PATIENCE.',
  loreEN:
    'The vault route pays in weight. Nothing it gives you can be swung at ' +
    'anything; it only sits there and waits to become a decision later. ' +
    'Players who take this route are not choosing power. They are choosing ' +
    'to keep the question open.',
  loreTR:
    'Kasa rotası ağırlıkla öder. Verdiği hiçbir şey bir yere savrulamaz; ' +
    'yalnız durur ve sonra bir karara dönüşmeyi bekler. Bu rotayı seçen ' +
    'oyuncu güç seçmiyor — soruyu açık tutmayı seçiyor.',
  odemeKodu: 'GOLD',
  kanal: 'Highway Pass · segment item yuvası',
  capalar: [
    {
      depo: 'sunucu',
      dosya: 'src/features/season/season.service.ts',
      sembol: 'claimReward',
      rol: 'tanim',
    },
    {
      depo: 'sunucu',
      dosya: 'src/features/lfa/lfa.drop.ts',
      sembol: 'BASIC_CONSUMABLE_CODES',
      rol: 'tanim',
    },
  ],
  guc: 'YOK',
  gorselDil: 'brandGold',
  satinAlinabilir: false,
};

const FORGE_ROTASI: Rota = {
  kod: 'route_forge',
  adEN: 'REFORGE ROUTE',
  adTR: 'REFORGE ROTASI',
  mantraEN: 'HEAT IS SPENT THE DAY IT ARRIVES.',
  loreEN:
    'The Reforge route pays in heat. It is the impatient road, and it says so ' +
    'out loud: what you take here is meant to be used, not held. Ten ' +
    'guaranteed steps are waiting for it and none of them are a gamble.',
  loreTR:
    'Reforge rotası ısıyla öder. Sabırsız yoldur ve bunu açıkça söyler: buradan ' +
    'aldığın şey saklanmak için değil kullanılmak içindir. Onu bekleyen on ' +
    'garantili adım var ve hiçbiri kumar değil.',
  odemeKodu: 'REFINEMENT_BOOST_SCROLL',
  kanal: 'Highway Pass · segment item yuvası',
  capalar: [
    {
      depo: 'sunucu',
      dosya: 'src/features/season/season.service.ts',
      sembol: 'claimReward',
      rol: 'tanim',
    },
    {
      depo: 'sunucu',
      dosya: 'src/workers/lfa-leaderboard-reward.worker.ts',
      sembol: 'BASIC_CONSUMABLE_CODES',
      rol: 'tanim',
    },
  ],
  guc: 'YOK',
  gorselDil: 'brandGold',
  satinAlinabilir: false,
};

const ECHO_ROTASI: Rota = {
  kod: 'route_echo',
  adEN: 'ECHO ROUTE',
  adTR: 'YANKI ROTASI',
  mantraEN: 'A RESULT YOU CAN REPEAT WAS NEVER LUCK.',
  loreEN:
    'The echo route pays in repetition. It does not make the outcome better; ' +
    'it makes the outcome sayable twice. That is the whole difference between ' +
    'something that happened to you and something you own.',
  loreTR:
    'Yankı rotası tekrarla öder. Sonucu daha iyi yapmaz; sonucu iki kez ' +
    'söylenebilir yapar. Başına gelen bir şeyle sahip olduğun bir şey ' +
    'arasındaki fark tam olarak budur.',
  odemeKodu: 'REFINEMENT_COPY_SCROLL',
  kanal: 'Highway Pass · segment item yuvası',
  capalar: [
    {
      depo: 'sunucu',
      dosya: 'src/features/season/season.service.ts',
      sembol: 'claimReward',
      rol: 'tanim',
    },
    {
      depo: 'sunucu',
      dosya: 'src/features/lfa/lfa.drop.ts',
      sembol: 'BASIC_CONSUMABLE_CODES',
      rol: 'tanim',
    },
  ],
  guc: 'YOK',
  gorselDil: 'brandGold',
  satinAlinabilir: false,
};

export const ROTALAR: readonly Rota[] = [VAULT_ROTASI, FORGE_ROTASI, ECHO_ROTASI] as const;

/* ═════════════════════════════════════════════════════════════════════════
 * SINAV ÇAPALARI — üç canlı sütun, üç canlı yazan yol
 * ═════════════════════════════════════════════════════════════════════════ */

const SEMA_CAPASI: KanalCapasi = {
  depo: 'sunucu',
  dosya: 'prisma/schema.prisma',
  sembol: 'UserMissionProgress',
  rol: 'tanim',
};

const YAZAN_YOL_CAPASI: KanalCapasi = {
  depo: 'sunucu',
  dosya: 'src/features/mission/mission.progress.service.ts',
  sembol: 'recordActivity',
  rol: 'tanim',
};

const LFA_OKUMA_CAPASI: KanalCapasi = {
  depo: 'sunucu',
  dosya: 'src/features/lfa/lfa.socket.ts',
  sembol: 'recordActivity',
  rol: 'cagri',
};

const SINAV_CAPALARI: KanalCapasi[] = [SEMA_CAPASI, YAZAN_YOL_CAPASI, LFA_OKUMA_CAPASI];

/**
 * Ölçülmemiş eşiğin ORTAK gerekçesi. Üç sütunun da dağılımı bu oturumda
 * ölçülemedi: prod DB erişimi YOK ve elimizdeki tek prod sayısı EN İYİ
 * oyuncunun hızıdır (S2’nin 6. gününde 8.840 HXP) — medyan değil. Bu deponun
 * kayıtlı kusuru tam olarak donmuş/bayat TEK SAYIYLA hüküm vermektir.
 *
 * ⚠ Ve kodda duran tek APS sayısı (`lfa.flag-sebep.ts` → 140) bir HİLE
 * eşiğidir, bir BAŞARI eşiği değil: sınava kopyalanması yasaktır.
 */
const ESIK_GEREKCE_ORTAK =
  'ÖLÇÜLMEDİ: dağılım yok. Aletle ölçülür — scripts/kavsak-esik-olcumu.ts ' +
  '(p50/p75/p90, sıfır-olmayan satırlar üzerinden; ham ortalama DEĞİL). ' +
  'Kodda duran 140 APS bir HİLE eşiğidir (lfa.flag-sebep.ts), başarı eşiği ' +
  'değil — sınava kopyalanamaz.';

function sinav(olcu: SinavOlcusu, sart: IkiDil): GiseSinavi {
  return {
    olcu,
    capalar: SINAV_CAPALARI,
    esik: null,
    esikDurumu: 'PARK-OLCUM',
    esikGerekce: ESIK_GEREKCE_ORTAK,
    sart,
  };
}

const BOS_DURUM_KILITLI: IkiDil = {
  en: 'THE FORK IS CLOSED. THE TRIAL IS OPEN.',
  tr: 'ÇATAL KAPALI. SINAV AÇIK.',
};

const BOS_DURUM_DUZ: IkiDil = {
  en: 'NO FORK OPEN YET. THE ROAD RUNS STRAIGHT AND STILL PAYS.',
  tr: 'HENÜZ AÇIK ÇATAL YOK. YOL DÜZ GİDİYOR VE YİNE DE ÖDÜYOR.',
};

/* ═════════════════════════════════════════════════════════════════════════
 * DOKUZ KAVŞAK
 *
 * Ölçü sırası PEAK → CHAIN → RETURN olarak döner: üç ölçü de ÜÇER kez
 * kullanılır ve ardışık iki kavşak asla aynı ölçüyü istemez. Sebep tek bir
 * cümle: bir sezon boyunca aynı sınavı dokuz kez vermek bir sınav değil bir
 * VERGİDİR.
 * ═════════════════════════════════════════════════════════════════════════ */

export const KAVSAKLAR: readonly Kavsak[] = [
  {
    kod: 'interchange_05',
    tier: 5,
    adEN: 'FIRST FORK',
    adTR: 'İLK ÇATAL',
    mantraEN: 'THE ROAD SPLITS WHERE YOU DO.',
    loreEN:
      'Five markers in, the asphalt stops agreeing with itself. Nothing here ' +
      'is harder than what you already did — it is only the first place the ' +
      'road asks you to leave something behind.',
    loreTR:
      'Beş işaretten sonra asfalt kendisiyle anlaşmayı bırakır. Buradaki ' +
      'hiçbir şey zaten yaptığından zor değil — burası yalnız yolun sana ilk ' +
      'kez bir şeyi geride bırakmanı söylediği yer.',
    segment: [6, 10],
    sinav: sinav('bestPeakAps', {
      en: 'REACH A PEAK OF {esik} APS ONCE.',
      tr: 'BİR KEZ {esik} APS TEPESİNE ÇIK.',
    }),
    rotaKodlari: ['route_vault', 'route_forge', 'route_echo'],
    bosDurum: BOS_DURUM_KILITLI,
  },
  {
    kod: 'interchange_10',
    tier: 10,
    adEN: 'THE NARROW',
    adTR: 'DARALMA',
    mantraEN: 'NARROW IS NOT SMALLER. NARROW IS EXACT.',
    loreEN:
      'The lane tightens and the margin for a sloppy tap disappears. Nobody ' +
      'is watching this stretch, which is exactly why it counts.',
    loreTR:
      'Şerit daralır ve özensiz bir dokunuşun payı yok olur. Bu düzlüğü kimse ' +
      'izlemiyor — tam da bu yüzden sayılıyor.',
    segment: [11, 15],
    sinav: sinav('longestChainCount', {
      en: 'HOLD A CHAIN OF {esik} WITHOUT BREAKING IT.',
      tr: 'KIRMADAN {esik} ZİNCİR SÜRDÜR.',
    }),
    rotaKodlari: ['route_vault', 'route_forge', 'route_echo'],
    bosDurum: BOS_DURUM_KILITLI,
  },
  {
    kod: 'interchange_15',
    tier: 15,
    adEN: 'SECOND CLIMB',
    adTR: 'İKİNCİ TIRMANIŞ',
    mantraEN: 'THE SECOND TIME IS THE ONE THAT PROVES IT.',
    loreEN:
      'Anyone can arrive once. The second climb is the one that separates a ' +
      'good day from a practice.',
    loreTR:
      'Bir kez varmayı herkes yapar. İyi bir günü bir pratikten ayıran şey ' +
      'ikinci tırmanıştır.',
    segment: [16, 20],
    sinav: sinav('currentStreak', {
      en: 'RETURN {esik} DAYS IN A ROW.',
      tr: 'ÜST ÜSTE {esik} GÜN GERİ DÖN.',
    }),
    rotaKodlari: ['route_vault', 'route_forge', 'route_echo'],
    bosDurum: BOS_DURUM_KILITLI,
  },
  {
    kod: 'interchange_20',
    tier: 20,
    adEN: 'MIDDLE OF THE LOOP',
    adTR: 'DÖNGÜNÜN ORTASI',
    mantraEN: 'THE MIDDLE IS WHERE THE STORY STOPS HELPING.',
    loreEN:
      'The beginning had novelty and the end will have arrival. The middle has ' +
      'neither, and it is the only part that ever taught anyone anything.',
    loreTR:
      'Başlangıçta yenilik vardı, sonda varış olacak. Ortada ikisi de yok — ve ' +
      'bugüne kadar kimseye bir şey öğretmiş tek bölüm orası.',
    segment: [21, 25],
    sinav: sinav('bestPeakAps', {
      en: 'REACH A PEAK OF {esik} APS ONCE.',
      tr: 'BİR KEZ {esik} APS TEPESİNE ÇIK.',
    }),
    rotaKodlari: ['route_vault', 'route_forge', 'route_echo'],
    bosDurum: BOS_DURUM_KILITLI,
  },
  {
    kod: 'interchange_25',
    tier: 25,
    adEN: 'HALF ROAD',
    adTR: 'YOLUN YARISI',
    mantraEN: 'HALF IS A MEASUREMENT, NOT A REST.',
    loreEN:
      'Half the markers are behind you. The road does not care, and neither ' +
      'should the number — what is behind you was already collected.',
    loreTR:
      'İşaretlerin yarısı arkanda. Yolun umurunda değil, sayının da olmamalı — ' +
      'arkanda kalan zaten toplandı.',
    segment: [26, 30],
    sinav: sinav('longestChainCount', {
      en: 'HOLD A CHAIN OF {esik} WITHOUT BREAKING IT.',
      tr: 'KIRMADAN {esik} ZİNCİR SÜRDÜR.',
    }),
    rotaKodlari: ['route_vault', 'route_forge', 'route_echo'],
    bosDurum: BOS_DURUM_KILITLI,
  },
  {
    kod: 'interchange_30',
    tier: 30,
    adEN: 'THE QUIET STRETCH',
    adTR: 'SESSİZ DÜZLÜK',
    mantraEN: 'QUIET IS THE SOUND OF NOTHING BEING SOLD TO YOU.',
    loreEN:
      'No lights, no signage, no reason to be here except the one you brought. ' +
      'This is the stretch that decides who is still driving in three weeks.',
    loreTR:
      'Işık yok, tabela yok, kendi getirdiğinden başka burada olmak için sebep ' +
      'yok. Üç hafta sonra kimin hâlâ yolda olduğunu bu düzlük belirler.',
    segment: [31, 35],
    sinav: sinav('currentStreak', {
      en: 'RETURN {esik} DAYS IN A ROW.',
      tr: 'ÜST ÜSTE {esik} GÜN GERİ DÖN.',
    }),
    rotaKodlari: ['route_vault', 'route_forge', 'route_echo'],
    bosDurum: BOS_DURUM_KILITLI,
  },
  {
    kod: 'interchange_35',
    tier: 35,
    adEN: 'THE HELD LINE',
    adTR: 'TUTULAN HAT',
    mantraEN: 'HOLDING IS AN ACTION. IT JUST LOOKS LIKE NOTHING.',
    loreEN:
      'Everything above this marker was held, not won. Held things are the ' +
      'only ones nobody can hand you.',
    loreTR:
      'Bu işaretin üstündeki her şey kazanılmadı, TUTULDU. Tutulan şeyler, ' +
      'kimsenin sana uzatamayacağı tek şeylerdir.',
    segment: [36, 40],
    sinav: sinav('bestPeakAps', {
      en: 'REACH A PEAK OF {esik} APS ONCE.',
      tr: 'BİR KEZ {esik} APS TEPESİNE ÇIK.',
    }),
    rotaKodlari: ['route_vault', 'route_forge', 'route_echo'],
    bosDurum: BOS_DURUM_KILITLI,
  },
  {
    kod: 'interchange_40',
    tier: 40,
    adEN: 'THE LONG TURN',
    adTR: 'UZUN VİRAJ',
    mantraEN: 'A LONG TURN IS A STRAIGHT LINE THAT REFUSED TO PANIC.',
    loreEN:
      'The exit is visible from here and that is the danger. Nothing ends ' +
      'because you can see the end.',
    loreTR:
      'Çıkış buradan görünüyor ve asıl tehlike bu. Sonu görebiliyor olman ' +
      'hiçbir şeyi bitirmez.',
    segment: [41, 45],
    sinav: sinav('longestChainCount', {
      en: 'HOLD A CHAIN OF {esik} WITHOUT BREAKING IT.',
      tr: 'KIRMADAN {esik} ZİNCİR SÜRDÜR.',
    }),
    rotaKodlari: ['route_vault', 'route_forge', 'route_echo'],
    bosDurum: BOS_DURUM_KILITLI,
  },
  {
    kod: 'interchange_45',
    tier: 45,
    adEN: 'LAST FORK',
    adTR: 'SON ÇATAL',
    mantraEN: 'THE LAST CHOICE IS THE ONE YOU CANNOT SPEND LATER.',
    loreEN:
      'Five markers remain and there is no sixth road behind them. Whatever ' +
      'you leave here, you leave for good — and the season will hand it back ' +
      'to you free when it turns.',
    loreTR:
      'Beş işaret kaldı ve arkalarında altıncı bir yol yok. Burada ne ' +
      'bırakırsan temelli bırakırsın — ve sezon dönünce oyun onu sana bedelsiz ' +
      'geri verecek.',
    segment: [46, 50],
    sinav: sinav('currentStreak', {
      en: 'RETURN {esik} DAYS IN A ROW.',
      tr: 'ÜST ÜSTE {esik} GÜN GERİ DÖN.',
    }),
    rotaKodlari: ['route_vault', 'route_forge', 'route_echo'],
    bosDurum: BOS_DURUM_KILITLI,
  },
] as const;

/* ═════════════════════════════════════════════════════════════════════════
 * HARİTANIN BAŞLIĞI
 * ═════════════════════════════════════════════════════════════════════════ */

export const HARITA = {
  adEN: 'THE INTERCHANGE MAP',
  adTR: 'KAVŞAK HARİTASI',
  mantraEN: 'A FORK IS NOT GIVEN. IT IS PASSED.',
  aciklamaEN: 'One permanent map. Where you are, what opens next, and what it costs you to choose.',
  aciklamaTR: 'Tek kalıcı harita. Neredesin, sırada ne açılıyor ve seçmek sana neye mal oluyor.',
  bosDurumEN: BOS_DURUM_DUZ.en,
  bosDurumTR: BOS_DURUM_DUZ.tr,
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * SINAV SÖZLEŞMESİ — zorluk satılamaz, gizlenemez, sahte olamaz
 * ═════════════════════════════════════════════════════════════════════════ */

export const SINAV_SOZLESMESI = {
  bedel: 'YOK',
  denemeSayisi: 'SINIRSIZ',
  dususCezasi: 'yalnız zaman',
  odeyenAvantaji: 'YOK',
  atlamaJetonu: false,
  kademeSatinAlma: false,
  ekstraDenemeSatisi: false,
  /**
   * 🔴 ÇATAL BİR KAPI DEĞİLDİR. Sınav geçilmediyse merdiven DURMAZ: segment
   * DÜZ ŞERİTTE, sezonun kendi tohumladığı ödemeyle ödenir. Aksi hâlde
   * sınav, oyuncunun ZATEN KAZANDIĞI kademeyi rehin alırdı — ve bu sessiz
   * kayıp olurdu (ağırlık merdiveninin 1. basamağı).
   */
  duzSerit:
    'Sınav geçilmediyse segment DÜZ ŞERİTTE ödenir: merdiven durmaz, ödül ' +
    'kaybolmaz, hiçbir kademe rehin alınmaz.',
  /**
   * Sınav sonradan geçilirse rota segmentin KALAN düğümlerine uygulanır.
   * ALINMIŞ ödül geriye dönük yeniden yazılmaz — claim idempotenttir ve
   * geçmişi düzenlemek oyuncunun eline geçmiş bir şeyi geri almak olurdu.
   */
  gecikmeliGecis:
    'Sınav sonradan geçilirse rota yalnız segmentin KALAN düğümlerine ' +
    'uygulanır; alınmış ödül geriye dönük yeniden yazılmaz.',
  /** Seçilmeyen dal o sezon kapanır; sezon dönünce rota BEDELSİZ sıfırlanır. */
  sifirlama:
    'Sezon dönünce rota bedelsiz sıfırlanır — seçim sezonluktur, kalıcı bir sakatlık değildir.',
  /** Sınav ölçüsü ekranda AÇIKÇA yazılır: gizlenen zorluk zorluk değildir. */
  seffaflik: 'Şart cümlesi kilitliyken de görünür; ölçünün adı ve eşiği saklanmaz.',
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * UYGULAMA PENCERESİ — CANLI SEZONA DOKUNULMAZ
 * ═════════════════════════════════════════════════════════════════════════ */

export const UYGULAMA_PENCERESI = {
  hedefSezonDurumu: 'SCHEDULED',
  canliSezonaDokunmaz: true,
  gerekce:
    "Aktif sezonun ekonomisi CANLI BİR SÖZLEŞMEDİR: season_2'nin ödemeli " +
    'premium müşterisi var ve claim edilmiş ödüller var. Çatal, ZATEN CLAIM ' +
    'EDİLMİŞ bir kademenin item kodunu değiştiremez. Kural kodda da yaşıyor: ' +
    'sezonGuncellemeAlanlari başlamış sezonda yalnız zararsız alanları geçirir.',
  capalar: [
    {
      depo: 'sunucu',
      dosya: 'src/features/season/season.config.ts',
      sembol: 'sezonGuncellemeAlanlari',
      rol: 'tanim',
    },
    {
      depo: 'sunucu',
      dosya: 'src/features/season/season.config.ts',
      sembol: 'sezonBaslamisMi',
      rol: 'tanim',
    },
  ] as KanalCapasi[],
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * HARİTANIN SATIRLARI — kalıcı katman
 *
 * Haritada yalnız KANALI OLAN satır durur. Kanalı olmayan her satır
 * `HARITADAN_CIKARILAN` altında GEREKÇESİYLE bekler; gerekçesiz satır
 * kapıdan geçmez.
 * ═════════════════════════════════════════════════════════════════════════ */

export interface HaritaSatiri {
  kod: string;
  adEN: string;
  adTR: string;
  /** Satırın besleyici kanalı — boş olamaz (YASA-C1). */
  kanal: string;
  capalar: readonly KanalCapasi[];
  /** Bu satır bir ÖDÜL vaat ediyor mu? Etmiyorsa `null` + gerekçe. */
  odul: string | null;
  odulGerekce: string;
  /** İmleç cümlesi: “buradasın → sıradaki”. */
  imlec: IkiDil;
}

export const HARITA_SATIRLARI: readonly HaritaSatiri[] = [
  {
    kod: 'row_season_road',
    adEN: 'SEASON ROAD',
    adTR: 'SEZON YOLU',
    kanal: 'Highway Pass (SEASON_ENABLED)',
    capalar: [
      {
        depo: 'sunucu',
        dosya: 'src/features/season/season.service.ts',
        sembol: 'tickSeasonXp',
        rol: 'tanim',
      },
      {
        depo: 'sunucu',
        dosya: 'src/features/lfa/lfa.socket.ts',
        sembol: 'tickSeasonXp',
        rol: 'cagri',
      },
      {
        depo: 'sunucu',
        dosya: 'src/core/middlewares/auth.ts',
        sembol: 'tickSeasonXp',
        rol: 'cagri',
      },
    ],
    odul: 'Sezon kademe ödülü (deltaGold + item yuvası)',
    odulGerekce: 'Canlı: claimReward → applyMutationTx (SEASON_REWARD/GAMEPLAY).',
    imlec: {
      en: 'YOU ARE AT TIER {n} → NEXT FORK AT {m}',
      tr: '{n}. KADEMEDESİN → SIRADAKİ ÇATAL {m}',
    },
  },
  {
    kod: 'row_interchange',
    adEN: 'INTERCHANGES',
    adTR: 'KAVŞAKLAR',
    kanal: 'Highway Pass · gişe sınavı (UserMissionProgress okuması)',
    capalar: SINAV_CAPALARI,
    odul: 'Rota seçimi (ödül TÜRÜ)',
    odulGerekce: 'Miktar değişmez; yalnız segmentin item kodu rotaya göre yazılır.',
    imlec: {
      en: 'FORK {k} OF {t} OPEN',
      tr: '{t} ÇATALIN {k} TANESİ AÇIK',
    },
  },
  {
    kod: 'row_achievements',
    adEN: 'ACHIEVEMENT ROAD',
    adTR: 'BAŞARIM YOLU',
    kanal: 'İstemci tarafı başarım (mevcut kullanıcı durumundan hesaplanır)',
    capalar: [
      {
        depo: 'ios',
        dosya: 'CryptoHighway/View/Main/Achievements/AchievementsView.swift',
        sembol: 'AchievementsView',
        rol: 'tanim',
      },
    ],
    odul: null,
    odulGerekce:
      'ÖDÜL VAAT EDİLMEZ: başarımlar istemcide mevcut durumdan HESAPLANIR, ' +
      'sunucuda ödül dağıtan bir yol yok. Rozet GÖSTERİLİR, ödül SÖYLENMEZ — ' +
      'söylenirse karşılığı olmayan bir vaat doğar.',
    imlec: {
      en: 'NIGHTS {n} · CHAIN {m}',
      tr: 'NÖBET {n} · ZİNCİR {m}',
    },
  },
] as const;

/**
 * HARİTADAN ÇIKARILANLAR — gerekçe ZORUNLU.
 *
 * Bir satır burada yazılıysa “unuttuk” değil “bilerek” demektir. Ve her
 * gerekçe bir YOKLUK İDDİASIDIR: yokluk iddiası kapsam + yöntem kanıtı ister,
 * o yüzden her kalem kendi kod çapasını taşır ve nöbet çapayı doğrular.
 */
export interface CikarilanSatir {
  sebep: string;
  capalar: readonly KanalCapasi[];
}

export const HARITADAN_CIKARILAN: Record<string, CikarilanSatir> = {
  KATA_MERDIVENI: {
    sebep:
      "Fight Arena prod'da KARANLIK (FIGHTARENA_ENABLED kapalı) ve flag açılışı " +
      'Reader kararıdır. Bugün haritaya çizilseydi, açıldığı gün tamamlanamaz ' +
      'bir vaat olarak dururdu. Aynı gerekçe canlı kodda da yazılı: ' +
      'GOREVSIZ_METRIK.FIGHTARENA_BOUT.',
    capalar: [
      {
        depo: 'sunucu',
        dosya: 'src/features/quest/quest.metrics.ts',
        sembol: 'GOREVSIZ_METRIK',
        rol: 'tanim',
      },
      {
        depo: 'sunucu',
        dosya: 'src/features/fightarena/fightarena.service.ts',
        sembol: 'FIGHTARENA_FLAG',
        rol: 'tanim',
      },
    ],
  },
  HAFTALIK_MILESTONE: {
    sebep:
      'Haftalık kadans motoru YOK: QuestDefinition.cadence alanı var ama ' +
      '@default("DAILY") ve şerhi “v1 yalnız DAILY”. Sıfırlanmayan bir ' +
      'milestone hattı çizmek, ilerlemesini kimsenin saymadığı bir çubuk ' +
      'çizmek olurdu.',
    capalar: [{ depo: 'sunucu', dosya: 'prisma/schema.prisma', sembol: 'cadence', rol: 'tanim' }],
  },
  ACTIVITY_SANDIGI: {
    sebep:
      'Activity puanı → kademeli sandık merdiveninin karşılığı olan HİÇBİR ' +
      'sunucu sayacı yok. Sayacı olmayan çubuk dolmaz; dolmayan çubuk yalan söyler.',
    capalar: [
      {
        depo: 'sunucu',
        dosya: 'src/features/season/effort-metrics.config.ts',
        sembol: 'EFFORT_METRICS',
        rol: 'tanim',
      },
    ],
  },
  P1X_ROTASI: {
    sebep:
      '🔴 ÖLÇÜLDÜ (2026-09-10): sezon ödül hattı P1X ÖDEYEMEZ. SeasonRewardTier ' +
      'satırında yalnız deltaGold + itemsJson + label var; p1x sütunu YOK ve ' +
      "claimReward applyMutationTx'e deltaP1x GEÇMİYOR. Bir “P1X rotası” " +
      'bugün, boru hattının tutamayacağı bir söz olurdu ⇒ KANALSIZ, üretilmez. ' +
      '(Ve P1X zaten SATILMAZ; buradaki eksik satış değil KANALDIR.)',
    capalar: [
      { depo: 'sunucu', dosya: 'prisma/schema.prisma', sembol: 'SeasonRewardTier', rol: 'tanim' },
      {
        depo: 'sunucu',
        dosya: 'src/features/season/season.service.ts',
        sembol: 'applyMutationTx',
        rol: 'cagri',
      },
    ],
  },
  KIMLIK_ROTASI: {
    sebep:
      'Kimlik/kozmetik rotası da KANALSIZ: sezon ödül satırı yalnız itemCode ' +
      'öder; unvan/isim rengi/vitrin slotu dağıtan bir sezon yolu yok ve o ' +
      'yüzeyler ayrıca SATIN ALINAN dilindedir — kazanılan bir çatalın ödülü ' +
      'olsalardı iki dil aynı ekranda buluşurdu.',
    capalar: [
      {
        depo: 'sunucu',
        dosya: 'src/features/user/cosmetic-purchase.service.ts',
        sembol: 'applyMutationTx',
        rol: 'cagri',
      },
      { depo: 'sunucu', dosya: 'prisma/schema.prisma', sembol: 'SeasonRewardTier', rol: 'tanim' },
    ],
  },
  TAKVIM_KILIDI: {
    sebep:
      'Referans kuleleri haftanın GÜNÜNE kilitliyor (Pzt/Per/Paz). Bu, ' +
      'oyuncunun gününü oyunun takvimine tabi kılar ve “pencere bir kez ' +
      'açılır” öğretisiyle çakışır. Bizim kilidimiz GÜN değil KAZANIMDIR.',
    capalar: [
      {
        depo: 'sunucu',
        dosya: 'src/features/season/kavsak.katalog.ts',
        sembol: 'SINAV_SOZLESMESI',
        rol: 'tanim',
      },
    ],
  },
};

/* ═════════════════════════════════════════════════════════════════════════
 * SATIN ALINANIN DİLİ — kazanılanla ASLA buluşmaz
 * ═════════════════════════════════════════════════════════════════════════ */

export const SATIN_ALINAN_DIL = {
  /** Premium şerit bugün de satılıyor (season_X__premium_pass) — o CANLI ve dokunulmuyor. */
  ornek: 'Highway Pass premium şeridi',
  aksanTokeni: 'Color.tierPremium',
  gorselDil: 'notr' as GorselDil,
  /** Çatal ona hiçbir yeni satış yüzeyi EKLEMEZ. */
  catalaEklenenSatisYuzeyi: 0,
  ayrimCumlesi:
    'Kavşak ve rota rozeti brandGold (kanıt) dilindedir; premium şerit ' +
    'tierPremium (satın alınan) dilinde kalır. İki token aynı rozette buluşmaz.',
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * HAREKET — ÖLÇÜLMEMİŞ MALİYET EKLENMEZ
 *
 * (a) KARE BÜTÇESİ: ölçülmedi ⇒ yalnız PROPERTY_ONLY sınıfı hareket yayına
 *     girer. Bu sınıfın tanımı dar ve denetlenebilir: yeni görünüm YOK, yeni
 *     çizim katmanı YOK, layout geçersizleştirmesi YOK, blur/shadow/Canvas
 *     YOK. Ekranda ZATEN duran bir dairenin ZATEN var olan iki özelliği
 *     (opacity + foregroundColor) enterpolasyona girer. Yeni bir maliyet
 *     SINIFI eklenmediği için “ölçülmemiş maliyet ekleme” yasağı ihlal
 *     edilmez; ama bir MS SAYISI da uydurulmaz — `kareButcesiMs: null`.
 * (b) REDUCE MOTION: aşağıda, boşluk değil DÜRÜST hâl.
 * (c) YAŞAM DÖNGÜSÜ: repeatForever YOK ⇒ durdurulacak bir döngü de yok.
 * (d) ÖLÇÜLEMEYEN: `parkEdilen` altında, sebebiyle.
 *
 * ⚠ GİRİŞ TÖRENİ KOTASI DOLU: bu ekranın ceremony kotası HeroXPBar shimmer’ında
 * kullanılmış (RDL yasa 2: ekran girişinde ceremony EN FAZLA BİR). Kavşak bu
 * yüzden bir GİRİŞ animasyonu değil, bir KARAR ANI hareketidir.
 *
 * ⚠ KUTLAMA TETİĞİ EKLENMEZ: ödül/kutlama overlay TETİKLERİ bu turda başka bir
 * hattın elinde. Çatalın açılışı kendi durum değişimiyle okunur; izole ses ve
 * yeni bir kutlama host’u AÇILMAZ.
 * ═════════════════════════════════════════════════════════════════════════ */

export const KAVSAK_HAREKETI = {
  /** Rota seçildiğinde vurgu — 140 ms, renk/opaklık. */
  secimTokeni: 'RDLMotion.state',
  /** Çatal açıldığında halkanın dolması — 220 ms, renk/opaklık. */
  acilisTokeni: 'RDLMotion.reveal',
  /** Rota sayfası giriş/çıkış. */
  sayfaTokeni: 'RDLMotion.panel',
  /** Haritanın kavşağa kayması — YOL ALAN hareket, Reduce Motion kapısına girer. */
  kaydirmaTokeni: 'RDLMotion.akici',
  maliyetSinifi: 'PROPERTY_ONLY' as const,
  animasyonluOzellikler: ['opacity', 'foregroundColor'] as const,
  /** Eklenen yeni çizim katmanı sayısı — SIFIR. */
  yeniKatman: 0,
  /** Ölçülmedi ⇒ uydurulmaz. */
  kareButcesiMs: null as number | null,
  kareButcesiGerekce:
    'ÖLÇÜLMEDİ: bu oturumda cihaz üzerinde kare ölçümü yapılmadı. Yayına ' +
    'giren hareket PROPERTY_ONLY sınıfındadır (yeni görünüm/katman/layout ' +
    'yok; ekranda zaten duran dairenin iki özelliği), yani yeni bir maliyet ' +
    'SINIFI eklemez. Sayı gerekiyorsa iOS tarafındaki perf aletiyle ölçülür; ' +
    'ölçülene kadar buraya bir ms YAZILMAZ.',
  repeatForever: false,
  yasamDongusu:
    'Tek atış. repeatForever YOK ⇒ onDisappear ile durdurulacak döngü de yok. ' +
    'Çatal açık kalır çünkü açıklık bir ANİMASYON değil bir DURUMDUR.',
  reduceMotionHali:
    'Çatal ANINDA açık görünür; rota adı, şart cümlesi ve rozet aynen okunur. ' +
    'Haritanın kavşağa kayması RDLMotion.honest(travel: true) ile 0.12 sn ' +
    'çapraz geçişe iner. Hiçbir bilgi hareketin ARKASINDA saklı değildir.',
  parkEdilen: ['kavşak ışık süpürmesi', 'rota rozeti parıltısı'] as const,
  parkSebebi:
    'İkisi de YENİ ÇİZİM KATMANI ister (gradient sweep + gölge/parıltı ' +
    'yeniden-çizimi) ve 8.33 ms ana iş parçacığı bütçesine karşı taban ölçümü ' +
    'YOK. Ölçülmeden eklenmez; içerik ve UX bunlarsız TAM çalışır.',
  yasakCagri: 'withAnimation(.easeInOut(duration:))',
  kutlamaTetigi: null as string | null,
  kutlamaGerekce:
    'Kutlama TETİKLERİ bu turda başka bir hattın elinde (çakışma listesi). ' +
    "Kavşak yeni bir kutlama host'u açmaz ve izole ses koymaz — izole ses " +
    'gürültüdür.',
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * UX SÖZLEŞMESİ
 *   YÜZEY   : Highway Pass · MEVCUT otoban şeridi. Yeni ekran YOK.
 *             (Premium satın alma akışına DOKUNULMAZ — o başka hattın elinde.)
 *   DOKUNUŞ : Kavşak işareti = 1. dokunuş ⇒ şart + üç rota + sözleşme.
 *             Rota = 2. dokunuş ⇒ seçim.
 *             ONAY = 3. dokunuş ⇒ GERİ ALINAMAZ seçim için ZORUNLU.
 *             ⚠ 26.42 dersi (“kazanılmış ödüle 3 adım”) ÖDÜL yolunu bağlar;
 *               burası bir ödül alma yolu değil bir VAZGEÇME kapısıdır.
 *               Ödül tahsili yine tek dokunuş, ücretsiz şeritte.
 *   HEDEF   : Kavşak dokunma alanı ≥ 44×44 pt. Yöntem LAYOUT-NÖTR: daire
 *             30 pt kalır, dokunma alanı Color.clear 44×44 + contentShape
 *             overlay ile büyür (aynı dosyadaki konum halkası emsali:
 *             .padding(-3) overlay layout’u değiştirmiyor).
 *   VOICEOVER: .accessibilityAddTraits(.isButton) + etiket
 *             "<kavşak adı>, kademe <n>, <kilitli|açık>, rota: <ad|seçilmedi>".
 *   BOŞ     : Çatal yokken ZeroLaw.toTarget(sonraki kavşak) — sıfır basmaz,
 *             HEDEF basar; ve “yol düz gidiyor ve YİNE DE ÖDÜYOR” der.
 *   DİL     : kazanılan → Color.brandGold dolgu + Color.inkOnAccent yazı.
 *             satın alınan (premium şerit) → Color.tierPremium, aksan AYRI.
 *   YASAK   : geri sayım · “son şans” · “yakında” · fiyat · para birimi glifi ·
 *             satın alma CTA’sı · sakinleştirme dili.
 * ═════════════════════════════════════════════════════════════════════════ */

export const KAVSAK_UX = {
  yuzey: 'Highway Pass · otoban şeridi (mevcut ekran)',
  yeniEkran: 0,
  dokunusKavsagaKadar: 1,
  dokunusRotaSecimine: 2,
  onayDokunusu: 3,
  onayGerekce:
    'Seçim o sezon için geri alınamaz ⇒ onay ZORUNLU. Üçüncü dokunuş bir ödül ' +
    'alma adımı değil, bir vazgeçme onayıdır.',
  hedefAlaniPt: 44,
  hedefAlaniYontemi:
    'Layout-nötr overlay: Color.clear 44×44 + contentShape(Rectangle()). ' +
    'tollMarker 30 pt kalır, LazyHStack hizası kaymaz.',
  kazanilanDolgu: 'Color.brandGold',
  kazanilanYazi: 'Color.inkOnAccent',
  satinAlinanAksan: 'Color.tierPremium',
  bosDurumKaynagi: 'ZeroLaw.toTarget',
  voiceOverTrait: '.isButton',
  kilitliHal: {
    en: 'THE TRIAL COSTS NOTHING AND HAS NO LIMIT. FALLING SHORT COSTS ONLY TIME.',
    tr: 'SINAVIN BEDELİ YOK VE SINIRI YOK. DÜŞMENİN BEDELİ YALNIZ ZAMANDIR.',
  } as IkiDil,
  duzSeritHali: {
    en: 'NO ROUTE CHOSEN. THIS STRETCH PAYS THE STRAIGHT LANE.',
    tr: 'ROTA SEÇİLMEDİ. BU DÜZLÜK DÜZ ŞERİTTEN ÖDER.',
  } as IkiDil,
} as const;

/* ═════════════════════════════════════════════════════════════════════════
 * KOPYALANMAYANLAR — referansın IP’si ASLA alınmaz
 * ═════════════════════════════════════════════════════════════════════════ */

export const KOPYALANMAYAN = {
  /** Referansın en açık deseni: kademe TAHSİLİ ödemenin arkasına konur. */
  kademeTahsiliOdemeninArkasinda:
    'ALINMADI. Ücretsiz şeritte biriken kademe ÜCRETSİZ ŞERİTTE tahsil edilir; ' +
    'premium şerit yalnız EK ödül açar — gişeyi açmaz, sınavı kolaylaştırmaz, ' +
    'deneme hakkı satmaz. Ödeyen ile ödemeyen AYNI sınava girer.',
  kavsagiParayaAcma:
    'ALINMADI. Premium şeridin pushPurchase davranışı çatala taşınmaz; çatal ' +
    'yalnız ücretsiz hatta, yalnız HXP + geçilen sınavla doğar.',
  atlamaJetonu: 'ALINMADI. Atlama jetonu · kademe satın alma · “sınavı geç” paketi YOK.',
  takvimKilidi: 'ALINMADI. Kilidimiz GÜN değil KAZANIMDIR.',
  uretilmisKitlik: 'ALINMADI. Geri sayan perde · “son şans” dili · “yakında” boş slotu YOK.',
  ozelIsimler:
    'ALINMADI. Bölge adları, uzay-düğüm görselliği ve afiş dili dâhil hiçbir özel ' +
    'isim taşınmadı; alınan şey yalnız MEKANİZMADIR (çatal = vazgeçme).',
} as const;

/** Nöbetin taradığı TÜM oyuncu-görünür metinler — tek kapıdan. */
export function tumOyuncuMetinleri(): string[] {
  const parcalar: string[] = [
    HARITA.adEN,
    HARITA.adTR,
    HARITA.mantraEN,
    HARITA.aciklamaEN,
    HARITA.aciklamaTR,
    HARITA.bosDurumEN,
    HARITA.bosDurumTR,
    KAVSAK_UX.kilitliHal.en,
    KAVSAK_UX.kilitliHal.tr,
    KAVSAK_UX.duzSeritHali.en,
    KAVSAK_UX.duzSeritHali.tr,
  ];
  for (const k of KAVSAKLAR) {
    parcalar.push(
      k.adEN,
      k.adTR,
      k.mantraEN,
      k.loreEN,
      k.loreTR,
      k.sinav.sart.en,
      k.sinav.sart.tr,
      k.bosDurum.en,
      k.bosDurum.tr,
    );
  }
  for (const r of ROTALAR) {
    parcalar.push(r.adEN, r.adTR, r.mantraEN, r.loreEN, r.loreTR);
  }
  for (const s of HARITA_SATIRLARI) {
    parcalar.push(s.adEN, s.adTR, s.imlec.en, s.imlec.tr);
  }
  return parcalar;
}
