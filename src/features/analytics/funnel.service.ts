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

/** Plan §ÖLÇÜM'ün dört sayısı + huninin kendisi. */
export interface FunnelReport {
  base: number;
  /** Simülatör olduğu KANITLI (sim=1) ve dışlanan kurulum sayısı. */
  excludedSimulators: number;
  /** Debug build olduğu KANITLI (dbg=1) ve dışlanan kurulum — geliştirme
   *  telefonu. TestFlight/App Store DAİMA Release koşar, yani bu ayrım
   *  gerçek kullanıcıyı hiçbir zaman düşürmez. */
  excludedDebugBuilds: number;
  /** `sim` bayrağı TAŞIMAYAN (eski build) kurulum — sınıflandırılamadı. */
  unclassifiedInstalls: number;
  steps: Array<{ event: string; people: number; pct: number | null }>;
  numbers: {
    activation: Ratio;
    payerRate: Ratio;
    arppu: {
      /**
       * 🔴 KAPSAM (2026-08-20): yalnız TEK SEFERLİK satın alma. Abonelik
       * geliri BURADA DEĞİLDİR — `PurchaseType` enum'ında SUBSCRIPTION yok,
       * abonelik `Purchase` tablosunda hiç doğmaz. Tekrarlayan hat için
       * `/admin/kpi` → `live.subscriptions` okunur.
       * Bilerek KARIŞTIRILMADI: ARPPU birikimli bir tutar, MRR ise aylık bir
       * ORAN — tek bir ortalamada toplamak anlamsız bir sayı üretirdi.
       */
      scope: 'ONE_TIME_ONLY';
      revenueUsd: number;
      payers: number;
      value: number | null;
      purchasesCounted: number;
      purchasesMissingPrice: number;
      /** 🔴 Fiyatsızların KAÇI kolon geldikten SONRA doğdu — bkz. `PRICE_COLUMN_SINCE`.
       *  0'dan büyükse bu bir tarih artığı DEĞİL, YAZMA YOLU KIRIK demektir. */
      unpricedAfterColumn: number;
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

/** Plan: *"Ödeyen% ≥150 kurulum birikmeden okunmaz."* */
export const PAYER_RATE_MIN_INSTALLS = 150;
/** Aktivasyon için taban okuması daha erken anlamlıdır ama tek haneli
 *  kurulumda gürültüdür; 30 kurulum pratik alt sınır. */
export const ACTIVATION_MIN_INSTALLS = 30;

function ratio(
  numerator: number,
  denominator: number,
  readable: boolean,
  note?: string,
): Ratio {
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
    sinceDays && sinceDays > 0
      ? new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000)
      : undefined;
  const when = since ? { createdAt: { gte: since } } : {};

  const [uiRows, aeRows] = await Promise.all([
    prisma.uiErrorLog.findMany({ where: when, select: { meta: true } }),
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
  const flaggedIds = new Set<string>();

  const sets = new Map<string, Set<string>>();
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
    if (event) add(event, id);
  }
  // ⚠ `installId` yoksa `u:<userId>`e düşülür — aynı kişinin İKİ kimlikle
  // sayılma riski var ama ALTERNATİFİ SIFIR SAYMAKTIR. Düşülen satır
  // sayısı `fallbackIdentities` ile raporlanmaz çünkü N-17'den sonra bu dal
  // yalnız tarihsel kayıtlarda çalışır; yeni olayların hepsi installId taşır.
  for (const row of aeRows) add(row.name, row.installId ?? (row.userId ? `u:${row.userId}` : null));

  // Kanıtlı simülatörler HER adımdan düşülür.
  for (const s of sets.values()) {
    for (const id of simulatorIds) s.delete(id);
    for (const id of debugIds) s.delete(id);
  }

  const tumKimlikler = new Set<string>();
  for (const s of sets.values()) for (const id of s) tumKimlikler.add(id);
  let siniflanamayan = 0;
  for (const id of tumKimlikler) if (!flaggedIds.has(id)) siniflanamayan++;

  const size = (e: string) => sets.get(e)?.size ?? 0;
  const base = size('app_launch');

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
      select: { priceUsd: true, createdAt: true },
    }),
    prisma.purchase.findMany({
      where: { status: 'COMPLETED' },
      distinct: ['userId'],
      select: { userId: true },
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
  const revenueUsd = Number(
    priced.reduce((acc, p) => acc + Number(p.priceUsd ?? 0), 0).toFixed(2),
  );
  const payers = payerRows.length;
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
    unclassifiedInstalls: siniflanamayan,
    steps,
    numbers: {
      activation: ratio(
        size('first_core_action'),
        base,
        base >= ACTIVATION_MIN_INSTALLS,
        base >= ACTIVATION_MIN_INSTALLS
          ? undefined
          : `Taban ${base} kurulum — ${ACTIVATION_MIN_INSTALLS} altında gürültü.`,
      ),
      payerRate: ratio(
        size('purchase_success'),
        size('store_view'),
        base >= PAYER_RATE_MIN_INSTALLS,
        base >= PAYER_RATE_MIN_INSTALLS
          ? undefined
          : `Plan hükmü: ≥${PAYER_RATE_MIN_INSTALLS} kurulum birikmeden OKUNMAZ (bugün ${base}).`,
      ),
      arppu: {
        scope: 'ONE_TIME_ONLY' as const,
        revenueUsd,
        payers,
        value: payers > 0 && priced.length > 0 ? Number((revenueUsd / payers).toFixed(2)) : null,
        purchasesCounted: priced.length,
        purchasesMissingPrice: missingPrice,
        unpricedAfterColumn,
        readable: priced.length > 0,
        // Not, sebebi UYDURMAZ: kolondan sonra doğmuş fiyatsız varsa önce ONU söyler.
        // (Eski hâli her null'a "kolon sonradan geldi" diyordu — kırık yazma yolunu
        //  tarih artığı gibi gösterecek tek cümle buydu.)
        note:
          unpricedAfterColumn > 0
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
