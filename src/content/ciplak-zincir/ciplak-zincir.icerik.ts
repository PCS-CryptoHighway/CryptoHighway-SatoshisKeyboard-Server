/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ÇIPLAK ZİNCİR — BARE CHAIN · İÇERİK BİLDİRİMİ (2026-09-10)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok ·
 *   LFA'ya tek satır dokunuş yok. Yalnız İÇERİK + KURAL + SAF YASA bildirir ve
 *   `tests/icerik/ciplak-zincir-nobet.test.ts` tarafından okunur.
 *   Emsal: `src/content/kul-rafi/kul-rafi.icerik.ts` (aynı ev üslubu).
 *
 * İLKE — "Zorluğu oyuncu KENDİ ELİYLE kurar."
 *   Ödül zorlukla değil SEÇİLEN zorlukla gelir. Aynı seans, oyuncunun beyan
 *   ettiği kısıtla ikinci kez okunur. Kısıt tutulursa geri gelen şey bir ödül
 *   DEĞİL, kimin yaptığının KAYDIDIR.
 *
 * ═══ AD — NİYE "DURUŞ" DEĞİL, NİYE "OATH" DEĞİL ════════════════════════════
 * İki ad ZATEN TUTULMUŞ; kanonik isim sözlüğü kuralı tekilliği şart koşar:
 *   · "THE STANDING / DURUŞ" → `prisma model TmeStandAttempt` +
 *     `tme.service.ts` (`openStandAttempt` · `creditStandProof`). Üstelik
 *     BAŞKA BİR ALAN: Terminal emirleri (`techNetworkId` · `MARKET_ORDER` ·
 *     `refPrice`). LFA tarafındaki bu kalem o adı ALAMAZ.
 *   · "THE OATH" → iOS onboarding'in kader-seçim töreni
 *     (`onboarding.oath.note`, en+tr .strings). Alınamaz.
 * ⇒ Kanonik ad **BARE CHAIN**. Ölçüldü: iki depoda da (sunucu + iOS) sıfır
 *   çakışma. Kayıt anahtarı ad DEĞİL namespace'tir (`vow.bareChain`).
 *
 * ═══ KANAL — LFA COMBO / OMEGATSU ZİNCİRİ (CANLI, BAYRAKSIZ) ═══════════════
 * Zincirin beş halkası da uçtan uca izlendi (bkz. `KANAL_KANITI`):
 *   1. wssOnline.ts        `case 'lfa:action'` → handleLFAAction — FLAG YOK
 *   2. lfa.socket.ts       `isOmegatsuTriggered` — seans sonu karnesinin TEK
 *                          doğum yeri (peak_aps · score · consumed_combo)
 *   3. lfa.socket.ts       leaderboardQueue.add('lfa-score', { peakCombo })
 *   4. leaderboard.handler.ts  yuksekSuIsaretiYaz(... 'lfa.peakCombo' ...)
 *   5. user-record.service.ts  REKOR_ANAHTARLARI (kapalı küme) + tek SQL
 *                          `ON CONFLICT … GREATEST` (monotonik, yarışsız)
 *
 * O dosyanın KENDİ 3. kuralı bu kalemin ihtiyacı olan şeklin aynısıdır:
 * *"EKONOMİYE DOKUNMAZ … Rekor satılmaz, rekorla ödül verilmez (para etiği)."*
 * Emsal de oradadır: `ceremony.firstFall` / `ceremony.firstEdge` — 0→1,
 * geri dönmeyen, YALNIZ TANIMA veren çapalar. Çıplak zincir çentiği bu
 * sınıfın DÖRDÜNCÜ anahtarıdır ve sayaç DEĞİLDİR.
 */

// ⚠ KASITLI BAĞ (kopya DEĞİL): kazanım kanalı sözlüğü ve görsel dil token'ları
//   bu depoda TEK yerde yaşar. İkinci bir kopya açmak "aynı gerçeğin iki
//   kopyası" olurdu — bu deponun üç ayrı yerde ödediği kusur sınıfı. Kaynak
//   dosya değişirse bu bağ DERLEME HATASIYLA (sessizce değil) düşer.
import {
  KANALLAR,
  KAZANIM_TOKENLARI,
  SATIN_ALIM_TOKENLARI,
  type KazanimKanali,
} from '../kul-rafi/kul-rafi.icerik';

