/**
 * KİŞİ BAZLI HUNİ — dört sayının TEK hesaplandığı yer (2026-08-16).
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR
 *
 * `rollupDailyKpi` gecelik koşuyor ve `dau` + `events.<ad>` yazıyor. Bu HAM
 * SAYIDIR, ORAN DEĞİL — ve planın okumayı şart koştuğu dört sayının hiçbirini
 * vermez. Daha kötüsü: olay sayısı KİŞİ sayısı değildir. `store_view = 23`
 * bir kişinin 23 kez bakması olabilir; nitekim ÖYLEYDİ — 23 olay, **3 kişi**.
 * Olay bazlı bir "ödeyen%" sayısı yalnızca yanlış değil, YANILTICIDIR.
 *
 * Planın hükmü: *"Ö-1…Ö-4 submission'dan ÖNCE iner. Sebebi basit — ilk gerçek
 * trafik ancak bir kez gelir; ölçüsüz karşılanan ilk kohort GERİ GETİRİLEMEZ."*
 * Tesisat indi (Ö-1 install_id · Ö-3 store_view · Ö-4 props · Ö-5 uç), ama
 * CEVAP hiç hesaplanmadı. Bu dosya cevabı hesaplar.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * İKİ TABLO, TEK KİMLİK — ve bu ARTIK ÇALIŞIYOR
 *
 * Huni bilerek iki kanaldan akar (plan §ÖLÇÜM SÖZLEŞMESİ):
 *   üst yarı  `FunnelTelemetry` → POST /logs/error      → **UiErrorLog.meta**
 *   alt yarı  `AnalyticsManager` → POST /analytics/events → **AnalyticsEvent**
 *
 * Plan bu ayrımı "pay ve payda BİRLEŞTİRİLEMİYOR" diye taşıyordu. 2026-08-16'da
 * prod'a soruldu ve teşhis BAYAT çıktı: `AnalyticsEvent.installId` 12 farklı
 * kimlik, `UiErrorLog.meta.install_id` 41 farklı kimlik, **kesişim 11**. Yani
 * N-17'den sonra iki yarı AYNI kimliği taşıyor ve birleşme fiilen çalışıyor.
 * Bu servis birleştirmeyi tek yerde yapar ki bir daha elle keşfedilmesin.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * ÜÇ DÜRÜSTLÜK KURALI (ihlal edilirse rapor yalan söyler)
 *
 * 1. SAYAÇ DEĞİL KÜME. Her adım `Set<installId>` ile sayılır. Tek satır bile
 *    olay sayısına düşerse oran şişer.
 * 2. EŞİK SÖYLENİR, GİZLENMEZ. Plan: *"ödeyen% ≥150 kurulum birikmeden
 *    OKUNMAZ"*. Rapor eşiğin altındayken sayıyı SAKLAMAZ ama `readable:false`
 *    ve `note` ile birlikte döner — okuyan kişi neye baktığını bilir.
 * 3. EKSİK VERİ "0" DEĞİLDİR. `Purchase.priceUsd` kolonu sonradan geldi; 9
 *    tarihsel satırı NULL. Bunlar toplama 0 olarak GİRMEZ, `missingPrice`
 *    olarak AYRI raporlanır — yoksa ARPPU sessizce sıfıra çekilir.
 */

import prisma from '../../core/config/db';

/**
 * `Purchase.priceUsd` kolonunun DOĞDUĞU an —
 * `prisma/migrations/20260812120000_purchase_price_columns`.
 *
 * Bu tarih bir "yaklaşık" değil, bir SINIRDIR: öncesindeki null geri
 * doldurulamaz bir tarih artığı, sonrasındaki null bir kusurdur. Migration adı
 * değişirse bu sabit de değişir — ikisi birlikte okunur.
 */
export const PRICE_COLUMN_SINCE = new Date('2026-08-12T12:00:00.000Z');

/**
 * `Purchase.isTest` kolonunun DOĞDUĞU an —
 * `prisma/migrations/20260823120000_purchase_istest_canli_sandbox_ayrimi`.
 *
 * `PRICE_COLUMN_SINCE` ile BİREBİR aynı desen ve aynı sebeple: öncesindeki
 * null geri doldurulamaz bir TARİH artığı, sonrasındaki null bir KUSURDUR
 * (sağlayıcı adaptörü susmuş demektir — `canli-satis-kaniti` nöbeti tam o
 * zinciri çiviler).
 */
export const ISTEST_COLUMN_SINCE = new Date('2026-08-23T12:00:00.000Z');

/**
 * 🔴 GELİRİN CANLILIĞI — TEK SINIFLANDIRICI (2026-08-28).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `Purchase.isTest` yazılıyordu ve **hiçbir rapor onu okumuyordu**. Prod'da
 * ölçüldü: fiyat taşıyan 4 satırın DÖRDÜ de `isTest: true`, yani üç ayrı
 * rapor (`computeFunnel` · `GET /admin/kpi` · `scripts/revenue-report`)
 * *"$20,96 gelir"* diyordu ve o paranın **tamamı sandbox**tı. Canlı gelir
 * $0,00 idi.
 *
 * Bu, `priceUsd`de kapatılan kusurun İKİZİ — ve `isTest`in kendi şema
 * yorumunun dayandığı cümleyi ölçülemez bırakıyordu: *"F6 kapanışı bu alanı
 * `false` taşıyan İLK kayda dayanır."* O soruyu soracak kod yoktu.
 * ([[feedback_var_olmak_anlamli_degil]]: alanın VAR olması okunduğunu
 * göstermez — hesaplanıp atılan değer hiç hesaplanmamış gibidir.)
 *
 * ═══ NEDEN FİLTRE DEĞİL, SINIFLANDIRMA ═══════════════════════════════════
 * `where: { isTest: false }` yazmak en kısa yoldu ve **aynı kusuru üretirdi**:
 * 13 satırlık bir tabloyu 0 satır gibi gösterip sebebini söylemezdi. Eksik
 * veriyi sıfır göstermek bu deponun en pahalı kayıtlı hata sınıfıdır. Bu
 * yüzden satır DÜŞÜRÜLMEZ, ÜÇE AYRILIR ve üçü de raporlanır.
 *
 * ⚠ VE `bilinmiyor` KÜMESİ "GELİR" SAYILMAZ. Onları toplama katmak
 * *"hepsi canlıydı"* iddiasıdır — şemanın `isTest`e `@default(false)`
 * koymayı reddederken yazdığı gerekçenin aynısı.
 *
 * ⚠ KURAL BURADA, TEK YERDE. Üç okuyucu da bu fonksiyondan geçer; kural
 * kopyalanırsa bir gün ayrışır ([[feedback_muhur_kapsami_tiptir]]).
 */
