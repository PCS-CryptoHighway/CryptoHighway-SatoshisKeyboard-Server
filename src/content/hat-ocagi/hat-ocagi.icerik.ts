/**
 * ═══════════════════════════════════════════════════════════════════════════
 * HAT DERİNLİĞİ — "LINE DEPTH" · İÇERİK BİLDİRİMİ (F21.6 · 2026-09-10)
 * (iç ad: hat-ocagi)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ⚠ BU DOSYA BİR SERVİS DEĞİLDİR. Route yok · Prisma yazımı yok · socket yok ·
 *   iOS dosyası değişmedi. Yalnız İÇERİK + KURAL + SAF MEKANİK bildirir ve
 *   `tests/icerik/hat-derinligi-nobet.test.ts` tarafından okunur. Buradaki
 *   fonksiyonlar üretim hattına BAĞLI DEĞİLDİR; şartnamenin sınanabilir hâlidir
 *   ("kural iki yerde durursa mutasyon yeşil kalır" — bu yüzden kural TEK yerde,
 *   burada, ve nöbet burayı sınar).
 *
 * ═══ İLKE ══════════════════════════════════════════════════════════════════
 * **Yatırım tek bir varlığa değil onun AİLESİNE yapılır.**
 * Bugün `masteryCount` relic BAŞINA birikiyor (`@@unique([userId, itemId,
 * level])`), yani aynı hattın başka bir parçasına geçen oyuncu SIFIRDAN
 * başlıyor. Hat derinliği bunu bitirir: sayı parçanın değil HATTIN.
 *
 * ═══ "SERBEST GERİ ALMA" BİR DÜĞMEYLE DEĞİL, YAPIYLA ÇÖZÜLDÜ ═══════════════
 * Harcanacak bir para birimi YOK ve olmayacak (P1X satılamaz · GOLD gerçek
 * parayla alınıyor). Dolayısıyla hat derinliği bir DAĞITIM değil bir TÜREVDİR:
 *     hat derinliği = o hattaki SAHİP OLUNAN relic'lerin masteryCount TOPLAMI
 * Dağıtım olmayınca yanlış dağıtım da olmaz; "reset" bir düğme değil, bir
 * YOKLUKTUR — ve ekranda YAZILIDIR (bkz. `GERI_ALMA`, `METINLER['reset.line']`).
 *
 * ═══ İKİ EKSEN, İKİSİ DE CANLI VE BAYRAKSIZ ════════════════════════════════
 * YAKIT  = ZİNCİR  · `registerIdentityMasteryTick` (lfa.socket.ts, flag YOK)
 * TAVAN  = STREAK  · `recordActivity` → `currentStreak` (flag YOK)
 * Bkz. `KANAL_KANITLARI` — her biri dosya + TANIM sembolü + ÇAĞRI sembolüyle
 * çapalı ("varlık sorgusu kördür": nöbet tanım rolünü ve çağrı rolünü AYRI sayar).
 *
 * 🔴 TAVAN NEDEN `signalLevel` DEĞİL: `mission.progress.service.ts` içinde
 *    `if (paidTier === 4) return 4;` — abonelik seviyeyi ANINDA satın alıyor.
 *    Tavan `currentStreak` olmak zorunda; o dosyanın kendi cümlesi ayrımı
 *    yazıyor ("currentStreak organik … Tier badge sadece currentStreak'e bakar").
 * 🔴 `STREAK_LEVEL_2 = 316` / `STREAK_LEVEL_3 = 640` tavan basamağı olarak
 *    KULLANILMADI — 316 gün içeriği bir yıl ölü bırakırdı. Ölçüldü, reddedildi.
 *
 * ═══ 🔴 ÇIKTI EKONOMİYE DÜŞEMEZ (üretim şartı) ═════════════════════════════
 * Hattın GİRİŞ BİLETİ bugün Gold'la alınıyor: `scripts/seed-tetsu-line.ts`
 * (+bushido/+tempest) → `system_caravan_trader`, 25.000–120.000 Gold; Gold ise
 * gerçek parayla alınabiliyor (`PackDefinition.gold`). Dolayısıyla derinliğe
 * bir EKONOMİK çarpan bağlansaydı, o çarpan gerçek parayla alınmış olurdu:
 *   · "pay-to-win YAPISAL imkânsız" maddesi kırılırdı,
 *   · kimlik relic'lerinin KOZMETİK mührü delinirdi
 *     (`SetCompletionHost.kozmetikParcaMi` — "o parça 'stat vermez' cümlesini
 *      GÖRMEDEN satılırdı").
 * ⇒ ÇIKTI YALNIZ KİMLİK/KANIT EKSENİNDE: unvan derinliği · yaldız grameri ·
 *   CODEX satırı · vitrin. Sıralama satırı HİÇ DEĞİŞMEZ. LFA'ya sıfır temas.
 *
 * ═══ ALMADIĞIMIZ (referans) ════════════════════════════════════════════════
 * Özel ad · pentagram düzeni · sınıf adları · element ikonografisi · düğüm
 * parasının üst barda SATILMASI · ücretli respec · asimetrik giriş bedeli
 * ("geri kalmış hattı ucuzlat" = sahte kıtlığın yumuşak hâli) · dördüncü hat
 * (`SetCompletionHost` "ikinci bir liste yazılmadı, bilerek" mührü duruyor).
 * Alınan TEK şey: **aileye yatırım + tavanı açan merkez + bedelsiz geri alma.**
 */

import { kazanilmisMi } from '../../features/user/item/kazanim';

// ═══════════════════════════════════════════════════════════════════════════
// 0. SİSTEM KİMLİĞİ
// ═══════════════════════════════════════════════════════════════════════════

export const SISTEM = {
  /** Oyuncunun okuduğu ad — EN kanonik. */
  adEN: 'LINE DEPTH',
  /** TR paritesi (oyuncuya görünen normal metin). */
  adTR: 'HAT DERİNLİĞİ',
  /** İç ad — dosya/klasör kimliği. Oyuncu GÖRMEZ. */
  icAd: 'hat-ocagi',
  /** Ölçü birimi: bir DÜĞÜM = bir hat kademesi hakkı. */
  birimEN: 'NODE',
  birimTR: 'DÜĞÜM',
} as const;

