/**
 * ABONELİK GELİRİ — TEKRARLAYAN HATTIN ÖLÇÜMÜ (2026-08-20).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * 🔴 Bugüne dek HİÇBİR gelir okuması abonelik gelirini görmüyordu ve sebebi
 * bir unutma değil, YAPISAL:
 *
 *   enum PurchaseType { TOPUP · ITEM · PACK }      ← SUBSCRIPTION YOK
 *
 * Yani abonelik satırı `Purchase` tablosunda **hiç doğamaz** (tüm kod
 * tabanında tek `purchase.create` var ve abonelik yolu ona uğramıyor).
 * `/admin/kpi` ve `funnel.service` gelirlerini `Purchase`tan okuduğu için
 * tekrarlayan gelirin TAMAMI görünmezdi.
 *
 * En keskin hâli: `funnel.service` `userSubscription` tablosunu **aynı
 * fonksiyonun içinde** okuyor — ama yalnız 2. ay tutması için, parası için
 * değil. İki gerçek, tek bakış. Bu deponun en pahalı hata sınıfı.
 *
 * Ağırlık (ana plan KATMAN 0.5.A): 1. sessiz kayıp · 2. bir iddianın yanlış
 * olması — `revenueUsd` "gelir" diye okunuyordu ve kataloğun TEK TEKRARLAYAN
 * hattını içermiyordu.
 *
 * ═══ İKİ TUZAK, İKİSİ DE KODDA YAZILI ════════════════════════════════════
 * (1) HEDİYE ABONELİK GELİR DEĞİLDİR. `funnel.service` kuralı zaten koymuş:
 *     *"`originalTransactionId` yalnız gerçek Apple aboneliğinde dolar;
 *     ömür-boyu hediye (early adopter) NULL taşır ve ödeme DEĞİLDİR."*
 *     İlk-10.000 kurucu hediyesi ömür boyu Basic veriyor — o satırları
 *     saymak, geliri **kendi pazarlama hediyemizle** şişirmek olurdu.
 * (2) BİLİNMEYEN, SIFIR GİBİ SUNULMAZ. `storeProductId` nullable; fiyatı
 *     çözülemeyen ödemeli abonelik toplama girmez ama **ayrı sayılır**.
 *     `SUM(NULL)`ün sessizce yuttuğu 9 satışın dersi ([[feedback-vakum-basari]]).
 *
 * ⚠ KAPSAM: bu servis bir ÖLÇÜMDÜR, ekonomi kararı DEĞİL. Kademe fiyatları,
 * merdiven tasarımı ve "azalan koli" kararı Reader'ındır (ana plan §4.10.A
 * K1/K9 — "skil YETMEZ"). Burada tek bir fiyat önerilmez; var olan katalog
 * fiyatı okunur.
 */
import prisma from '../../core/config/db';
import { catalogUsdPrice } from '../store-product/catalog-prices.config';

/**
 * ÖDEMESİ AKAN durum — YALNIZ `ACTIVE`.
 *
 * 🔴 DÜZELTME (2026-08-21): burası `['ACTIVE', 'GRACE_PERIOD']` idi ve bu
 * geliri ŞİŞİRİYORDU. Apple'da GRACE_PERIOD'un anlamı **ödeme BAŞARISIZ,
 * hak geçici olarak sürüyor**. MRR "bize kim ÖDÜYOR" sorusudur; başarısız
 * bir ödemeyi saymak, tam da bu servisin engellemek için yazıldığı sınıf.
 * (Prod'da bugün 0 GRACE_PERIOD var — yani canlı etki YOK, kusur GİZLİYDİ.)
 *
 * ⚠ GİZLENMEZ, AYRI SAYILIR: `gracePeriodActive`. Sayının kendisi bir
 * bulgudur — >0 ise o kadar abonenin ödemesi TAKILMIŞ demektir ve bu,
 * churn'ün en erken sinyalidir.
 *
 * ═══ NEDEN KANONİK YÜKLEM KULLANILMIYOR ═════════════════════════════════
 * `subscription.predicate.ts` şu kuralı yazıyor: *"İki fonksiyon 'bu abonelik
 * aktif mi' sorusuna farklı cevap veremez."* Bu dosya o kuralı ÇİĞNEMİYOR
 * çünkü BAŞKA BİR SORU soruyor:
 *   · kanonik yüklem → "bu oyuncu HAK ediyor mu?" (GRACE_PERIOD: EVET)
 *   · buradaki       → "bu abonelikten PARA AKIYOR mu?" (GRACE_PERIOD: HAYIR)
 * İki soru farklı olduğu için cevapları da farklıdır; ayrım BİLEREKtir ve
 * burada yazılıdır ki sonraki okuyucu bunu kazara sapma sanmasın.
 */