export type GelirCanliligi = 'canli' | 'sandbox' | 'bilinmiyor';

export function gelirCanliligi(isTest: boolean | null | undefined): GelirCanliligi {
  if (isTest === false) return 'canli';
  if (isTest === true) return 'sandbox';
  return 'bilinmiyor';
}

/**
 * 🔴 "BU OYUNCU GERÇEKTEN ÖDEDİ Mİ" KAPISI — TEK FİLTRE (2026-08-29).
 *
 * `gelirCanliligi` bir RAPORLAMA sınıflandırıcısıdır (üç kova, hiçbiri
 * düşmez). Bu ise bir KAPI: teklif motoru "ödedi/ödemedi" diye ikili bir
 * cevap ister. İkisi aynı dosyada durur ki ayrışmasınlar.
 *
 * ⚠ `isTest: false` — yani YALNIZ `canli`. İki kova bilerek dışarıda:
 *
 *  · `sandbox` (isTest: true) — TestFlight'ta satın alma Apple'ın sandbox
 *    ortamındadır: gerçek para geçmez, ödeme yöntemi devreye girmez, Face
 *    ID onayı yaşanmaz. Orada "satın alan" bir oyuncu **ödeme kararı
 *    vermemiştir**. O satırın `requiresNoPurchase` bayrağını yakması,
 *    ürünü en çok kullanmış ve lansman günü en yüksek niyetli kohortu
 *    `starter_099` penceresinden SESSİZCE dışarıda bırakırdı (rapor 10
 *    §1.6.1'in bulduğu kusur).
 *
 *  · `bilinmiyor` (isTest: null) — kolon 2026-08-23'te doğdu; öncesindeki
 *    null geri doldurulamaz bir TARİH artığıdır. Bilinmeyeni "ödedi"
 *    saymak, bu deponun gelir yolunda AÇIKÇA reddettiği iddianın aynısı
 *    ("bilinmiyor kümesi GELİR sayılmaz"). Simetrik uygulanır.
 *
 * ⚠ YAZILI SINIR (gizlenmiyor): kolon öncesi GERÇEKTEN ödemiş bir oyuncu
 * ilk-alım teklifini yeniden görebilir. Hatanın yönü bilerek seçildi —
 * bir indirimi fazladan göstermek, doğru oyuncuyu penceresinden sessizce
 * atmaktan ucuzdur.
 */
export const CANLI_ODEME_FILTRESI = {
  status: 'COMPLETED',
  isTest: false,
} as const;

/**
 * Bir satın alma kümesini canlılığa göre ayırır. Hiçbir satır DÜŞMEZ.
 *
 * `kolonDogumu` — "bilinmiyor" kovasının KAÇININ mazereti olduğunu ayıran
 * eşik. Varsayılan `Purchase.isTest`in doğduğu andır; abonelik tarafı
 * (0.18, 2026-09-06) KENDİ kolonunun doğum tarihini geçer. Parametre
 * eklendi ki kural TEK yerde kalsın — ikinci bir kopya yazılmadı.
 */
export function canliligaGoreAyir<T extends { isTest: boolean | null; createdAt: Date }>(
  rows: readonly T[],
  kolonDogumu: Date = ISTEST_COLUMN_SINCE,
): {
  canli: T[];
  sandbox: T[];
  bilinmiyor: T[];
  /** 🔴 Canlılığı bilinmeyenlerin KAÇI kolon geldikten SONRA doğdu.
   *  0'dan büyükse tarih artığı DEĞİL, adaptör susmuş demektir. */
  bilinmiyorKolondanSonra: T[];
} {
  const canli: T[] = [];
  const sandbox: T[] = [];
  const bilinmiyor: T[] = [];
  for (const r of rows) {
    const s = gelirCanliligi(r.isTest);
    if (s === 'canli') canli.push(r);
    else if (s === 'sandbox') sandbox.push(r);
    else bilinmiyor.push(r);
  }
  return {
    canli,
    sandbox,
    bilinmiyor,
    bilinmiyorKolondanSonra: bilinmiyor.filter(r => r.createdAt >= kolonDogumu),
  };
}

/**
 * `sim`/`dbg` bayrağının CANLIYA ÇIKTIĞI an — prod'da ÖLÇÜLDÜ (2026-08-21):
 * `UiErrorLog` içinde `meta.sim` taşıyan İLK satırın `createdAt`i.
 *
 * ⚠ BU TARİH BİR KEZ YANLIŞ ÖLÇÜLDÜ ve düzeltmesi burada kayıtlı: ilk denemede
 * "bayraklı bir kimliğin İLK İZİ" arandı ve 2026-08-06 çıktı. Yanlıştı — bir
 * kimlik bayraktan ÖNCE doğup SONRA bayrak taşımaya başlayabilir. O ölçümle
 * "43 kurulum bayrak sonrası bayraksız → yazma yolu KIRIK" diye yanlış bir
 * teşhis konmuştu. Doğru soru "kimlik ne zaman doğdu" değil, **"alan ne zaman
 * doğdu"**dur; doğru ölçümde sayı 43 → 7'ye düştü ve teşhis değişti.
 */
export const SIM_FLAG_SINCE = new Date('2026-08-16T18:31:52.216Z');