/**
 * 🔴 AD SEÇİMİ BİR NÖBETLE ÇARPIŞMAMAK İÇİN ÖLÇÜLDÜ.
 * `tools/numbers/quantum_reforge_adi_guard.py` (iOS) oyuncuya görünen her
 * metinde `\bforge\w*` ve `\brefine\w*` kalıplarını İHLAL sayıyor — mekaniğin
 * adı T18 hükmüyle "Quantum Reforge"a tekilleşti. Bu yüzden bu sistemin adı
 * "…Forge" OLAMAZDI ve olmadı: iç adı Türkçe kaldı (hat ocağı), oyuncunun
 * gördüğü ad LINE DEPTH. Yasak sözlük aşağıda `YASAK_ESKI_AD` olarak yaşar ve
 * bu dosyanın KENDİ metinleri ona karşı taranır.
 */

// ═══════════════════════════════════════════════════════════════════════════
// 1. SÖZLÜK — kapalı kelime dağarcıkları
// ═══════════════════════════════════════════════════════════════════════════

/** Oyunun KAZANIM kanalları. Kapalı liste: kanalı olmayan içerik ÜRETİLMEZ. */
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

/** Bu hattın FİİLEN kullandığı iki kanal — ötekilere YASLANILMADI. */
export const KULLANILAN_KANALLAR: readonly KazanimKanali[] = ['ZINCIR', 'STREAK'] as const;

/**
 * Bu hatta KULLANILMAYAN bayraklar — hepsi "kapalı doğar"
 * (`feature-flag.service.ts` + `schema.prisma` `enabled @default(false)`).
 * Yazılı duruyorlar ki "neden quest'e/sezona bağlamadın" sorusu ölçümle
 * cevaplansın: bağlansaydı içerik KAPALI BİR KAPININ ardında doğardı.
 */
export const KARANLIK_BAYRAKLAR: readonly string[] = [
  'SEASON_ENABLED', 'VIP_ENABLED', 'EVENTS_ENABLED', 'DAILY_ENABLED',
  'FIGHTARENA_ENABLED', 'QUESTS_ENABLED',
] as const;

/** Görsel dil ayrımı — anayasa: kazanılan ile satın alınan AYNI dili konuşmaz. */
export type GorselDil = 'KAZANIM' | 'SATIN_ALIM';

/** KAZANIM tarafı: `brandGold` (Color.swift `FFD700`) — kanıt-rozeti kanonu. */
export const KAZANIM_TOKENLARI: readonly string[] = ['brandGold'] as const;

/**
 * SATIN_ALIM / NÖTR tarafı. İkisi de iOS'ta YAŞAYAN token'lar:
 * `brandMuted` (94A3B8) ve `textBright` (E5E7EB). Uydurma ad yok — nöbet
 * iOS deposunu OKUMAZ (iki repoyu birbirine bağlayan test, ötekinin dosyası
 * taşındığı gün YANLIŞ sebeple kırmızıya döner), ama ad kümesi ölçülmüştür.
 */
export const SATIN_ALIM_TOKENLARI: readonly string[] = ['brandMuted', 'textBright'] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 2. KANAL KANITI — sembolle çapalı (satır kayar, sembol kalır)
// ═══════════════════════════════════════════════════════════════════════════

export interface KanalKaniti {
  kanal: KazanimKanali;
  /** Bu kanalın hattaki ROLÜ. */
  rol: 'YAKIT' | 'TAVAN';
  /** Tanımın yaşadığı dosya (repo köküne göre). */
  dosya: string;
  /** Nöbet bunun TANIM olarak var olduğunu sınar (fonksiyon ya da const-ok). */
  tanimSembolu: string;
  /** Çağrı yüzeyi — varlık ≠ rol; en az bir ÇAĞRI ölçülür. */
  cagriDosyasi: string;
  cagriSembolu: string;
  /** `null` = bayraksız (doğrudan açık). */
  bayrak: string | null;
  /** Oyuncunun bu kanalı BUGÜN gördüğü yüzey (kanal hayali değil, ekranda). */
  gorunurYuzey: string;
}

export const KANAL_KANITLARI: readonly KanalKaniti[] = [
  {
    kanal: 'ZINCIR',
    rol: 'YAKIT',
    dosya: 'src/features/user/item/identity-mastery.service.ts',
    tanimSembolu: 'registerIdentityMasteryTick',
    cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
    cagriSembolu: 'registerIdentityMasteryTick',
    bayrak: null,
    // ItemStageView `statCell("MASTERY", item.isGilded ? "\(m)" : "\(m)/25")`
    gorunurYuzey: 'ItemStageView · MASTERY hücresi ("m/25")',
  },
  {
    kanal: 'STREAK',
    rol: 'TAVAN',
    dosya: 'src/features/mission/mission.progress.service.ts',
    tanimSembolu: 'recordActivity',
    cagriDosyasi: 'src/features/lfa/lfa.socket.ts',
    cagriSembolu: 'recordActivity',
    bayrak: null,
    gorunurYuzey: 'StreakBadge · günlük dönüş sayacı',
  },
] as const;

/**
 * ⚠ DÜRÜSTLÜK NOTU — "kod canlıda ≠ canlıda çalıştı": iki yol da prod'da
 * kurulu ve bayraksız, ama uygulama yayında olmadığı için gerçek oyuncu
 * trafiği bugün ~0. Bu her kanal için aynıdır (ayırt edici DEĞİLDİR) — ama
 * "canlıda çalıştı" diye YAZILMIYOR.
 */
export const KANAL_TRAFIK_NOTU =
  'prod: kurulu + bayraksız · gerçek oyuncu trafiği ~0 (uygulama yayında değil)';