export { KANALLAR, KAZANIM_TOKENLARI, SATIN_ALIM_TOKENLARI };
export type { KazanimKanali };

// ═══════════════════════════════════════════════════════════════════════════
// 1. KANAL KANITI — sembolle çapalı (satır kayar, sembol kalır)
// ═══════════════════════════════════════════════════════════════════════════

export interface ZincirHalkasi {
  /** Halkanın yaşadığı dosya (repo köküne göre). */
  dosya: string;
  /** Nöbetin TANIM/ÇAĞRI rolüyle aradığı sembol. */
  sembol: string;
  /** Bu halka ne kanıtlıyor. */
  rol: string;
  /** Bayrak arkasında mı — `null` = bayraksız (doğrudan açık). */
  bayrak: string | null;
}

export const KANAL: KazanimKanali = 'LFA_COMBO';

/**
 * ⚠ VARLIK SORGUSU KÖRDÜR: aşağıdaki her sembol nöbette "dosyada geçiyor mu"
 * diye DEĞİL, yorumlar AYIKLANDIKTAN sonra aranır. Bir yorumun kusuru
 * anlatırken kusurun metnini alıntılaması bu depoda üç kez kanıt sanıldı.
 */
export const KANAL_KANITI: readonly ZincirHalkasi[] = [
  {
    dosya: 'src/sockets/wssOnline.ts',
    sembol: 'handleLFAAction',
    rol: 'LFA girişi — PHOTON/CLASH/QUESTS gibi bir kapı ARANDI, BULUNAMADI',
    bayrak: null,
  },
  {
    dosya: 'src/features/lfa/lfa.socket.ts',
    sembol: 'isOmegatsuTriggered',
    rol: 'seans sonu karnesinin TEK doğum yeri',
    bayrak: null,
  },
  {
    dosya: 'src/features/lfa/lfa.socket.ts',
    sembol: 'leaderboardQueue',
    rol: 'karneyi defter işçisine devreden kuyruk',
    bayrak: null,
  },
  {
    dosya: 'src/features/leaderboard/leaderboard.handler.ts',
    sembol: 'yuksekSuIsaretiYaz',
    rol: 'defter yazımının ÇAĞRI yüzeyi (varlık ≠ rol)',
    bayrak: null,
  },
  {
    dosya: 'src/features/user/user-record.service.ts',
    sembol: 'REKOR_ANAHTARLARI',
    rol: 'kapalı anahtar kümesi — çentiğin oturacağı yer',
    bayrak: null,
  },
];

/**
 * Yeminin DOĞRULANDIĞI sorgu. Uydurma değil: motor bunu her tap'te (30 sn TTL
 * cache ile) ZATEN koşuyor. İstemci beyanı YOK, yeni veri YOK.
 */
export const DOGRULAMA_KAYNAGI: ZincirHalkasi = {
  dosya: 'src/features/lfa/lfa.service.ts',
  sembol: 'getEquippedItemEffects',
  rol: "userItemEquipment{gameSlug:'lfa'} + userBadge{slot:1} — ikisi de boş",
  bayrak: null,
};

// ═══════════════════════════════════════════════════════════════════════════
// 2. YEMİNLER — biri geçti, İKİSİ ÖLÇÜMLE REDDEDİLDİ
// ═══════════════════════════════════════════════════════════════════════════

export type YeminDurumu = 'GECTI' | 'REDDEDILDI';

export interface Yemin {
  kimlik: string;
  /** Oyuncuya görünen ad — EN kanonik. */
  ad: string;
  adTR: string;
  durum: YeminDurumu;
  /** REDDEDILDI ise sebep ZORUNLU ve ÖLÇÜLMÜŞ olmalı (beyan değil). */
  redSebebi: string | null;
}