/** Plan §ÖLÇÜM'ün dört sayısı + huninin kendisi. */
export interface FunnelReport {
  base: number;
  /** Simülatör olduğu KANITLI (sim=1) ve dışlanan kurulum sayısı. */
  excludedSimulators: number;
  /** Debug build olduğu KANITLI (dbg=1) ve dışlanan kurulum — geliştirme
   *  telefonu. TestFlight/App Store DAİMA Release koşar, yani bu ayrım
   *  gerçek kullanıcıyı hiçbir zaman düşürmez. */
  excludedDebugBuilds: number;
  /** K1'' — ingest'te `src=apple` damgalı (Apple beta inceleme otomasyonu) kimlikler; huniden düşülür. */
  excludedApple: number;
  /** `sim` bayrağı TAŞIMAYAN kurulum — sınıflandırılamadı. TÜM kimlikler
   *  üzerinden; aktivasyonun paydasını ilgilendiren alt kümesi için
   *  `unclassified.baseIcinde` okunur. */
  unclassifiedInstalls: number;
  /**
   * 🔴 PAYDA KİRLİLİĞİ (2026-08-21) — `unclassifiedInstalls` tek başına
   * YANILTIYORDU: tüm kimlikler üzerinden sayıldığı için `base`ten BÜYÜK
   * çıkabiliyordu (ölçüm günü: base 53, unclassified 60) ve okuyan kişi bu iki
   * sayıyı yan yana koyup ne yapacağını bilemiyordu.
   *
   * Asıl soru şudur: **aktivasyon oranının paydasının ne kadarı, simülatör mü
   * gerçek cihaz mı bilinmiyor?** Ölçüm günü cevap **%83'tü** — ve rapor buna
   * rağmen `activation.readable: true` diyordu.
   *
   * Ayrım `PRICE_COLUMN_SINCE` deseninin aynısıdır: bayraktan ÖNCE susan bir
   * kurulum geri doldurulamaz bir tarih artığıdır (masum); bayrak canlıyken
   * hâlâ bayraksız yazan bir kurulum ise AÇIKLAMA ister.
   */
  unclassified: {
    /** Tüm kimlikler içinde bayraksız olan (tarihsel `unclassifiedInstalls`). */
    toplam: number;
    /** 🔴 `base` içinde bayraksız olan — aktivasyon paydasını kirleten sayı. */
    baseIcinde: number;
    /** Bunlardan son izi `SIM_FLAG_SINCE`ten ÖNCE olanlar — tarih artığı, masum. */
    tarihsel: number;
    /** 🔴 Bayrak canlıyken hâlâ bayraksız yazanlar. En olası açıklama ESKİ
     *  BUILD'dir (eski sürüm alanı hiç göndermez) — ama bu bir `[HİPOTEZ]`dir:
     *  `appVersion` yalnız "1.2" taşıyor, BUILD numarası taşımıyor, yani
     *  hipotez bugünkü veriyle ÇÜRÜTÜLEMEZ. Sayı >0 iken payda "temiz" sayılmaz. */
    bayrakSonrasiAktif: number;
    /** `baseIcinde / base` — 0..100. */
    paydaKirliligiYuzde: number | null;
  };
  steps: Array<{ event: string; people: number; pct: number | null }>;
  numbers: {
    activation: Ratio;
    payerRate: Ratio;
    /**
     * MİSAFİR ÖDEME DUVARI — İKİ AYRI SORU, TEK SAYIYA SIKIŞTIRILMAZ.
     * `ikna` = start/shown (duvar ilgi uyandırdı mı) ·
     * `donusum` = done/shown (bağ gerçekten kuruldu mu).
     * İkisi ayrı sorudur; birleştirilmiş tek bir oran hangisinin kırık
     * olduğunu SAKLAR ve düzeltme yanlış yere gider.
     */
    guestWallIkna: Ratio;
    guestWallDonusum: Ratio;
    arppu: {
      /**
       * 🔴 KAPSAM (2026-08-20): yalnız TEK SEFERLİK satın alma. Abonelik
       * geliri BURADA DEĞİLDİR — `PurchaseType` enum'ında SUBSCRIPTION yok,
       * abonelik `Purchase` tablosunda hiç doğmaz. Tekrarlayan hat için
       * `/admin/kpi` → `live.subscriptions` okunur.
       * Bilerek KARIŞTIRILMADI: ARPPU birikimli bir tutar, MRR ise aylık bir
       * ORAN — tek bir ortalamada toplamak anlamsız bir sayı üretirdi.
       */
      /**
       * 🔴 `LIVE_ONLY` (2026-08-28): `revenueUsd` artık YALNIZ `isTest:false`
       * satırlardan gelir. Eski ad `ONE_TIME_ONLY` idi ve sandbox'ı gelir
       * sayıyordu; ad, anlamla birlikte değişti ki hiçbir tüketici eski
       * cümleyi taşımaya devam etmesin.
       */
      scope: 'ONE_TIME_LIVE_ONLY';
      /** CANLI satın almaların toplamı. Sandbox ve canlılığı bilinmeyen HARİÇ. */
      revenueUsd: number;
      /** CANLI ödeyen tekil kullanıcı — ARPPU'nun paydası. */
      payers: number;
      value: number | null;
      /** CANLI ve fiyatı bilinen satır sayısı. */
      purchasesCounted: number;
      purchasesMissingPrice: number;
      /** 🔴 Fiyatsızların KAÇI kolon geldikten SONRA doğdu — bkz. `PRICE_COLUMN_SINCE`.
       *  0'dan büyükse bu bir tarih artığı DEĞİL, YAZMA YOLU KIRIK demektir. */
      unpricedAfterColumn: number;
      /** Fiyatı bilinen ama SANDBOX olan satırların toplamı — gelir DEĞİL. */
      sandboxUsd: number;
      sandboxPurchases: number;
      /** Canlılığı bilinmeyen (isTest kolonundan önce doğmuş) fiyatlı satırlar. */
      unknownLivenessUsd: number;
      unknownLivenessPurchases: number;
      /** 🔴 >0 ise adaptör susmuş — tarih artığı DEĞİL. bkz. `ISTEST_COLUMN_SINCE`. */
      unknownLivenessAfterColumn: number;
      /** Canlılık gözetmeksizin tekil ödeyen. `payers` yalnız CANLI sayar. */
      payersAllLiveness: number;
      readable: boolean;
      note?: string;
    };
    monthTwoRetention: {
      realAppleSubs: number;
      grantOnlySubs: number;
      readable: boolean;
      note?: string;
    };
  };
}

interface Ratio {
  numerator: number;
  denominator: number;
  value: number | null;
  readable: boolean;
  note?: string;
}

/**
 * Huninin sırası. Üst yarı `UiErrorLog`tan, alt yarı `AnalyticsEvent`ten
 * gelir; ikisi de aynı kümeye yazılır çünkü kimlik ortaktır.
 *
 * ⚠ ADLAR KODDAN DOĞRULANDI, plandan DEĞİL. Plan aktivasyonu
 * "`app_launch` → `first_core_action`" diye tanımlıyor ve ikisi de
 * `FunnelTelemetry.FunnelEvent` enum'unda GERÇEKTEN var (`:92`, `:111`) ve
 * emit ediliyor (`:231`, `:393`) — ama `AnalyticsEvent` tablosunda SIFIR
 * kayıtları vardır, çünkü o kanal `UiErrorLog`tur. Yanlış tabloya bakan bir
 * rapor "aktivasyon ölçülemiyor" der ve YANILIR.
 */