// ═══════════════════════════════════════════════════════════════════════════
// 3. EŞİK — TEK KAYNAK, İKİZ SAYI YASAK
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Bir DÜĞÜM kaç zincir eder. Uydurma DEĞİL: oyunun kendi kazanım adımı
 * (`GILD_THRESHOLD = 25`) — oyuncu bu merdiveni BUGÜN "m/25" olarak görüyor.
 *
 * 🔴 Bu sayı burada İKİNCİ KEZ yazılıyor gibi görünür; nöbet tam olarak bunu
 *    sınar: kaynaktaki literal ile buradaki değer AYRILIRSA kırmızı yanar
 *    (ikiz sayı yasası). Ayrıca iOS tarafında ÜÇÜNCÜ bir kopya yaşıyor —
 *    `ItemStageView` "\(m)/25" dizesini ELLE basıyor. O kopya bu turda
 *    dokunulmadı (başka hat), ama BİLİNEN bir ayrışma riskidir ve raporda
 *    yazılıdır.
 */
export const HAT_DUGUM_MALIYETI = 25;

export const ESIK_KAYNAGI = {
  dosya: 'src/features/user/item/identity-mastery.service.ts',
  sembol: 'GILD_THRESHOLD',
} as const;

/** Kademelerin oturduğu düğüm sayıları — kesin artan, zar YOK, gizli YOK. */
export const KADEME_DUGUMLERI: readonly number[] = [1, 3, 5, 8, 12] as const;

/**
 * ═══ KAZANIM EĞRİSİ — deponun KENDİ kabul edilmiş temposundan türetildi ═══
 * `src/features/quest/quest.katalogu.ts` günlük hedefleri 1 / 3 / 5 / 10
 * Omegatsu ve o dosyanın "ULAŞILABİLİRLİK YASASI" başlığı bu sayıların
 * "o gün oyunu açan HER oyuncunun tetikleyebileceği" tempo olduğunu şart
 * koşuyor. Tahmin değil, KABUL EDİLMİŞ TABAN:
 *
 *   ilk düğüm (25 zincir):  1/gün → 25. gün · 3/gün → 9. gün
 *                           5/gün →  5. gün · 10/gün → 3. gün
 *
 * Tavan (streak günü) aynı aralıkta yürüdüğü için iki eksen 3–9. günde
 * KENDİLİĞİNDEN buluşur; uydurma bir eşik yazmaya gerek kalmadı.
 */