const ODEYEN_DURUMLAR = ['ACTIVE'] as const;

export interface SubscriptionRevenue {
  /** Gerçek Apple ödemesi taşıyan ve hakkı canlı olan abonelik sayısı. */
  paidActive: number;
  /** Ömür-boyu hediye (kurucu ödülü) — GELİR DEĞİLDİR, ayrı sayılır. */
  giftedActive: number;
  /**
   * 🔴 Ödemesi TAKILMIŞ abonelik (Apple grace period). MRR'ye GİRMEZ —
   * ödeme başarısız. Ama gizlenmez: >0 ise churn'ün en erken sinyalidir.
   */
  gracePeriodActive: number;
  /**
   * 🔴 `status` ACTIVE ama `expiresAt` GEÇMİŞ — veri tutarsızlığı.
   * MRR'ye GİRMEZ ama gizlenmez de: >0 ise abonelik durum makinesi
   * bir yerde EXPIRED yazmayı kaçırıyor demektir.
   */
  zombieActive: number;
  /** Aylık tekrarlayan gelir (USD) — yalnız fiyatı ÇÖZÜLEBİLEN ödemeliler. */
  mrrUsd: number;
  /** Toplamın kaç satırdan geldiği — `mrrUsd`i tek başına okumak yasak. */
  mrrFromSubscriptions: number;
  /** 🔴 Ödemeli ama fiyatı çözülemeyen satır. >0 iken `mrrUsd` KISMİdir. */
  mrrUnknownSubscriptions: number;
  /** Kademe kırılımı — merdivenin neresinin sattığı tek bakışta görünür. */
  byTier: Array<{ appleProductId: string; count: number; usdEach: number | null }>;
  /**
   * 🔴 `mrrUsd` bir TAHMİNDİR — katalog USD fiyatından hesaplanır.
   * Oyuncu KENDİ para biriminde öder ve Apple bize gerçek tutarı bildirir;
   * ama depoda DÖVİZ KURU YOK (ölçüldü: `exchangeRate|fxRate|toUsd` → 0 isabet),
   * dolayısıyla ₺ bir ödeme USD toplamına ÇEVRİLEMEZ. Uydurma kur kullanmak,
   * bu servisin engellemek için var olduğu hatanın ta kendisi olurdu.
   * Bu yüzden ölçülen tutarlar ÇEVRİLMEZ — para birimine göre AYRI raporlanır.
   */
  mrrKaynak: 'KATALOG_TAHMINI';
  /** Ölçülen (Apple'ın bildirdiği) tutarlar — para birimi başına, ÇEVRİLMEDEN. */
  olculenByCurrency: Array<{ currency: string; count: number; toplamMilliunits: number }>;
  /** Kaç aboneliğin son ödemesi ÖLÇÜLDÜ (tahmin değil). */
  olculenAbonelik: number;
  /** Kaç abonelik hâlâ KATALOG tahminiyle sayılıyor. */
  tahminiAbonelik: number;
  mrrNote?: string;
}