/**
 * ⚠ ÜÇ ADAYIN İKİSİ ÖLÇÜMLE DÜŞTÜ. Bu bir üslup tercihi DEĞİL:
 *
 * · "ULTI YOK" YAPISAL OLARAK İMKÂNSIZ. Karne `isOmegatsuTriggered` ANINDA
 *   doğuyor ve Omegatsu zincirinin kendisi combo'yu YAKAN şey
 *   (`consumed_combo` → `LFAWaterfallService.calculateDrop(consumedCombo)`).
 *   Combo yakmayan bir seans karne ÜRETMEZ. Yani başarı koşulu kendi kanıt
 *   kanalını yok ediyor — kanalsız içerik ölü içeriktir.
 *
 * · "TEK PARMAK" DOĞRULANAMAZ. Sunucuda parmak sayısını ayıran hiçbir sinyal
 *   yok; `peak_aps` (canlı ölçüm: 6 ve 11, biyolojik bant 35) iki parmağı bir
 *   parmaktan ayırmaz. Ayırmak için tap zone'a yeni jest/telemetri gerekirdi —
 *   YASAK-1, iki revert geçmişi. İstemci beyanıyla verilseydi DOĞRULANMAMIŞ
 *   bir zorluk iddiası olurdu; doğrulanmamış zorluk SAHTE zorluktur
 *   (anayasa: zorluk sahte olamaz).
 */