export const EGRI_NOTU: readonly string[] = [
  '1 zincir/gün → ilk düğüm 25. gün (kimse dışarıda kalmıyor)',
  '3 zincir/gün → 9. gün (daily_omegatsu_3 "CHAIN DISCIPLINE")',
  '5 zincir/gün → 5. gün (daily_omegatsu_5)',
  '10 zincir/gün → 3. gün (daily_omegatsu_10 "STOP COUNTING")',
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 4. HATLAR — üç tane, KODDA KAYITLI; dördüncüsü İCAT EDİLMEDİ
// ═══════════════════════════════════════════════════════════════════════════

export type HatKimligi = 'bushido' | 'tempest' | 'tetsu';

export interface Hat {
  kimlik: HatKimligi;
  /** Sunucudaki itemCode ön eki — `IDENTITY_PREFIXES` ile AYNI olmak zorunda. */
  onEk: string;
  /** 5/5 toplayınca kazanılan mevcut unvan (DEĞİŞTİRİLMEDİ, üstüne inşa edildi). */
  setUnvani: string;
  /** Hattın mantrası — EN kanonik, [K] mühürlü (doktrin satırı, çevrilmez). */
  mantra: string;
}

export const HATLAR: readonly Hat[] = [
  {
    kimlik: 'bushido',
    onEk: 'BUSHIDO_',
    setUnvani: 'STILL HAND',
    mantra: 'You do not sharpen one blade. You sharpen the hand that holds them all.',
  },
  {
    kimlik: 'tempest',
    onEk: 'TEMPEST_',
    setUnvani: 'STORMBORN',
    mantra: 'One strike is weather. A season of strikes is a climate.',
  },
  {
    kimlik: 'tetsu',
    onEk: 'TETSU_',
    setUnvani: 'UNBROKEN',
    mantra: 'Iron does not count the days. It carries them.',
  },
] as const;

/** Sunucu ön ekleri — nöbet bunu `IDENTITY_PREFIXES` literaliyle karşılaştırır. */
export const HAT_ON_EKLERI: readonly string[] = HATLAR.map((h) => h.onEk);

// ═══════════════════════════════════════════════════════════════════════════
// 5. KADEMELER — unvan DERİNLİĞİ (çıktının tamamı budur)
// ═══════════════════════════════════════════════════════════════════════════

export interface Kademe {
  kimlik: string;
  hat: HatKimligi;
  /** Açıldığı düğüm sayısı. */
  dugum: number;
  /** Kademe adı — EN kanonik, [K] (set unvanlarıyla aynı sınıf). */
  adEN: string;
  /** Kademe cümlesi — EN kanonik, [K]. */
  enMetin: string;
  token: string;
  gorselDil: GorselDil;
  kanal: KazanimKanali;
}

/**
 * ⚠ TON: TME. Zorluk bir BEDEL değil bir MÜLKİYET KANITIDIR. "Sakinleştirme"
 *   dili (merak etme / acele etme / rahatla) bu dosyada YASAKTIR ve nöbet
 *   `YASAK_SAKINLESTIRME` ile tarar.
 * ⚠ Kademeler set unvanının YERİNE GEÇMEZ, ALTINA yazılır: STILL HAND kalır,
 *   derinlik onun kaç düğüm derinde durduğunu söyler.
 */
export const KADEMELER: readonly Kademe[] = [
  // ── BUSHIDO — durgunluk ────────────────────────────────────────────────
  { kimlik: 'bushido.d1', hat: 'bushido', dugum: 1, adEN: 'UNSHAKEN GRIP',
    enMetin: 'Twenty-five chains, one grip. The hand learned before you did.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
  { kimlik: 'bushido.d2', hat: 'bushido', dugum: 3, adEN: 'QUIET EDGE',
    enMetin: 'You stopped hunting the peak. The peak began arriving on time.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
  { kimlik: 'bushido.d3', hat: 'bushido', dugum: 5, adEN: 'NO WASTED MOTION',
    enMetin: 'Five nodes deep. Nothing in the run is decoration any more.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
  { kimlik: 'bushido.d4', hat: 'bushido', dugum: 8, adEN: 'THE HAND THAT WAITS',
    enMetin: 'Waiting is the hardest thing you have practised. It shows.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
  { kimlik: 'bushido.d5', hat: 'bushido', dugum: 12, adEN: 'ONE CUT, NO SECOND',
    enMetin: 'Twelve nodes. The line answers before the thought finishes.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },

  // ── TEMPEST — fırtına ──────────────────────────────────────────────────
  { kimlik: 'tempest.d1', hat: 'tempest', dugum: 1, adEN: 'FIRST GUST',
    enMetin: 'The first twenty-five were the loudest. They always are.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
  { kimlik: 'tempest.d2', hat: 'tempest', dugum: 3, adEN: 'THE FORK',
    enMetin: 'The strike split and both halves landed. That was not luck.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
  { kimlik: 'tempest.d3', hat: 'tempest', dugum: 5, adEN: 'EYE OF THE TURN',
    enMetin: 'You found the still centre of your own speed.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
  { kimlik: 'tempest.d4', hat: 'tempest', dugum: 8, adEN: 'THUNDER BEFORE THE COUNT',
    enMetin: 'Eight nodes. The sound arrives before the number does.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
  { kimlik: 'tempest.d5', hat: 'tempest', dugum: 12, adEN: 'THE STORM DOES NOT ASK',
    enMetin: 'Twelve nodes. Nobody gave you this weather.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },

  // ── TETSU — demir ──────────────────────────────────────────────────────
  { kimlik: 'tetsu.d1', hat: 'tetsu', dugum: 1, adEN: 'COLD IRON',
    enMetin: 'It hurt and you came back. That is the whole entry.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
  { kimlik: 'tetsu.d2', hat: 'tetsu', dugum: 3, adEN: 'THE SECOND STRIKE',
    enMetin: 'The first blow proves nothing. The second one is the line.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
  { kimlik: 'tetsu.d3', hat: 'tetsu', dugum: 5, adEN: 'NO CRACK REPORTED',
    enMetin: 'Five nodes under load. The metal kept its shape.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
  { kimlik: 'tetsu.d4', hat: 'tetsu', dugum: 8, adEN: 'WEIGHT THAT STAYS',
    enMetin: 'Eight nodes. The weight did not leave — you grew under it.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
  { kimlik: 'tetsu.d5', hat: 'tetsu', dugum: 12, adEN: 'IT HOLDS LONGER THAN YOU',
    enMetin: 'Twelve nodes deep. It is going to hurt more, and you know it now.',
    token: 'brandGold', gorselDil: 'KAZANIM', kanal: 'ZINCIR' },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 6. ÇIKTI — YALNIZ KİMLİK/KANIT EKSENİ
// ═══════════════════════════════════════════════════════════════════════════

export type CiktiAlani = 'UNVAN_DERINLIGI' | 'YALDIZ_GRAMERI' | 'CODEX_SATIRI' | 'VITRIN';

export const CIKTI_ALANLARI: readonly CiktiAlani[] = [
  'UNVAN_DERINLIGI', 'YALDIZ_GRAMERI', 'CODEX_SATIRI', 'VITRIN',
] as const;

export interface Odul {
  kimlik: string;
  alan: CiktiAlani;
  enMetin: string;
  trMetin: string;
  /**
   * 🔴 DAİMA false — ekonomik çarpan gerçek parayla alınmış olurdu.
   * ⚠ TİP `boolean`, literal `false` DEĞİL: kuralı TİPE gömmek mutasyonu
   *   DERLENMEZ yapardı ve derlenmeyen mutasyon kanıt değildir
   *   (`Tests: 0 total` bir başarı değil bir körlüktür). Kuralı NÖBET tutar.
   */
  ekonomikEtki: boolean;
  /** 🔴 DAİMA null — bu hat hiçbir para birimi vermez/almaz. */
  paraBirimi: string | null;
  /** 🔴 DAİMA false — sıralama ÇİĞ APS olarak kalır. */
  siralamaEtkisi: boolean;
  /** 🔴 DAİMA false — LFA mekaniği DONUK (combo/drop/tier/quantum/pasif). */
  lfaTemasi: boolean;
  kanal: KazanimKanali;
}

export const ODULLER: readonly Odul[] = [
  {
    kimlik: 'odul.unvan',
    alan: 'UNVAN_DERINLIGI',
    enMetin: 'Your earned title gains a depth rung: STILL HAND · UNSHAKEN GRIP.',
    trMetin: 'Kazanılmış unvanın bir derinlik kademesi kazanır: STILL HAND · UNSHAKEN GRIP.',
    ekonomikEtki: false, paraBirimi: null, siralamaEtkisi: false, lfaTemasi: false,
    kanal: 'ZINCIR',
  },
  {
    kimlik: 'odul.yaldiz',
    alan: 'YALDIZ_GRAMERI',
    enMetin: 'The gold star on the line counts nodes, not purchases.',
    trMetin: 'Hattın altın yıldızı düğümleri sayar, satın almaları değil.',
    ekonomikEtki: false, paraBirimi: null, siralamaEtkisi: false, lfaTemasi: false,
    kanal: 'ZINCIR',
  },
  {
    kimlik: 'odul.codex',
    alan: 'CODEX_SATIRI',
    enMetin: 'The CODEX row carries the line depth next to the set count.',
    trMetin: 'CODEX satırı, set sayacının yanında hat derinliğini de taşır.',
    ekonomikEtki: false, paraBirimi: null, siralamaEtkisi: false, lfaTemasi: false,
    kanal: 'ZINCIR',
  },
  {
    kimlik: 'odul.vitrin',
    alan: 'VITRIN',
    enMetin: 'Visitors read the depth on your showcase. They cannot buy it.',
    trMetin: 'Ziyaretçiler vitrinde derinliğini okur. Satın alamazlar.',
    ekonomikEtki: false, paraBirimi: null, siralamaEtkisi: false, lfaTemasi: false,
    kanal: 'STREAK',
  },
] as const;

/**
 * Reddedilen çıktı sözlüğü — adayın önerdiği ödüller BURADA, gerekçesiyle.
 * Nöbet ÖDÜL metinlerini bu sözlüğe karşı tarar: biri geri sızarsa kırmızı.
 *
 * ⚠ SÖZLÜK KASTEN DAR (emsal: `quantum_reforge_adi_guard.py` "yanlış alarm
 *   veren nöbet bir hafta içinde kapatılır"). Çıplak `gold` BURADA YOKTUR:
 *   bu oyunda "gold" hem para birimi hem RENK adıdır ve kanıt-rozeti dilinin
 *   ta kendisidir ("they do not wear the gold"). Para birimi tarafı SÖZDE
 *   değil YAPIDA tutulur: `Odul.paraBirimi === null` + `PARA_BIRIMLERI`.
 *   Metinde yalnız TARTIŞMASIZ vaat kalıpları aranır.
 */
export const YASAK_CIKTI_SOZLUGU: readonly string[] = [
  'harvest', 'hasat', 'yield rate',
  'market band', 'dağıtım bandı', 'distribution band',
  'quest purse', 'görev kesesi',
  'earn gold', 'gold reward', 'gold bonus', 'extra gold', 'altın ödül',
  'p1x', 'payout', 'discount', 'indirim',
  'multiplier', 'çarpan',
  'drop rate', 'düşüş oranı',
  'score', 'skor', 'leaderboard', 'sıralama puanı', 'rank points',
] as const;

/** Oyunun para birimleri — ödül YAPISI bunlardan birini taşıyamaz. */
export const PARA_BIRIMLERI: readonly string[] = ['GOLD', 'P1X'] as const;

/** LFA'nın DONUK yüzeyleri — ödül metni bunlardan birini VAAT EDEMEZ. */
export const LFA_DONUK_SOZLUGU: readonly string[] = [
  'combo', 'drop', 'tier', 'quantum', 'passive', 'pasif',
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 7. SATIŞ + GERİ ALMA
// ═══════════════════════════════════════════════════════════════════════════

export const SATIS = {
  satilir: false,
  paket: null,
  teklifRayi: false,
  abonelik: false,
  /** Yakıt da tavan da satılamaz — hattın İKİ tarafı da kapalı. */
  gerekce:
    'Yakıt (Omegatsu zinciri) satılamaz; tavan (streak günü) satılamaz. ' +
    'Hiçbir paket/teklif rayı/abonelik kademesi bu hatta yazılmaz. P1X\'e dokunulmadı.',
  /** Nöbetin ücretli raylarda ARAYACAĞI kimlikler. */
  yasakKodlar: ['LINE_DEPTH', 'HAT_OCAGI', 'LINE_NODE', 'DEPTH_NODE'] as readonly string[],
} as const;

export const GERI_ALMA = {
  /** Bedel SIFIR ve sıfırdan başka bir değer alamaz. */
  bedel: 0,
  /**
   * Mekanizma: TÜREV. Dağıtım yok ⇒ geri alma da yok ⇒ "yanlış dağıtım
   * korkusu" mekanikten KALKTI (adayın ilkesinin daha güçlü hâli).
   */
  mekanizma: 'TUREV' as const,
  /** Ekranda YAZILI olmak zorunda — nöbet METINLER içinde arar. */
  ekranMetniKimligi: 'reset.line',
  /** Bu hat hiçbir para birimi HARCAMAZ. */
  harcananParaBirimi: null,
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 8. HAREKET / EFEKT — ölçülmeyen maliyet EKLENMEZ
// ═══════════════════════════════════════════════════════════════════════════

/** RDL'nin TEK hareket sözlüğü (`RDLMotion.swift`) — kapalı liste. */
export const RDL_HAREKET_TOKENLARI: readonly string[] = [
  'tapIn', 'tapOut', 'state', 'reveal', 'panel', 'arrive', 'ceremony',
] as const;

export interface Hareket {
  kimlik: string;
  /** RDL token adı — kapalı listeden. */
  token: string;
  /** Çağrı biçimi — `RDLMotion.` ile BAŞLAMAK zorunda (Reduce Motion kapısı). */
  cagri: string;
  /** Bu efektin EKLEDİĞİ yeni çizim katmanı sayısı. 0 = yeni katman yok. */
  yeniKatman: number;
  tekrar: 'TEK_SEFER' | 'REPEAT_FOREVER';
  /** `REPEAT_FOREVER` ise ZORUNLU. */
  onDisappearDurur: boolean;
  disablesAnimationsSnap: boolean;
  /** Reduce Motion açıkken ne GÖRÜNÜR — boşluk DEĞİL, dürüst hâl. */
  reduceMotionHali: string;
  /** Yaşam döngüsü — ne zaman başlar, ne zaman DURUR. */
  yasamDongusu: string;
  /**
   * Ana iş parçacığı ölçümü (ms). `null` = ÖLÇÜLMEDİ.
   * 🔴 YASA: ölçülmemiş bir efekt YENİ KATMAN ekleyemez; ekliyorsa PARK'tır.
   */
  msOlcumu: number | null;
  durum: 'AKTIF' | 'PARK-OLCUM';
  /** PARK ise sebebi YAZILI olmak zorunda. */
  parkSebebi: string | null;
}

/**
 * ⚠ BU DEPO BUGÜN ÜÇ KALEMDE AYNI KARARI VERDİ: taban ölçümü yokken görsel
 *   maliyet EKLENMEDİ. Aynı kararı burada da veriyorum ve sınırı NET yazıyorum:
 *   ms iddiası YOK. Elimde cihaz ölçümü yok; "muhtemelen ucuz" demek bu
 *   deponun yasak listesinde. Bu yüzden ölçü birimi ms DEĞİL KATMAN'dır:
 *   yeni katman 0 ise efekt, zaten çizilen bir görünümün token'lı durum
 *   geçişidir (RDL'nin `state`/`reveal` tam olarak bunun için var).
 */
export const HAREKETLER: readonly Hareket[] = [
  {
    kimlik: 'hareket.dugum-varisi',
    token: 'reveal',
    cagri: 'RDLMotion.akici(.reveal) { dugum = yeni }',
    yeniKatman: 0,
    tekrar: 'TEK_SEFER',
    onDisappearDurur: false,
    disablesAnimationsSnap: false,
    reduceMotionHali:
      'Sayı ANINDA yerine oturur; kapsül yalnız opaklıkla gelir (travel=false ' +
      'sınıfı — HIG ayrımı). Boşluk kalmaz, kademe adı zaten yazılıdır.',
    yasamDongusu:
      'Düğüm sayısı değiştiğinde BİR kez koşar (220 ms, RDLMotion.reveal), ' +
      'biter ve durur. Zamanlayıcı yok, tekrar yok, onAppear döngüsü yok.',
    msOlcumu: null,
    // 🔴 2026-09-10 akşamı PARK'a ÇEKİLDİ: iOS taban ölçümü artık VAR ve
    //    KIRMIZI (`karne/perf-taban-2026-08-22/OLCUM.md` build 360 · iPhone
    //    Air · min 107 fps, kapı ≥110 ✗ · hitch 14,5 ms/s, kapı ≤5 ✗). Belge
    //    park efektlerini BLOK B'ye bağlıyor: yalnız önce/sonra cihaz
    //    örnekleriyle iner. "0 yeni katman" bir maliyetin YOKLUĞU değil,
    //    ÖLÇÜLMEMİŞ bir maliyettir; sevk edilen iOS hâli Reduce Motion
    //    hâlinin ta kendisi (snap). iOS nöbeti (`hat_ocagi_guard.py` Y4)
    //    bu kayıt AKTİF derse kırmızı yanar — iki depo tek karar taşır.
    durum: 'PARK-OLCUM',
    parkSebebi:
      'iOS taban ölçümü KIRMIZI (build 360: min 107 fps · hitch 14,5 ms/s); ' +
      'ölçülmemiş maliyet eklenmez. BLOK B önce/sonra örneğiyle açılır; ' +
      'sevk edilen hâl Reduce Motion hâlidir (snap).',
  },
  {
    kimlik: 'hareket.derinlik-supurmesi',
    token: 'ceremony',
    cagri: 'RDLMotion.akici(.ceremony) { supurme = true }',
    yeniKatman: 2, // gradyan maske + parlaklık katmanı
    tekrar: 'TEK_SEFER',
    onDisappearDurur: true,
    disablesAnimationsSnap: true,
    reduceMotionHali:
      'Süpürme HİÇ çalışmaz; kademe adı ve düğüm sayısı statik olarak ' +
      'brandGold\'a döner — dürüst hâl, boşluk değil.',
    yasamDongusu: 'Kademe açıldığı an bir kez; onDisappear ile kesilir.',
    msOlcumu: null,
    durum: 'PARK-OLCUM',
    parkSebebi:
      'İKİ yeni çizim katmanı ekliyor; taban ölçümü VAR ve KIRMIZI ' +
      '(build 360: min 107 fps · hitch 14,5 ms/s, kapı ≤5 ✗). BLOK B önce/sonra ' +
      'cihaz örneğiyle açılır; ölçülmemiş maliyet eklenmez.',
  },
  {
    kimlik: 'hareket.kademe-kutlamasi',
    token: 'ceremony',
    cagri: 'RDLMotion.akici(.ceremony) { kutlama = true }',
    yeniKatman: 3, // overlay + parçacık + arka perde
    tekrar: 'TEK_SEFER',
    onDisappearDurur: true,
    disablesAnimationsSnap: true,
    reduceMotionHali:
      'Overlay yerine achievement host satırı: kademe adı + tek satır cümle, ' +
      'hareketsiz.',
    yasamDongusu:
      'Kademe kazanıldığında bir kez; CelebrationExclusion kapılarına tabi, ' +
      'achievement host\'a bağlı (izole ses YOK — izole ses gürültüdür).',
    msOlcumu: null,
    durum: 'PARK-OLCUM',
    parkSebebi:
      'Taban KIRMIZI (build 360: min 107 fps · hitch 14,5 ms/s) + ÇAKIŞMA: ' +
      'ödül/kutlama overlay TETİKLERİ bu turda başka bir hatta açık. Kutlama ' +
      'grameri (PnLCelebrationOverlay DNA) yazıldı, tetik BAĞLANMADI.',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 9. UX — hangi yüzey, kaç dokunuş, boş durum, erişilebilirlik
// ═══════════════════════════════════════════════════════════════════════════

export interface UXYuzeyi {
  kimlik: string;
  /** Hangi ekranda yaşar. */
  yuzey: string;
  /** Oyuncunun oraya ulaşması için gereken dokunuş sayısı. */
  dokunusSayisi: number;
  /** Dokunulabilir mi — dokunulabilirse 44pt ve DÜĞME rolü ZORUNLU. */
  dokunulabilir: boolean;
  dokunmaHedefiPt: number;
  voiceOverRolu: 'DUGME' | 'METIN';
  voiceOverEtiketi: string;
  bosDurumEN: string;
  bosDurumTR: string;
}

export const UX_YUZEYLERI: readonly UXYuzeyi[] = [
  {
    kimlik: 'ux.codex-satiri',
    yuzey: 'Profile → Inventory → CODEX (mevcut satır; yeni ekran AÇILMAZ)',
    dokunusSayisi: 0, // zaten görünür — kazanılmış ödüle 3 adım kusuru tekrarlanmadı
    dokunulabilir: true,
    dokunmaHedefiPt: 44,
    voiceOverRolu: 'DUGME',
    voiceOverEtiketi: 'BUSHIDO line depth, node 3 of ceiling 7. Opens details.',
    bosDurumEN: 'FIRST NODE AT 25 CHAINS',
    bosDurumTR: 'İLK DÜĞÜM 25 ZİNCİRDE',
  },
  {
    kimlik: 'ux.derinlik-sayfasi',
    yuzey: 'LINE DEPTH ayrıntısı — CODEX satırının İÇİNDE açılır (tek dokunuş; yeni ekran AÇILMAZ, rota yok)',
    dokunusSayisi: 1,
    dokunulabilir: true,
    dokunmaHedefiPt: 44,
    voiceOverRolu: 'DUGME',
    voiceOverEtiketi: 'Line depth details. Rungs, ceiling and contributing relics.',
    bosDurumEN: 'NO CHAINS ON THIS LINE YET. WEAR A PIECE AND RUN ONE.',
    bosDurumTR: 'BU HATTA HENÜZ ZİNCİR YOK. BİR PARÇA KUŞAN VE BİR KOŞU KAPAT.',
  },
  {
    kimlik: 'ux.katki-listesi',
    yuzey: 'LINE DEPTH ayrıntısı · katkı listesi (hangi parça kaç zincir getirdi) — CODEX satırında, yerinde',
    dokunusSayisi: 1,
    dokunulabilir: false,
    dokunmaHedefiPt: 44,
    voiceOverRolu: 'METIN',
    voiceOverEtiketi: 'Contribution list. Earned pieces are gold, bought pieces are neutral.',
    bosDurumEN: 'NOTHING WORN ON THIS LINE',
    bosDurumTR: 'BU HATTA KUŞANILI PARÇA YOK',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 10. METİNLER — EN kanonik; [K] olmayanın TR paritesi ZORUNLU
// ═══════════════════════════════════════════════════════════════════════════

export interface Metin {
  kimlik: string;
  enMetin: string;
  /** [K] mühürlü doktrin satırlarında `null` — bilerek çevrilmez. */
  trMetin: string | null;
  /** `'K'` = doktrin/mantra (çevrilmez) · `null` = normal metin (TR şart). */
  ceviriMuhru: 'K' | null;
  kanal: KazanimKanali;
  gorselDil: GorselDil;
  token: string;
}

export const METINLER: readonly Metin[] = [
  {
    kimlik: 'baslik',
    enMetin: 'LINE DEPTH',
    trMetin: 'HAT DERİNLİĞİ',
    ceviriMuhru: null, kanal: 'ZINCIR', gorselDil: 'KAZANIM', token: 'brandGold',
  },
  {
    kimlik: 'altbaslik',
    enMetin: 'Depth belongs to the line, not to one piece.',
    trMetin: 'Derinlik hattın, tek parçanın değil.',
    ceviriMuhru: null, kanal: 'ZINCIR', gorselDil: 'KAZANIM', token: 'brandGold',
  },
  {
    kimlik: 'yakit',
    enMetin: 'Every chain you close while wearing this line adds one. Twenty-five make a node.',
    trMetin: 'Bu hattı kuşanırken kapattığın her zincir bir ekler. Yirmi beşi bir düğüm eder.',
    ceviriMuhru: null, kanal: 'ZINCIR', gorselDil: 'KAZANIM', token: 'brandGold',
  },
  {
    kimlik: 'tavan',
    enMetin: 'Your ceiling is the number of days you came back. Miss a day and it returns to one.',
    trMetin: 'Tavanın geri döndüğün gün sayısıdır. Bir gün kaçırırsan bire döner.',
    ceviriMuhru: null, kanal: 'STREAK', gorselDil: 'KAZANIM', token: 'brandGold',
  },
  {
    kimlik: 'tavan.duvar',
    enMetin: 'The chains are there. The days are not — yet. The ceiling is not a paywall; it is the count of days you actually returned.',
    trMetin: 'Zincirler var. Günler henüz yok. Tavan bir ödeme duvarı değil; gerçekten geri döndüğün günlerin sayısı.',
    ceviriMuhru: null, kanal: 'STREAK', gorselDil: 'KAZANIM', token: 'brandGold',
  },
  {
    kimlik: 'reset.line',
    enMetin: 'Nothing is spent here, so nothing can be misspent. Swap your pieces whenever you want — the count follows the line.',
    trMetin: 'Burada hiçbir şey harcanmaz, bu yüzden yanlış harcanamaz. Parçalarını istediğin zaman değiştir — sayı hattı izler.',
    ceviriMuhru: null, kanal: 'ZINCIR', gorselDil: 'KAZANIM', token: 'brandGold',
  },
  {
    kimlik: 'satin.alinan.katki',
    // 🔴 Anayasanın "KAZANILAN ≠ SATIN ALINAN" maddesinin oyuncu diline
    //    çevrilmiş hâli. Gizlemek de yalan olurdu, altın giydirmek de.
    enMetin: 'Bought pieces still count. They just do not wear the gold.',
    trMetin: 'Satın alınan parçalar da sayılır. Yalnız altını giymezler.',
    ceviriMuhru: null, kanal: 'ZINCIR', gorselDil: 'SATIN_ALIM', token: 'brandMuted',
  },
  {
    kimlik: 'katki.basligi',
    enMetin: 'WHO CARRIED THIS LINE',
    trMetin: 'BU HATTI KİM TAŞIDI',
    ceviriMuhru: null, kanal: 'ZINCIR', gorselDil: 'KAZANIM', token: 'brandGold',
  },
  {
    kimlik: 'sistem.mantra',
    enMetin: 'Nothing here was ever spent, so nothing here can be lost. The line only remembers.',
    trMetin: null,
    ceviriMuhru: 'K', kanal: 'ZINCIR', gorselDil: 'KAZANIM', token: 'brandGold',
  },
  {
    kimlik: 'mantra.bushido',
    enMetin: 'You do not sharpen one blade. You sharpen the hand that holds them all.',
    trMetin: null,
    ceviriMuhru: 'K', kanal: 'ZINCIR', gorselDil: 'KAZANIM', token: 'brandGold',
  },
  {
    kimlik: 'mantra.tempest',
    enMetin: 'One strike is weather. A season of strikes is a climate.',
    trMetin: null,
    ceviriMuhru: 'K', kanal: 'ZINCIR', gorselDil: 'KAZANIM', token: 'brandGold',
  },
  {
    kimlik: 'mantra.tetsu',
    enMetin: 'Iron does not count the days. It carries them.',
    trMetin: null,
    ceviriMuhru: 'K', kanal: 'ZINCIR', gorselDil: 'KAZANIM', token: 'brandGold',
  },
] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 11. YASAK SÖZLÜKLER — nöbetin tarayacağı kelimeler
// ═══════════════════════════════════════════════════════════════════════════

/** Sahte aciliyet — geri sayım / "son şans" dili YASAK. */
export const YASAK_ACILIYET: readonly string[] = [
  'last chance', 'son şans', 'ends in', 'ends tonight', 'hurry', 'acele et',
  'only today', 'sadece bugün', 'limited time', 'sınırlı süre', 'countdown',
  'geri sayım', 'expires', 'süresi doluyor', 'act now', 'şimdi harekete geç',
] as const;

/** Sakinleştirme dili — TME tonunun karşıtı; bu depoda nöbeti var. */
export const YASAK_SAKINLESTIRME: readonly string[] = [
  'don\'t worry', 'no pressure', 'take it easy', 'relax', 'no rush',
  'merak etme', 'endişelenme', 'acele yok', 'rahatla', 'takma kafana',
] as const;

/** Referans IP'si — ASLA taşınmaz. */
export const YASAK_REFERANS_IP: readonly string[] = [
  'fighting heart', 'pentagram', 'conqueror', 'sheltered', 'vicious',
  'harmonious', 'recall', 'respec',
] as const;

/**
 * Mekaniğin ESKİ adları — T18 mührü. `quantum_reforge_adi_guard.py` ile aynı
 * sözlük: oyuncunun okuduğu cümlede geçemez.
 */
export const YASAK_ESKI_AD: readonly string[] = ['forge', 'refine', 'refinement'] as const;

// ═══════════════════════════════════════════════════════════════════════════
// 12. SAF MEKANİK — nöbetin DAVRANIŞ sınavı (metin değil)
// ═══════════════════════════════════════════════════════════════════════════

export interface HatRelic {
  itemCode: string;
  masteryCount: number;
  quantity: number;
  /** `kazanim.ts` sözlüğünden. */
  acquisition: string;
}

/**
 * Bir parçanın hattaki KATKISININ tonu. Kazanılmışsa altın, değilse nötr.
 * Kural TEK yerde: `kazanilmisMi` (kazanim.ts) — ikinci bir liste yazılmaz.
 */
export function hatTonu(acquisition: string): string {
  return kazanilmisMi(acquisition) ? 'brandGold' : 'brandMuted';
}

/**
 * TAVAN — `currentStreak` gün sayısı doğrudan tavandır.
 * 🔴 `paidTier`/`signalLevel` OKUNMAZ: `computeLevel` içinde
 *    `if (paidTier === 4) return 4;` var; oradan beslenen bir tavan
 *    ABONELİKLE SATIN ALINMIŞ olurdu.
 */
export function tavan(currentStreak: number): number {
  return Math.max(0, Math.trunc(currentStreak));
}

/** Zincir toplamı kaç düğüm eder (aşağı yuvarlar — yarım düğüm YOKTUR). */
export function dugumSayisi(zincirToplami: number): number {
  if (zincirToplami <= 0) return 0;
  return Math.floor(zincirToplami / HAT_DUGUM_MALIYETI);
}

/** Hattın parçaları — sahip olunanlar (quantity > 0). */
export function hattinParcalari(hat: HatKimligi, relics: readonly HatRelic[]): HatRelic[] {
  const tanim = HATLAR.find((h) => h.kimlik === hat);
  if (!tanim) return [];
  return relics.filter((r) => r.quantity > 0 && r.itemCode.startsWith(tanim.onEk));
}

export interface HatDerinligi {
  hat: HatKimligi;
  /** Hattaki TÜM zincirler (aile toplamı — asıl fikir budur). */
  zincir: number;
  /** Bunun KAZANILMIŞ parçalardan gelen kısmı. */
  kazanilmisZincir: number;
  /** Tavan olmasaydı hak edilecek düğüm. */
  dugumHakki: number;
  tavan: number;
  /** Fiilen açık düğüm = min(hak, tavan). */
  dugum: number;
  /** Tavanın tuttuğu düğüm sayısı (dürüstlük: gizlenmez, YAZILIR). */
  tavaninTuttugu: number;
  /** Yalnız kazanılmış zincirlerden gelen düğüm — altın SAYAÇ budur. */
  kazanilmisDugum: number;
  /** Sayının tonu: tamamı kazanılmışsa altın, karışıksa nötr. */
  ton: string;
}

/**
 * HAT DERİNLİĞİ — türev, dağıtım değil.
 *
 * ⚠ TON KURALI (anayasa: kazanılan ile satın alınan aynı görsel dili
 *   paylaşmaz): toplam sayı ancak TAMAMI kazanılmış parçalardan geliyorsa
 *   altın giyer. Karışımda toplam NÖTR kalır ve altın yıldız yalnız
 *   `kazanilmisDugum`u sayar — CODEX'teki "★ setGilded/5" grameriyle aynı.
 */
export function hatDerinligi(
  hat: HatKimligi,
  relics: readonly HatRelic[],
  currentStreak: number,
): HatDerinligi {
  const parcalar = hattinParcalari(hat, relics);
  const zincir = parcalar.reduce((t, r) => t + Math.max(0, r.masteryCount), 0);
  const kazanilmisZincir = parcalar
    .filter((r) => kazanilmisMi(r.acquisition))
    .reduce((t, r) => t + Math.max(0, r.masteryCount), 0);

  const dugumHakki = dugumSayisi(zincir);
  const t = tavan(currentStreak);
  const dugum = Math.min(dugumHakki, t);

  return {
    hat,
    zincir,
    kazanilmisZincir,
    dugumHakki,
    tavan: t,
    dugum,
    tavaninTuttugu: Math.max(0, dugumHakki - dugum),
    kazanilmisDugum: Math.min(dugumSayisi(kazanilmisZincir), t),
    ton: zincir > 0 && kazanilmisZincir === zincir ? 'brandGold' : 'brandMuted',
  };
}

/** Açılmış kademeler — düğüm sayısına göre, gizli eşik YOK. */
export function acikKademeler(hat: HatKimligi, dugum: number): Kademe[] {
  return KADEMELER.filter((k) => k.hat === hat && k.dugum <= dugum);
}

/** Bir sonraki kademe (varsa) — "ne kadar kaldı" dürüstçe gösterilir. */
export function sonrakiKademe(hat: HatKimligi, dugum: number): Kademe | null {
  const sirali = KADEMELER.filter((k) => k.hat === hat).sort((a, b) => a.dugum - b.dugum);
  return sirali.find((k) => k.dugum > dugum) ?? null;
}