/** Karar için gereken TEK şekil — veritabanından bağımsız. */
export interface AbonelikSatiri {
  originalTransactionId: string | null;
  /** NULL = süresiz (ömür-boyu hediye). Geçmiş bir tarih = ZOMBİ. */
  expiresAt: Date | null;
  storeProduct: { appleProductId: string } | null;
  /**
   * Bu abonelik için Apple'ın bildirdiği EN SON gerçek ödeme (varsa).
   * `grantLogs`ten türer; yoksa tutar KATALOGDAN tahmin edilir.
   */
  sonOdeme?: { priceMilliunits: number; priceCurrency: string } | null;
}

/**
 * 🔴 KARAR SAF FONKSİYONDA (2026-08-20) — ve bu bir DÜZELTMEDİR.
 *
 * İlk yazımda mantık doğrudan DB sorgusunun içindeydi ve nöbeti yazdığımda
 * "5 passed" gördüm. MUTASYON İKİ KEZ GEÇTİ — kapı KÖRDÜ: test veritabanında
 * abonelik seed'i yok (0 plan / 0 storeProduct), bu yüzden davranış testleri
 * ATLANIYORDU. Uyarı basılmıştı, ben okumadım. [[feedback-vakum-basari]]'nin
 * birebir kendisi, hem de onu mühürlediğim gün.
 *
 * Ders koda yazıldı: **karar mantığı DB'ye bağlıysa, kapı DB'nin durumuna
 * bağlıdır.** Saf fonksiyon her ortamda koşar ve mutasyonla kanıtlanabilir.
 */
export function hesaplaAbonelikGeliri(
  subs: AbonelikSatiri[],
  now: Date = new Date(),
  /** Ödemesi takılmış abonelik sayısı — çağıran ayrı sorgular, MRR'ye girmez. */
  gracePeriodActive = 0,
): SubscriptionRevenue {
  // 🔴 ZOMBİ ELEMESİ (2026-08-21) — prod'da ÖLÇÜLDÜ, bu kod ilk yazımda
  // KAÇIRIYORDU. Bir abonelikte `status` ACTIVE olup `expiresAt` GEÇMİŞ
  // olabiliyor (prod'da böyle bir satır var: 2026-05-05 başlangıçlı,
  // 2026-06-04'te sona ermiş, hâlâ ACTIVE). O satır ödemeli olsaydı MRR'yi
  // ÖLÜ bir abonelikle şişirirdi — yani "geliri olduğundan büyük göster",
  // tam da bu servisin engellemek için yazıldığı sınıf.
  //
  // Kural uydurulmadı: `subscription-monthly-grant.job` bunu ZATEN uyguluyor
  // ve gerekçesi kendi yorumunda yazılı — *"expiresAt expired ise skip
  // (aslında status=EXPIRED olmalı ama güvenlik)"*. Aynı olguya iki kapı
  // farklı cevap veriyordu; artık aynı cevabı veriyorlar.
  //
  // ⚠ `expiresAt === null` ZOMBİ DEĞİLDİR: ömür-boyu hediye böyle taşınır.
  const canli = subs.filter(s => s.expiresAt == null || s.expiresAt > now);
  const zombi = subs.length - canli.length;

  // Hediye ≠ gelir. Ayrım tek alanda: gerçek Apple işlemi var mı.
  const odemeli = canli.filter(s => s.originalTransactionId != null);
  const hediye = canli.length - odemeli.length;

  const sayac = new Map<string, number>();
  let bilinmeyen = 0;
  let toplam = 0;
  let fiyatliSatir = 0;

  for (const s of odemeli) {
    const pid = s.storeProduct?.appleProductId;
    const usd = pid ? catalogUsdPrice(pid) : null;
    if (pid == null || usd == null) {
      bilinmeyen += 1;
      continue;
    }
    sayac.set(pid, (sayac.get(pid) ?? 0) + 1);
    toplam += usd;
    fiyatliSatir += 1;
  }

  // ── ÖLÇÜLEN TUTARLAR — para birimine göre, ÇEVRİLMEDEN ────────────────
  // Kur olmadığı için toplama girmezler; ama GÖRÜNMEZ de olmazlar.
  // "0 ölçülen" ile "hiç bakmadım" ayırt edilebilir olmalı.
  const paraBirimi = new Map<string, { count: number; toplamMilliunits: number }>();
  let olculen = 0;
  for (const x of odemeli) {
    const o = x.sonOdeme;
    if (o == null || o.priceCurrency == null || o.priceMilliunits == null) continue;
    olculen += 1;
    const mevcut = paraBirimi.get(o.priceCurrency) ?? { count: 0, toplamMilliunits: 0 };
    mevcut.count += 1;
    mevcut.toplamMilliunits += o.priceMilliunits;
    paraBirimi.set(o.priceCurrency, mevcut);
  }
  const olculenByCurrency = [...paraBirimi.entries()]
    .map(([currency, v]) => ({ currency, ...v }))
    .sort((a, b) => b.count - a.count);

  const byTier = [...sayac.entries()]
    .map(([appleProductId, count]) => ({
      appleProductId,
      count,
      usdEach: catalogUsdPrice(appleProductId),
    }))
    .sort((a, b) => (b.usdEach ?? 0) * b.count - (a.usdEach ?? 0) * a.count);

  return {
    paidActive: odemeli.length,
    giftedActive: hediye,
    gracePeriodActive,
    zombieActive: zombi,
    mrrUsd: Number(toplam.toFixed(2)),
    mrrFromSubscriptions: fiyatliSatir,
    mrrUnknownSubscriptions: bilinmeyen,
    byTier,
    mrrKaynak: 'KATALOG_TAHMINI' as const,
    olculenByCurrency,
    olculenAbonelik: olculen,
    tahminiAbonelik: odemeli.length - olculen,
    mrrNote:
      bilinmeyen > 0
        ? `${bilinmeyen}/${odemeli.length} ödemeli aboneliğin fiyatı ÇÖZÜLEMEDİ ` +
          `(storeProduct bağlantısı yok ya da appleProductId katalogda değil) — ` +
          `mrrUsd bu satırları İÇERMEZ ve tekrarlayan gelirin TAMAMI değildir.`
        : undefined,
  };
}