const FUNNEL_STEPS = [
  'app_launch',
  'onboarding_page_view',
  'disclaimer_view',
  'disclaimer_accept',
  'auth_step',
  'reached_game',
  'coachmark_step',
  'lfa_session_start',
  'first_core_action',
  'trade_submit',
  'store_view',
  'purchase_success',
] as const;

/**
 * SATIN ALMA OLAY KAYIT DEFTERİ — huninin BİTTİĞİ yerden sonrası (2026-08-22)
 *
 * 🔴 KUSUR NEYDİ: `FUNNEL_STEPS` `purchase_success` ile BİTİYOR. Ödemenin
 * başarısız olduğu, kullanıcının vazgeçtiği ya da StoreKit'in anlaşılmayan bir
 * sonuç döndürdüğü hâller huninin HİÇBİR adımında yoktu. Üstelik ingest kapısı
 * (`analytics.route.ts` → `eventSchema.name`) yalnız `/^[a-z][a-z0-9_]*$/`
 * dayatıyor: SERBEST snake_case. Yani olay adları için ne bir enum ne de bir
 * kayıt defteri vardı — istemci `purchase_cancel` yerine `purchase_canceled`
 * yazsa sunucu onu sessizce kabul eder, rapor da onu sessizce GÖRMEZDİ.
 *
 * ⚠ NİYE AYRI BİR SABİT (FUNNEL_STEPS'e eklenmedi): `FUNNEL_STEPS` bir
 * SIRADIR — her adım bir öncekinin alt kümesi varsayılır ve `pct` tabana
 * bölünerek okunur. `purchase_fail`/`purchase_cancel` o sıranın devamı DEĞİL,
 * `purchase_start`ın KARDEŞ dallarıdır. Sıraya eklemek huniyi "yüzde 100'ü
 * aşan adım" ile bozardı. Defter ayrı durur; sıra bozulmaz.
 *
 * ⚠ BU LİSTE İSTEMCİDEN ÖLÇÜLEREK DOĞRULANDI, plandan kopyalanmadı: iOS'ta
 * `grep '"purchase_[a-z_]*"'` tam bu altı adı veriyor (sırasıyla 1/5/9/3/1/1
 * literal). Plan `purchase_start`ı saymıyordu — o olay 2026-08-22'de eklendi;
 * eksik bırakılsa defter DOĞDUĞU GÜN eksik olurdu.
 *
 * ⚠ BİLİNEN ÇİFT SAYIM (bu kalemde kapatılamadı, dosya başka ajanda):
 * `PurchaseScreen`in üç yüzeyi `purchase(_:)` nil dönünce hâlâ
 * `purchase_fail` + `reason=client.no_transaction` yazıyor. Artık aynı iptal
 * kaynakta `purchase_cancel` de üretiyor. İPTALİN OTORİTESİ
 * `purchase_cancel`dir; `client.no_transaction` sebebiyle gelen
 * `purchase_fail` ondan DÜŞÜLEREK okunmalıdır.
 *
 * ⚠⚠ TEK KAYNAK BORCU — AYNI DALGADA İKİNCİ BİR DEFTER DOĞDU:
 * `src/features/analytics/analytics.events.ts` (başka bir kalem) `PARA` grubu
 * altında bu ALTI adın AYNISINI, üstelik daha geniş bir kümeyle
 * (`paywall_view`, `store_view`, `rewarded_ad_*` …) ve `ALLOWED_EVENTS` ingest
 * doğrulamasıyla birlikte tanımlıyor. ÖLÇÜLDÜ: çelişki YOK — buradaki altı ad
 * oranın strict alt kümesi (`bende olup onlarda yok: []`).
 * İkisi de canlıya çıkarsa DEFTER İKİ TANE olur ve biri sessizce bayatlar.
 * BORCUN KAPANIŞI (ikisi de land ettikten sonra, TEK commit'te):
 *   `PURCHASE_EVENTS` buradan SİLİNMEZ — `analytics.events.ts`ten TÜRETİLİR:
 *     export const PURCHASE_EVENTS = PARA.filter(e => e.startsWith('purchase_'))
 *   `tests/analytics/purchase-taxonomy.test.ts` o türetmeyi olduğu gibi
 *   denetlemeye devam eder (altı ad tek tek `toContain`) — yani birleşme
 *   nöbetsiz kalmaz.
 */
export const PURCHASE_EVENTS = [
  'purchase_start',
  'purchase_success',
  'purchase_fail',
  'purchase_fail_post',
  'purchase_cancel',
  'purchase_unknown_result',
] as const;

export type PurchaseEvent = (typeof PURCHASE_EVENTS)[number];

/**
 * ÖDEYEN%'İN PAYDASI — DÖRT YÜZEY, TEK SAYAÇ DEĞİL (PK-surec-10, 2026-09-07)
 *
 * 🔴 KUSUR NEYDİ: `payerRate = purchase_success / store_view`. Ama `store_view`
 * TEK yüzeydir (Mağaza sekmesi) ve oyunun DÖRT gelir yüzeyi var — iOS
 * `paywall_view{surface}` olayını `store · highway_pass · live_event ·
 * caravan_wall` için yazıyor. Sonuç sessiz ve TEK YÖNLÜYDÜ:
 *
 *   Highway Pass duvarını görüp satın alan oyuncu PAYDA'da YOK, PAY'da VAR
 *   ⇒ Ödeyen% GERÇEĞİNDEN YÜKSEK okunuyordu.
 *
 * Ve bu, anayasanın gelir denklemindeki (`Kurulum × Aktivasyon% × Ödeyen% ×
 * ARPPU × Tekrar`) tek bir terimi değil, ondan çıkarılan HER kararı
 * bozar: "dönüşüm iyi, trafiğe yüklen" demek ile "dönüşüm kırık" demek
 * apayrı eylemlerdir.
 *
 * ⚠ TOPLAMA DEĞİL BİRLEŞİM: `size(a) + size(b)` aynı kişiyi İKİ KEZ sayar ve
 * paydayı şişirerek oranı bu kez AŞAĞI saptırırdı. Payda bir KÜME BİRLEŞİMİDİR.
 *
 * ⚠ `store_view` LİSTEDE KALIR: `paywall_view` 2026-08-22'de doğdu; onu
 * çıkarmak eski günlerin paydasını sıfırlar ve zaman serisinde sahte bir
 * sıçrama üretirdi.
 */
export const PAYWALL_EVENTS = ['paywall_view', 'store_view'] as const;