export const YEMINLER: readonly Yemin[] = [
  {
    kimlik: 'bareChain',
    ad: 'BARE CHAIN',
    adTR: 'ÇIPLAK ZİNCİR',
    durum: 'GECTI',
    redSebebi: null,
  },
  {
    kimlik: 'noUlti',
    ad: 'NO ULTI',
    adTR: 'ULTI YOK',
    durum: 'REDDEDILDI',
    redSebebi:
      'Karne isOmegatsuTriggered anında doğuyor; zincir combo YAKARAK kapanır ' +
      '(consumed_combo → calculateDrop). Combo yakmayan seans karne üretmez ⇒ ' +
      'başarı koşulu kendi kanıt kanalını imha eder.',
  },
  {
    kimlik: 'oneFinger',
    ad: 'ONE FINGER',
    adTR: 'TEK PARMAK',
    durum: 'REDDEDILDI',
    redSebebi:
      'Sunucuda parmak sayısını ayıran sinyal YOK (peak_aps 6/11, bant 35). ' +
      'Ayırmak tap zone jesti/telemetrisi isterdi — YASAK-1, iki revert. ' +
      'İstemci beyanı = doğrulanmamış zorluk iddiası = sahte zorluk.',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 3. EKONOMİK ETKİ — DÖRT SIFIR, İLAN EDİLMİŞ
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Referansta seçilen zorluk ÖDÜLÜ ÇARPIYOR (Challenge Score, modifier
 * seviyesine göre) ve o skor DOĞRUDAN sıralamaya giriyor. **ALMADIK.**
 * Çarpan verseydik iki yasa birden kırılırdı:
 *   (a) "skor satın alınamaz" — zorluk bir ödül çarpanına dönüşürse zorluk
 *       bir ÜRÜN olur;
 *   (b) LFA mekaniğinin donukluğu (combo/drop/tier/sıralama).
 * Yeminin karşılığı YALNIZ TANIMADIR.
 */
export const EKONOMIK_ETKI = {
  skor: 0,
  combo: 0,
  drop: 0,
  siralama: 0,
} as const;

/** Ekonomiye dokunan her alan bu listede sıfır olmak ZORUNDA. */
export const ETKI_ALANLARI = ['skor', 'combo', 'drop', 'siralama'] as const;

/**
 * '+/- ile ceza SEVİYESİ' sayacı da ALINMADI: sayısal ceza merdiveni TME'nin
 * "SAYMA YOK" kuralını çiğner. Yemin bir SEÇİMDİR, bir KADRAN değil.
 * ⇒ Çentik 0→1'dir; "kaç kez tuttun" diye bir sayı YOKTUR.
 */
export const CENTIK_DEGERI = '1' as const;
export const CENTIK_ANAHTARI = 'vow.bareChain' as const;

/** Bozulan yeminin bedeli. Sıfır — ceza YOK, yalnız SAYMAMA. */
export const CEZA = 0 as const;

// ═══════════════════════════════════════════════════════════════════════════
// 4. SAF YASA — yeminin tutulup tutulmadığı
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Kuşanım anlık görüntüsü. `getEquippedItemEffects`in okuduğu İKİ kaynağın
 * sadeleştirilmiş hâli — yeni veri DEĞİL, aynı iki sorgunun cevabı.
 */
export interface KusanimGoruntusu {
  /** userItemEquipment{userId, gameSlug:'lfa'} satır sayısı. */
  kusanilanSayisi: number;
  /** userBadge{userId, slot:1}.selectedPassive — yoksa null. */
  rozetPasifi: string | null;
}

export interface YeminOkumasi {
  /** PLAY'e basılmadan ÖNCE alınan görüntü. */
  acilis: KusanimGoruntusu;
  /** Karne anında (isOmegatsuTriggered) alınan görüntü. */
  kapanis: KusanimGoruntusu;
  /** Zincir gerçekten kapandı mı — karne yoksa yemin okunmaz. */
  zincirKapandi: boolean;
}

export type YeminSonucu =
  | { tutuldu: true; centik: typeof CENTIK_DEGERI }
  | { tutuldu: false; sebep: BozulmaSebebi };

export type BozulmaSebebi =
  | 'ZINCIR_KAPANMADI'
  | 'ACILISTA_KUSANILI'
  | 'KAPANISTA_KUSANILI';

const bos = (g: KusanimGoruntusu): boolean =>
  g.kusanilanSayisi === 0 && g.rozetPasifi === null;

/**
 * ⚠ İKİ UÇ BİRDEN OKUNUR — VE BU BİR TASARIM DEĞİL BİR ÖLÇÜM SONUCUDUR.
 *
 * Şema ölçüldü: `model UserItemEquipment` yalnız `createdAt` taşıyor
 * (`updatedAt` YOK) ve kuşanım SÖKÜLÜNCE SATIR SİLİNİYOR. Dolayısıyla YALNIZ
 * kapanışa bakan bir doğrulayıcı şu iki koşuyu AYIRT EDEMEZ:
 *   (a) baştan sona çıplak koşan oyuncu
 *   (b) tüm zinciri kuşanılı biriktirip son tap'ten hemen önce söken oyuncu
 * (b)'yi çıplak saymak zorluğu SAHTE yapardı. Bu yüzden imza `acilis`
 * görüntüsünü ZORUNLU kılar: çağıran taraf açılış görüntüsüne sahip değilse
 * bu fonksiyonu ÇAĞIRAMAZ (tip sistemi kapıyı tutar).
 *
 * ⚠ Açılış görüntüsünü SAKLAYAN depolama bu turda İNMEDİ (bkz. `PARK`).
 */
export function yeminTutulduMu(okuma: YeminOkumasi): YeminSonucu {
  if (!okuma.zincirKapandi) {
    return { tutuldu: false, sebep: 'ZINCIR_KAPANMADI' };
  }
  if (!bos(okuma.acilis)) {
    return { tutuldu: false, sebep: 'ACILISTA_KUSANILI' };
  }
  if (!bos(okuma.kapanis)) {
    return { tutuldu: false, sebep: 'KAPANISTA_KUSANILI' };
  }
  return { tutuldu: true, centik: CENTIK_DEGERI };
}

/**
 * YEMİN NE ZAMAN GÖSTERİLİR. Boş slotla DOĞAN oyuncuda "boş slot" yemini
 * BEDAVA bir rozettir; bedava zorluk kanıtı = SAHTE zorluk. Bu yüzden satır,
 * oyuncunun VERECEK bir şeyi olduğu ANDAN itibaren açılır.
 */
export function yeminGosterilirMi(g: KusanimGoruntusu): boolean {
  return g.kusanilanSayisi > 0 || g.rozetPasifi !== null;
}

// ═══════════════════════════════════════════════════════════════════════════
// 5. KAZANIM EĞRİSİ — ÖLÇÜLDÜ, UYDURULMADI
// ═══════════════════════════════════════════════════════════════════════════

/**
 * İki ayrı sayı vardır ve karıştırılmamalıdır.
 *
 * ① KANITIN KENDİSİ: 1 Omegatsu zinciri. Grind değil, KAPI.
 *
 * ② YEMİNİN ANLAM KAZANDIĞI AN: oyuncunun kuşanılabilir İLK eşyası.
 *    · İlk-10k hediyesi (`EARLY_USER_REWARD_ITEMS`) FIRE_MASTER'ı VERİR ama
 *      auto-equip YALNIZ KEYBOARD'a ve `gameSlug:'crypto'` slot 1'e yapılır —
 *      LFA'ya DEĞİL ⇒ o oyuncu için eşik GÜN 0 (eşya çantada, takmak tek
 *      hareket).
 *    · Diğerleri için eşya DÜŞMEK zorunda. Kuşanılabilir tabanlar
 *      (lfa.config.ts BASE_DROP_RATES, 0–100 ölçeği):
 *        Normal .0999 + Paragon .0099 + Ancient .0009 + Primal .00009
 *        = 0.11069  ⇒  %0,11069
 *      (Basic kuşanılamaz: lfa.drop.ts BASIC_CONSUMABLE_CODES.)
 *    · Gün-1 combo çarpanı 10× (OMEGATSU_PHASE_MS 3700 · faz çarpanı 10 ·
 *      streak 0→1 · OMEGATSU_MASTER 0). Canlı peak APS 6 ve 11 ⇒ 22–41 tap
 *      ⇒ Normal ile ≈220–410 combo.
 *    · Combo bonusu çarpanı (1 + combo×0,0001) ≈ 1,04
 *      ⇒ zincir başına ≈ %0,115 ⇒ beklenen ≈ 870 Omegatsu.
 *    · Streak 7 (≈2.100 combo) → %0,134 · streak 30 (≈9.000) → %0,21.
 *
 * 🔴 YAN BULGU — DOKUNULMADI, RAPORLANDI: lfa.config.ts'te
 *    `Basic: 1.00 // 100%` yorumu YALAN. Değer 0–100 ölçeğinde %1'dir
 *    (`Math.random()*100` ile karşılaştırılıyor). Gün-1 oyuncusu HERHANGİ bir
 *    drop'u ~%1,04 ihtimalle görür, "%100" değil. Bu deponun bilinen kusur
 *    sınıfı: yorum kodu taklit eder.
 */
export const KUSANILABILIR_TABAN = 0.11069 as const;

export const ESIK_KURALI: string =
  "userItemEquipment{gameSlug:'lfa'} satırı VEYA userBadge{slot:1}.selectedPassive " +
  'doğduğu ANDAN itibaren; öncesinde satır GÖSTERİLMEZ.';

// ═══════════════════════════════════════════════════════════════════════════
// 6. METİNLER — EN kanonik, TR paritesi
// ═══════════════════════════════════════════════════════════════════════════

export type MetinRolu =
  | 'AD'
  | 'YEMIN_SATIRI'
  | 'LORE'
  | 'MANTRA'
  | 'TUTULDU'
  | 'BOZULDU'
  | 'ACILMADI';

export interface IcerikParcasi {
  kimlik: string;
  rol: MetinRolu;
  /** EN kanonik. */
  enMetin: string;
  /**
   * TR paritesi. `null` YALNIZ doktrin damgası/mantra için ([K] istisnası) —
   * mühürlü EN dizeler çevrilmez.
   */
  trMetin: string | null;
  /** Kazanım kanalı — kanalsız içerik ÜRETİLMEZ. */
  kanal: KazanimKanali;
  /** Görsel token. brandGold YALNIZ KAZANILANA. */
  token: string;
  /** Satılabilir mi — bu hattın tamamı için FALSE. */
  satilir: false;
}

export const METINLER: readonly IcerikParcasi[] = [
  {
    kimlik: 'ad',
    rol: 'AD',
    enMetin: 'BARE CHAIN',
    trMetin: 'ÇIPLAK ZİNCİR',
    kanal: 'LFA_COMBO',
    token: 'textSecondary',
    satilir: false,
  },
  {
    kimlik: 'yeminSatiri',
    rol: 'YEMIN_SATIRI',
    enMetin: 'Nothing equipped. I close it myself.',
    trMetin: 'Hiçbir şey kuşanmadan. Kendim kapatacağım.',
    kanal: 'LFA_COMBO',
    token: 'textSecondary',
    satilir: false,
  },
  {
    kimlik: 'lore',
    rol: 'LORE',
    enMetin:
      'Equipment shortens the middle of the loop. That is what it is for. ' +
      'BARE CHAIN removes the shortening — the same threshold, reached on ' +
      'your own count. What comes back is not a reward. It is a record of ' +
      'who did it.',
    trMetin:
      'Kuşandığın her şey döngünün ortasını kısaltır. Zaten bunun içindir. ' +
      'ÇIPLAK ZİNCİR kısaltmayı kaldırır — aynı eşik, kendi sayımınla. Geri ' +
      'gelen şey bir ödül değil. Kimin yaptığının kaydı.',
    kanal: 'LFA_COMBO',
    token: 'textSecondary',
    satilir: false,
  },
  {
    // [K] — doktrin damgası, ÇEVRİLMEZ. Emsal: NOT YET · DAY ONE mantraları.
    kimlik: 'mantra',
    rol: 'MANTRA',
    enMetin: 'NOTHING CARRIED IT.',
    trMetin: null,
    kanal: 'LFA_COMBO',
    token: 'brandGold',
    satilir: false,
  },
  {
    kimlik: 'tutuldu',
    rol: 'TUTULDU',
    enMetin: 'Chain closed bare. The record is yours.',
    trMetin: 'Zincir çıplak kapandı. Kayıt senin.',
    kanal: 'LFA_COMBO',
    token: 'brandGold',
    satilir: false,
  },
  {
    // ⚠ SESSİZ KAYIP YOK: bozulan yemin SEBEBİYLE söylenir. Ceza yok, ama
    //   "niye saymadı" sorusu ekranda cevaplanır — susmak bir kayıptır.
    kimlik: 'bozuldu',
    rol: 'BOZULDU',
    enMetin: 'The chain closed carried. It does not count as bare.',
    trMetin: 'Zincir kuşanılı kapandı. Çıplak sayılmaz.',
    kanal: 'LFA_COMBO',
    token: 'textSecondary',
    satilir: false,
  },
  {
    kimlik: 'acilmadi',
    rol: 'ACILMADI',
    enMetin: 'A vow needs something to give up.',
    trMetin: 'Bir yemin, vazgeçilecek bir şey ister.',
    kanal: 'LFA_COMBO',
    token: 'textSecondary',
    satilir: false,
  },
];

/** Bozulma sebebinin oyuncuya giden karşılığı — her dal ADLI, hiçbiri sessiz. */
export const BOZULMA_METNI: Record<BozulmaSebebi, { en: string; tr: string }> = {
  ZINCIR_KAPANMADI: {
    en: 'The chain did not close. Nothing was read.',
    tr: 'Zincir kapanmadı. Hiçbir şey okunmadı.',
  },
  ACILISTA_KUSANILI: {
    en: 'You were carrying when the run started.',
    tr: 'Koşu başlarken kuşanılıydın.',
  },
  KAPANISTA_KUSANILI: {
    en: 'You were carrying when the chain closed.',
    tr: 'Zincir kapanırken kuşanılıydın.',
  },
};

// ═══════════════════════════════════════════════════════════════════════════
// 7. YASAK SÖZLÜKLER
// ═══════════════════════════════════════════════════════════════════════════

/** Sahte aciliyet. Yeminin süresi YOKTUR — geri sayım dili giremez. */
export const YASAK_ACILIYET: readonly string[] = [
  'last chance', 'son şans', 'son sans',
  'limited time', 'sınırlı süre', 'sinirli sure',
  'expires', 'süresi doluyor', 'suresi doluyor',
  'hurry', 'acele et',
  'countdown', 'geri sayım', 'geri sayim',
  'only today', 'sadece bugün', 'sadece bugun',
];

/** Sakinleştirme dili. Zorluk bir bedel değil bir MÜLKİYET KANITIDIR. */
export const YASAK_SAKINLESTIRME: readonly string[] = [
  "don't worry", 'dont worry', 'no pressure', 'take it easy', 'relax',
  'merak etme', 'endişelenme', 'endiselenme', 'acele etme', 'rahat ol',
  'kolay', 'zorlanma',
];

/** Çarpan/ödül dili. Yeminin karşılığı YALNIZ tanımadır. */
export const YASAK_CARPAN: readonly string[] = [
  'multiplier', 'bonus', 'x2', '2x', 'reward multiplier', 'score boost',
  'çarpan', 'carpan', 'ödül çarpanı', 'odul carpani', 'puan katı',
];

/** Referans IP'si. Mekanizma alınır, özel isim ASLA. */
export const YASAK_REFERANS_IP: readonly string[] = [
  'challenge score', 'modifier level', 'penalty level',
];

/** Tutulmuş adlar — kanonik isim sözlüğü tekilliği. */
export const YASAK_TUTULMUS_AD: readonly string[] = [
  'the standing', 'duruş defteri', 'durus defteri', 'the oath',
];

// ═══════════════════════════════════════════════════════════════════════════
// 8. PARK — kapalı kapıların GEREKÇESİ (sebepsiz park YOK)
// ═══════════════════════════════════════════════════════════════════════════

export interface ParkKalemi {
  kimlik: string;
  ne: string;
  /** Niye bu turda inmedi — ÖLÇÜLMÜŞ sebep, "zaman yoktu" DEĞİL. */
  sebep: string;
}

export const PARK: readonly ParkKalemi[] = [
  {
    kimlik: 'acilisGoruntusuDepolama',
    ne: 'Açılış kuşanım görüntüsünü seans boyunca saklayan depolama.',
    sebep:
      'Bugün seans durumu LFA Redis anahtarlarında yaşıyor (lfa.redis.ts) — ' +
      'oraya yazmak LFA state\'ine dokunmaktır (DONUK). Alternatif yeni bir ' +
      'tablodur = şema göçü. İkisi de bu kalemin mandatosu dışında; saf yasa ' +
      'indi, plumbing inmedi.',
  },
  {
    kimlik: 'kusanimSeami',
    ne: 'Seans ortasında kuşanım değişirse yemini düşüren kanca.',
    sebep:
      'Seam ÖLÇÜLDÜ ve LFA DIŞINDA: user.item.service.ts (2 çağrı) + ' +
      'badge.service.ts (2 çağrı), hepsi invalidateEquippedEffectsCache ' +
      'üzerinden. Yani kapatılabilir bir kapı — ama 4 çağrı yeri 2 paylaşımlı ' +
      'dosyada ve açılış depolaması olmadan tek başına anlamsız.',
  },
  {
    kimlik: 'centikToreni',
    ne: 'Çentik yazıldığında oynayacak kutlama.',
    sebep:
      'Kutlama TETİKLERİ şu anda BAŞKA BİR AJANDA (çakışma listesi: LFA drop · ' +
      'Omegatsu kartı · Quantum Reforge · paket teslimi · günlük dönüş). ' +
      'İzole ses/overlay eklemek "celebration routing" yasasını kırardı ' +
      '(achievement host kanon). Çentik bu turda SİCİL SATIRI olarak görünür.',
  },
  {
    kimlik: 'parlamaEfekti',
    ne: 'Çentiğin üzerinde brandGold parlama/nefes.',
    sebep:
      'PARK-OLCUM: bu efekt YENİ bir maliyet sınıfı açar (sürekli çizim) ve ' +
      'bu depoda ana iş parçacığı tabanı (8.33 ms bütçe, iPhone Air) BUGÜN ' +
      'ölçülmedi. Ölçülmemiş maliyet EKLENMEZ — depo bugün üç ayrı kalemde ' +
      'aynı kararı verdi.',
  },
];

// ═══════════════════════════════════════════════════════════════════════════
// 9. KOPYALANMAYACAKLAR — neyi ALMADIK ve NİYE
// ═══════════════════════════════════════════════════════════════════════════

export interface Kopyalanmayan {
  ne: string;
  niye: string;
}

export const KOPYALANMAYACAKLAR: readonly Kopyalanmayan[] = [
  {
    ne: 'Seçilen zorluğun ÖDÜLÜ ÇARPMASI (Challenge Score, modifier seviyesi) ' +
      've o skorun doğrudan sıralamaya girmesi.',
    niye:
      'İki yasa birden kırılırdı: "skor satın alınamaz" (zorluk bir ödül ' +
      'çarpanına dönüşürse zorluk bir ÜRÜN olur) ve LFA mekaniğinin ' +
      'donukluğu. Bizde yemin skora/combo\'ya/drop\'a/sıralamaya DOKUNMAZ.',
  },
  {
    ne: '"+/- ile ceza SEVİYESİ" sayacı.',
    niye:
      'Sayısal ceza merdiveni TME\'nin "SAYMA YOK" kuralını çiğner. Yemin bir ' +
      'SEÇİMDİR, bir kadran değil. Çentik 0→1\'dir.',
  },
  {
    ne: 'Yemin arayüzünün oyun alanının İÇİNE yerleştirilmesi.',
    niye:
      'Tap zone\'a hiçbir yeni jest eklenmez (YASAK-1, iki revert emsali). ' +
      'Yemin satırı oyun alanının ÖNÜNE konur — sistem LFA\'nın ETRAFINA ' +
      'kurulur, İÇİNE değil.',
  },
  {
    ne: 'Referansın özel isimleri (karakter · şehir · hamle · ikonografi).',
    niye:
      'IP asla alınmaz; alınan şey MEKANİZMA ve İLKE. Emsal: LFA Laser — ' +
      'authentic uyarlama, kopyalama değil.',
  },
];