/**
 * DB sarmalayıcısı — İNCE olması bilinçli: sorgu burada, KARAR yukarıda.
 * Böylece kararın nöbeti veritabanı seed'ine bağlı değildir.
 */
export async function computeSubscriptionRevenue(): Promise<SubscriptionRevenue> {
  const subs = await prisma.userSubscription.findMany({
    where: { status: { in: [...ODEYEN_DURUMLAR] } },
    select: {
      originalTransactionId: true,
      expiresAt: true,
      storeProduct: { select: { appleProductId: true } },
      // Tutarı ÖLÇÜLMÜŞ en son grant satırı (varsa) — tahmin yerine ölçüm.
      grantLogs: {
        where: { priceMilliunits: { not: null }, priceCurrency: { not: null } },
        orderBy: { grantedAt: 'desc' },
        take: 1,
        select: { priceMilliunits: true, priceCurrency: true },
      },
    },
  });
  // Grace AYRI sayılır — MRR'ye girmez ama görünür kalır.
  const graceSayisi = await prisma.userSubscription.count({
    where: { status: 'GRACE_PERIOD', originalTransactionId: { not: null } },
  });
  return hesaplaAbonelikGeliri(
    subs.map(s => {
      const g = s.grantLogs[0];
      return {
        ...s,
        sonOdeme:
          g?.priceMilliunits != null && g.priceCurrency
            ? { priceMilliunits: g.priceMilliunits, priceCurrency: g.priceCurrency }
            : null,
      };
    }),
    new Date(),
    graceSayisi,
  );
}