/** Plan: *"Ödeyen% ≥150 kurulum birikmeden okunmaz."* */
export const PAYER_RATE_MIN_INSTALLS = 150;
/** Aktivasyon için taban okuması daha erken anlamlıdır ama tek haneli
 *  kurulumda gürültüdür; 30 kurulum pratik alt sınır. */
export const ACTIVATION_MIN_INSTALLS = 30;
/**
 * Aktivasyon oranının paydasında sınıflandırılamayan kurulum payının TAVANI (%).
 *
 * Ölçüm günü (2026-08-21) gerçek değer **%83'tü** ve rapor buna rağmen
 * `readable: true` diyordu — yani *"her ikinci kurulum simülatör olabilir"*
 * ihtimali oranın içinde görünmez şekilde duruyordu. Eşik keyfî değil, bu
 * dosyanın kendi kuralının uygulanmasıdır: *"eksik veri 0 değildir."*
 * Paydanın üçte birinden fazlası bilinmiyorsa çıkan sayı bir ORAN değildir.
 */
export const PAYDA_KIRLILIK_TAVANI = 33;

function ratio(numerator: number, denominator: number, readable: boolean, note?: string): Ratio {
  return {
    numerator,
    denominator,
    value: denominator > 0 ? Number(((100 * numerator) / denominator).toFixed(1)) : null,
    readable,
    note,
  };
}

/**
 * @param sinceDays yalnız son N günün olaylarını say (varsayılan: tüm zaman).
 *                  İlk kohort geldiğinde "açılıştan bu yana" okumak için.
 */
export async function computeFunnel(sinceDays?: number): Promise<FunnelReport> {
  const since =
    sinceDays && sinceDays > 0 ? new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000) : undefined;
  const when = since ? { createdAt: { gte: since } } : {};

  const [uiRows, aeRows] = await Promise.all([
    // `createdAt` BİLEREK seçiliyor: bayrak-öncesi/sonrası ayrımı (payda
    // kirliliği) satırın tarihine dayanır — kimliğin doğum tarihine değil.
    prisma.uiErrorLog.findMany({ where: when, select: { meta: true, createdAt: true } }),
    prisma.analyticsEvent.findMany({
      where: when,
      select: { name: true, installId: true, userId: true },
    }),
  ]);

  // ── 🔴 SİMÜLATÖR AYRIMI (2026-08-16, CANLI BİR YANLIŞ TEŞHİSTEN SONRA)
  //
  // Bu servis ilk yazıldığında simülatörü gerçek cihazdan AYIRT ETMİYORDU.
  // Sonuç ölçüldü ve ağırdı: `app_launch` 40 görünüyordu, gerçeği 24;
  // `reached_game` 23 görünüyordu, gerçeği **8**; `store_view` 3 görünüyordu,
  // gerçeği **1**. Yani paywall'un paydası üç kat şişikti ve "oyuna
  // ulaşamama" oranı olduğundan HAFİF görünüyordu.
  //
  // Daha kötüsü: aynı kirlilik `unclean_shutdown` üzerinden "oturumların
  // %70'i ölüyor" gibi bir teşhis ürettirdi; ölçüldüğünde çökmelerin
  // 216/237'si simülatör, kalanı da deploy script'inin zorla sonlandırdığı
  // geliştirme telefonuydu. Gerçek kullanıcıda çökme SIFIRDI.
  //
  // DERS (koda yazılıyor): bir metrik, ölçtüğü şeyi ÜRETEN aletten ayırt
  // edemiyorsa okunmaz. Ölçüm aletinin kendisi de ölçüme dâhildir.
  //
  // Ayrım KANITA dayanır (`sim=1`, iOS'ta `targetEnvironment(simulator)` —
  // derleme zamanı gerçeği). Bayrak TAŞIMAYAN eski kayıtlar SESSİZCE
  // dışlanmaz ve sessizce dâhil de edilmez: sayılır ve raporda görünür.
  const simulatorIds = new Set<string>();
  const debugIds = new Set<string>();
  // K1'' (2026-09-05, HAT ⑮): ingest Apple IP bloğunu `src=apple` damgalar — beta inceleme
  // otomasyonu her build'de ~2-4 dk'lık sahte bir 'yeni oyuncu' üretiyordu (77/81).
  const appleIds = new Set<string>();
  const flaggedIds = new Set<string>();
  /** `SIM_FLAG_SINCE`ten sonra en az bir satır yazmış kimlikler. */
  const bayrakSonrasiYazan = new Set<string>();

  const sets = new Map<string, Set<string>>();
  /** Yalnız `source` etiketi TAŞIYAN ve `unknown` OLMAYAN satırlar. */
  const kaynakli = new Map<string, Set<string>>();
  const add = (event: string, id: string | null | undefined) => {
    if (!id) return;
    let s = sets.get(event);
    if (!s) sets.set(event, (s = new Set()));
    s.add(id);
  };

  for (const row of uiRows) {
    const meta = (row.meta ?? {}) as Record<string, unknown>;
    const event = typeof meta.event === 'string' ? meta.event : null;
    const id =
      typeof meta.install_id === 'string'
        ? meta.install_id
        : typeof meta.installId === 'string'
          ? meta.installId
          : null;
    const sim = meta.sim;
    const dbg = meta.dbg;
    if (id && (sim === '1' || sim === '0')) {
      flaggedIds.add(id);
      if (sim === '1') simulatorIds.add(id);
    }
    // `device-deploy.sh` geliştirme telefonunu HER koşuda ön plandayken zorla
    // sonlandırır → gerçek çökmeden ayırt edilemeyen `unclean_shutdown`.
    // Ayrım derleme zamanında: TestFlight/App Store DAİMA Release.
    if (id && dbg === '1') debugIds.add(id);
    if (id && meta.src === 'apple') appleIds.add(id);
    // Bayrak canlıya çıktıktan SONRA bu kimlik yazmaya devam etti mi?
    // "Tarih artığı" ile "hâlâ bayraksız yazan" ayrımı buna dayanır.
    if (id && row.createdAt >= SIM_FLAG_SINCE) bayrakSonrasiYazan.add(id);
    if (event) add(event, id);
    // 🔴 KAYNAK ETİKETLİ KÜME — `source` props'u `meta`ya DÜZ iner
    // (`FunnelTelemetry.enqueueSynchronously` props'u meta'ya merge eder).
    // Neden ayrı tutuluyor: aşağıdaki misafir duvarı oranının PAYI yalnız
    // DUVAR yolundan gelmelidir; sebep `FunnelTelemetry`nin kendi okuma
    // uyarısında yazılı ve bu bir OKUMA KURALIDIR, tercih değil.
    if (event && typeof meta.source === 'string' && meta.source !== 'unknown') {
      if (!kaynakli.has(event)) kaynakli.set(event, new Set());
      if (id) kaynakli.get(event)!.add(id);
    }
  }
  // ⚠ `installId` yoksa `u:<userId>`e düşülür — aynı kişinin İKİ kimlikle
  // sayılma riski var ama ALTERNATİFİ SIFIR SAYMAKTIR. Düşülen satır
  // sayısı `fallbackIdentities` ile raporlanmaz çünkü N-17'den sonra bu dal
  // yalnız tarihsel kayıtlarda çalışır; yeni olayların hepsi installId taşır.
  for (const row of aeRows) add(row.name, row.installId ?? (row.userId ? `u:${row.userId}` : null));

  // Kanıtlı simülatörler HER adımdan düşülür.
  for (const s of [...sets.values(), ...kaynakli.values()]) {
    for (const id of simulatorIds) s.delete(id);
    for (const id of debugIds) s.delete(id);
    for (const id of appleIds) s.delete(id); // K1''
  }

  const tumKimlikler = new Set<string>();
  for (const s of sets.values()) for (const id of s) tumKimlikler.add(id);
  let siniflanamayan = 0;
  for (const id of tumKimlikler) if (!flaggedIds.has(id)) siniflanamayan++;

  const size = (e: string) => sets.get(e)?.size ?? 0;
  /** Olayların KÜME BİRLEŞİMİ — aynı kimlik iki olayda da varsa BİR sayılır. */
  const birlesim = (...events: readonly string[]) => {
    const u = new Set<string>();
    for (const e of events) for (const id of sets.get(e) ?? []) u.add(id);
    return u;
  };
  const base = size('app_launch');

  // ── PAYDA KİRLİLİĞİ: `base` içinde sınıflandırılamayan kaç kurulum var?
  // `siniflanamayan` TÜM kimlikleri sayar ve base'ten büyük çıkabilir; oranın
  // paydasını ilgilendiren sayı budur.
  const baseKimlikleri = [...(sets.get('app_launch') ?? [])];
  const baseBayraksiz = baseKimlikleri.filter(id => !flaggedIds.has(id));
  const baseBayraksizAktif = baseBayraksiz.filter(id => bayrakSonrasiYazan.has(id));
  const paydaKirliligi = base > 0 ? Number(((100 * baseBayraksiz.length) / base).toFixed(1)) : null;

  /**
   * Aktivasyon oranı OKUNABİLİR mi — İKİ koşul birden.
   *
   * ⚠ BU İFADE BİLEREK AYRI BİR SABİTE ÇIKARILDI. `ratio(...)` çağrısının
   * içine gömülüyken nöbeti KÖR bırakıyordu: test, koşulu `note` metnindeki
   * aynı isimlerle karıştırıp mutasyonu kaçırdı (readable'ı yalnız tabana
   * bağlayan mutasyon YEŞİL geçti). Adlandırılmış bir karar, sınanabilir bir
   * karardır.
   */
  const aktivasyonOkunabilir =
    base >= ACTIVATION_MIN_INSTALLS &&
    paydaKirliligi != null &&
    paydaKirliligi <= PAYDA_KIRLILIK_TAVANI;

  const steps = FUNNEL_STEPS.map(event => {
    const people = size(event);
    return {
      event,
      people,
      pct: base > 0 ? Number(((100 * people) / base).toFixed(1)) : null,
    };
  });

  // ── ARPPU: eksik fiyat "0" değildir, AYRI sayılır.
  const [purchases, payerRows] = await Promise.all([
    prisma.purchase.findMany({
      where: { status: 'COMPLETED' },
      // `isTest` OKUNUR — yazılıp okunmadığı için üç rapor birden sandbox'ı
      // gelir sanıyordu (bkz. `canliligaGoreAyir` başlığı).
      select: { priceUsd: true, createdAt: true, isTest: true },
    }),
    prisma.purchase.findMany({
      where: { status: 'COMPLETED' },
      // ⚠ `distinct: ['userId']` KALDIRILDI ve bu bilinçli: distinct hangi
      // satırın kalacağını seçer, yani `isTest` değeri KEYFİ olurdu. Tekilleme
      // artık kümeyle yapılır — canlı ödeyen ile sandbox ödeyeni ayırmanın
      // tek dürüst yolu bu.
      select: { userId: true, isTest: true },
    }),
  ]);
  const priced = purchases.filter(p => p.priceUsd != null);
  // 🔴 AYNI "null" İKİ APAYRI ŞEY DEMEK (2026-08-19) — ve ayırmayan not YALAN SÖYLER.
  //
  // Kolondan ÖNCE doğan satırda null = TARİH. Geriye dönük doldurulamaz, kusur
  // değil (ölçüldü: 9 satırın 9'u da 2026-08-08 ve öncesi).
  // Kolondan SONRA doğan satırda null = `resolvePurchasePriceUsd` çözemedi.
  // O fonksiyon çözemediğinde `logger.warn('purchase.priceUsd.unresolved')` bırakıp
  // **null döner ve satın alma başarıyla tamamlanır** — yani oyuncu öder, ürünü
  // alır, ve GELİR SAYILAMAZ HÂLE GELİR. Kimse bakmaz.
  //
  // Tehlike tam olarak sayının SAKİN görünmesinde: 9 tarihsel null zaten varken
  // 10.'su geldiğinde toplam 9→10 olur ve eski açıklama ("kolon sonradan geldi")
  // hâlâ makul durur. Bu yüzden iki sebep AYRI SAYILIR — bu sayı, gelir körlüğünün
  // tek erken uyarısıdır ve ilk gerçek kohort tam da bu kapıdan geçecek.
  const unpricedAfterColumn = purchases.filter(
    p => p.priceUsd == null && p.createdAt >= PRICE_COLUMN_SINCE,
  ).length;
  // ── CANLILIK: sandbox parası GELİR DEĞİLDİR ────────────────────────────
  //
  // 🔴 Prod'da ölçüldü (2026-08-28): fiyat taşıyan 4 satırın DÖRDÜ de
  // `isTest: true`. Bu blok canlılığı okumadan önce `revenueUsd` **$20,96**
  // diyordu ve o paranın tamamı sandbox'tı — canlı gelir $0,00.
  //
  // Toplam artık YALNIZ `canli` kümesinden gelir. Diğer iki küme silinmez,
  // AYRI raporlanır: sandbox bilerek dışarıda, `bilinmiyor` ise kolondan önce
  // doğduğu için gerçekten cevapsız (onu toplama katmak "hepsi canlıydı"
  // iddiası olurdu — şemanın `@default(false)` reddiyle aynı gerekçe).
  const canlilik = canliligaGoreAyir(priced);
  const revenueUsd = Number(
    canlilik.canli.reduce((acc, p) => acc + Number(p.priceUsd ?? 0), 0).toFixed(2),
  );
  const sandboxUsd = Number(
    canlilik.sandbox.reduce((acc, p) => acc + Number(p.priceUsd ?? 0), 0).toFixed(2),
  );
  const unknownLivenessUsd = Number(
    canlilik.bilinmiyor.reduce((acc, p) => acc + Number(p.priceUsd ?? 0), 0).toFixed(2),
  );
  // ARPPU'nun paydası da CANLI olmalı: payı canlıya indirip paydada sandbox
  // ödeyeni tutmak ortalamayı sessizce AŞAĞI çeker — aynı kusurun aynası.
  const payers = new Set(payerRows.filter(r => r.isTest === false).map(r => r.userId)).size;
  const payersAllLiveness = new Set(payerRows.map(r => r.userId)).size;
  const missingPrice = purchases.length - priced.length;

  // ── 2. ay tutma: GRANT abonelik yenilenmez, ölçüye girmez.
  //    `originalTransactionId` yalnız gerçek Apple aboneliğinde dolar;
  //    ömür-boyu hediye (early adopter) NULL taşır ve ödeme DEĞİLDİR.
  const subs = await prisma.userSubscription.findMany({
    select: { originalTransactionId: true },
  });
  const realSubs = subs.filter(s => s.originalTransactionId).length;

  return {
    base,
    excludedSimulators: simulatorIds.size,
    excludedDebugBuilds: debugIds.size,
    excludedApple: appleIds.size,
    unclassifiedInstalls: siniflanamayan,
    unclassified: {
      toplam: siniflanamayan,
      baseIcinde: baseBayraksiz.length,
      tarihsel: baseBayraksiz.length - baseBayraksizAktif.length,
      bayrakSonrasiAktif: baseBayraksizAktif.length,
      paydaKirliligiYuzde: paydaKirliligi,
    },
    steps,
    numbers: {
      activation: ratio(
        size('first_core_action'),
        base,
        // 🔴 OKUNABİLİRLİK ARTIK İKİ KOŞULA BAĞLI (2026-08-21). Eskiden yalnız
        // taban büyüklüğüne bakıyordu ve ölçüm günü `readable: true` diyordu —
        // oysa paydanın **%83'ü** simülatör mü gerçek cihaz mı bilinmiyordu.
        // Sayı SAKLANMAZ (rapor eşik altındayken de basar), ama "okunabilir"
        // demek başka bir şeydir: kirli paydalı bir oran, oran değildir.
        aktivasyonOkunabilir,
        base < ACTIVATION_MIN_INSTALLS
          ? `Taban ${base} kurulum — ${ACTIVATION_MIN_INSTALLS} altında gürültü.`
          : paydaKirliligi != null && paydaKirliligi > PAYDA_KIRLILIK_TAVANI
            ? `Paydanın %${paydaKirliligi}'i sınıflandırılamıyor (${baseBayraksiz.length}/${base}); ` +
              `${baseBayraksizAktif.length} tanesi bayrak canlıyken hâlâ bayraksız yazıyor. ` +
              `Tavan %${PAYDA_KIRLILIK_TAVANI}. Sayı gerçektir ama ORAN olarak okunmaz.`
            : undefined,
      ),
      ...(() => {
        // ═══ MİSAFİR ÖDEME DUVARI (PK-surec-09, 2026-09-07) ═══════════════
        // iOS köprüyü ÖLÇÜYORDU (`guest_wall_shown` → `account_link_start` →
        // `account_link_done`, hepsi `/logs/error` kanalından install_id ile)
        // ama SUNUCUDA HİÇBİR ŞEY O SAYILARI OKUMUYORDU. Olaylar diske
        // düşüyor, oran hiçbir yerde doğmuyordu — yani "0/14 dönüşümü
        // düzeltti" iddiası ölçülemez kalıyordu. Veri VARDI, SORU YOKTU.
        //
        // 🔴 OKUMA KURALI iOS TARAFINDA YAZILI VE BURADA UYGULANIR:
        // `LinkAccountSheet` İKİ yerden sunuluyor — duvar yolu (`source`
        // etiketli) ve Profil'den oyuncunun KENDİ isteğiyle (`source`
        // "unknown"). Payı süzmezsek oran duvarı OLDUĞUNDAN İKNA EDİCİ
        // gösterir; `start/shown` 1.0'ı bile aşabilir ve bu bir "hata"
        // sanılıp yanlış yer düzeltilir.
        const gosterim = sets.get('guest_wall_shown') ?? new Set<string>();
        const duvardanBaslayan = kaynakli.get('account_link_start') ?? new Set<string>();
        const duvardanBiten = kaynakli.get('account_link_done') ?? new Set<string>();
        const tumBaslayan = sets.get('account_link_start') ?? new Set<string>();
        // Süzgecin KAÇ satırı düşürdüğü SÖYLENİR — sessiz süzgeç, sonucu
        // açıklanamaz bir sayıya çevirir.
        const suzulen = tumBaslayan.size - duvardanBaslayan.size;
        const suzgecNotu =
          suzulen > 0
            ? `${suzulen} bağ girişimi DUVAR yolundan gelmedi (Profil'den açıldı, ` +
              '`source` etiketsiz) ve PAYDAN düşüldü — süzgeçsiz oran duvarı ' +
              'olduğundan ikna edici gösterirdi.'
            : undefined;
        const okunabilir = gosterim.size > 0;
        const yokNotu = okunabilir
          ? undefined
          : 'PAYDA YOK: hiç `guest_wall_shown` yazılmamış — duvar ya hiç ' +
            'görünmedi ya da ölçüm hattı kırık. İkisi AYRI eylemdir.';
        const not = [yokNotu, suzgecNotu].filter(Boolean).join(' ') || undefined;
        return {
          guestWallIkna: ratio(duvardanBaslayan.size, gosterim.size, okunabilir, not),
          guestWallDonusum: ratio(duvardanBiten.size, gosterim.size, okunabilir, not),
        };
      })(),
      payerRate: (() => {
        const gorenler = birlesim(...PAYWALL_EVENTS);
        const odeyenler = sets.get('purchase_success') ?? new Set<string>();
        // 🔴 PAYDA DIŞI ÖDEYEN: hiçbir ödeme duvarı olayı yazmadan satın almış
        // kimlik. Bugün mümkün (geri yükleme · sunucu tarafı hak · olay kaybı).
        // Onu paydaya EKLEMEK zorundayız, yoksa oran %100'ü AŞAR ve okuyan
        // "veri saçma" deyip tüm raporu bırakır. Ama sessizce eklemek de
        // ölçüm boşluğunu GİZLER — o yüzden SAYISI ADIYLA söylenir.
        const paydaDisiOdeyen = [...odeyenler].filter(id => !gorenler.has(id));
        const payda = new Set(gorenler);
        for (const id of odeyenler) payda.add(id);
        const eksikNot =
          paydaDisiOdeyen.length > 0
            ? `${paydaDisiOdeyen.length} ödeyen hiçbir \`paywall_view\`/\`store_view\` ` +
              'yazmadan satın almış — payda o kadar EKSİK ölçülüyor (geri yükleme, ' +
              'sunucu tarafı hak ya da kayıp olay).'
            : undefined;
        const esikNotu =
          base >= PAYER_RATE_MIN_INSTALLS
            ? undefined
            : `Plan hükmü: ≥${PAYER_RATE_MIN_INSTALLS} kurulum birikmeden OKUNMAZ (bugün ${base}).`;
        return ratio(
          odeyenler.size,
          payda.size,
          base >= PAYER_RATE_MIN_INSTALLS,
          [esikNotu, eksikNot].filter(Boolean).join(' ') || undefined,
        );
      })(),
      arppu: {
        // 🔴 KAPSAM ADI DEĞİŞTİ ve bilerek: `ONE_TIME_ONLY` → `ONE_TIME_LIVE_ONLY`.
        // `revenueUsd`in ANLAMI değişti (artık sandbox'ı içermiyor); adı aynı
        // bırakıp anlamı sessizce kaydırmak, okuyanı eski cümleyle baş başa
        // bırakırdı. Literal tip olduğu için her tüketici DERLEYİCİDEN duyar.
        scope: 'ONE_TIME_LIVE_ONLY' as const,
        revenueUsd,
        payers,
        value:
          canlilik.canli.length > 0 && payers > 0 ? Number((revenueUsd / payers).toFixed(2)) : null,
        purchasesCounted: canlilik.canli.length,
        purchasesMissingPrice: missingPrice,
        unpricedAfterColumn,
        /** Fiyatı bilinen ama SANDBOX olan satırlar — `revenueUsd` dışında. */
        sandboxUsd,
        sandboxPurchases: canlilik.sandbox.length,
        /** Canlılığı BİLİNMEYEN (kolondan önce doğmuş) fiyatlı satırlar. */
        unknownLivenessUsd,
        unknownLivenessPurchases: canlilik.bilinmiyor.length,
        /** 🔴 Canlılığı bilinmeyenlerin kaçı kolondan SONRA doğdu — >0 ise
         *  tarih artığı DEĞİL, sağlayıcı adaptörü susmuş demektir. */
        unknownLivenessAfterColumn: canlilik.bilinmiyorKolondanSonra.length,
        /** Canlılığı ne olursa olsun tekil ödeyen — `payers` yalnız CANLI sayar. */
        payersAllLiveness,
        // 🔴 OKUNABİLİRLİK ARTIK CANLIYA BAĞLI. Eski hâli `priced.length > 0`
        // idi ve prod'da 4 sandbox satırıyla `readable: true` diyordu: rapor
        // "okunabilir bir ARPPU'm var" derken elindeki para hiç var olmamıştı.
        readable: canlilik.canli.length > 0,
        // Not, sebebi UYDURMAZ: kolondan sonra doğmuş fiyatsız varsa önce ONU söyler.
        // (Eski hâli her null'a "kolon sonradan geldi" diyordu — kırık yazma yolunu
        //  tarih artığı gibi gösterecek tek cümle buydu.)
        note:
          // Sıra ÖNEMLİ: en tehlikeli cümle önce gelir. Canlı gelir sıfırken
          // "$N gelir" okumak, fiyat körlüğünden daha pahalı bir yanılgıdır.
          canlilik.canli.length === 0 &&
          (canlilik.sandbox.length > 0 || canlilik.bilinmiyor.length > 0)
            ? `🔴 CANLI GELİR YOK. Fiyatı bilinen ${priced.length} satırın ` +
              `${canlilik.sandbox.length}'i SANDBOX (${sandboxUsd.toFixed(2)} USD, gelir DEĞİL), ` +
              `${canlilik.bilinmiyor.length}'inin canlılığı BİLİNMİYOR (isTest kolonu ` +
              `${ISTEST_COLUMN_SINCE.toISOString().slice(0, 10)}'te doğdu). ` +
              `Plan hükmü: F6 kapanışı 'isTest:false' taşıyan İLK kayda dayanır — henüz yok.`
            : canlilik.bilinmiyorKolondanSonra.length > 0
              ? `🔴 ${canlilik.bilinmiyorKolondanSonra.length} satın alma isTest kolonu GELDİKTEN SONRA canlılıksız kaydedildi — tarih artığı DEĞİL, sağlayıcı adaptörü susmuş.`
              : unpricedAfterColumn > 0
                ? `🔴 ${unpricedAfterColumn} satın alma priceUsd kolonu GELDİKTEN SONRA fiyatsız kaydedildi — bu tarih artığı DEĞİL, yazma yolu kırık. ` +
                  `purchase.priceUsd.unresolved uyarılarına bakılır.` +
                  (missingPrice > unpricedAfterColumn
                    ? ` (Kalan ${missingPrice - unpricedAfterColumn} satır kolondan öncedir.)`
                    : '')
                : missingPrice > 0
                  ? `${missingPrice} satın almada priceUsd NULL — hepsi kolondan ÖNCE (${PRICE_COLUMN_SINCE.toISOString().slice(0, 10)}) doğdu; toplama GİRMEDİ, 0 sayılmadı.`
                  : undefined,
      },
      monthTwoRetention: {
        realAppleSubs: realSubs,
        grantOnlySubs: subs.length - realSubs,
        readable: realSubs > 0,
        note:
          realSubs === 0
            ? 'Gerçek Apple aboneliği yok — kayıtların hepsi GRANT (ömür boyu hediye). Tutma ölçülemez.'
            : 'Bir tam yenileme döngüsü tamamlanmadan abonelik yapısına DOKUNULMAZ (plan hükmü).',
      },
    },
  };
}
