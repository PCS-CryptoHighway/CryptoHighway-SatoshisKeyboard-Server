/**
 * Ö-5 — KPI OKUMA UCU (2026-08-15). `/admin` katında yaşar: global
 * `authenticator` (app.ts) /analytics'i Bearer'a kilitler; bu uç ise
 * operasyon aracıdır ve daily-challenge admin ucuyla AYNI kapıyı kullanır
 * (X-Admin-Secret == ADMIN_API_SECRET; env yoksa uç kapalı).
 * "İlk kohort ölçüsüz karşılanamaz" sözleşmesinin son halkası:
 * rollupDailyKpi'nin gecelik serisi + canlı MONEY IN özeti tek uçtan.
 */
import { Router } from 'express';
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { computeSubscriptionRevenue } from './subscription-revenue.service';
import { computeFunnel } from './funnel.service';

const router = Router();

router.get('/kpi', async (req, res, next) => {
  try {
    const expected = process.env.ADMIN_API_SECRET;
    if (!expected || req.headers['x-admin-secret'] !== expected) {
      throw new HttpError(401, 'Unauthorized');
    }
    const days = Math.min(Math.max(parseInt(String(req.query.days ?? '14'), 10) || 14, 1), 60);

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const [series, dauToday, userTotal, userVerified, preRegPending, preRegCompleted, incidents, purchases] =
      await Promise.all([
        prisma.configuration.findMany({
          where: { key: { startsWith: 'kpi:daily:' } },
          orderBy: { key: 'desc' },
          take: days,
        }),
        prisma.analyticsEvent.findMany({
          where: { createdAt: { gte: todayStart }, userId: { not: null } },
          distinct: ['userId'],
          select: { userId: true },
        }),
        prisma.user.count(),
        prisma.user.count({ where: { isVerified: true } }),
        prisma.preRegistrationRequest.count({ where: { status: 'PENDING' } }),
        prisma.preRegistrationRequest.count({ where: { status: 'COMPLETED' } }),
        // 🔴 AÇIK BORÇLAR (2026-08-21). `PurchaseIncident` bir önceki turda
        // doğdu ve "para alındı, ürün yok" anını kaydediyor — ama KAYIT TUTUP
        // BAKMAMAK, kayıt tutmamakla aynı şeydir. Bu oturumun kendi eleştirisi
        // buydu: "veri var, tüketen yok."
        prisma.purchaseIncident.findMany({
          select: { resolvedAt: true, createdAt: true, stage: true },
        }),
        // 🔴 `_sum` YETMEZ (2026-08-19). Eski hâli `_count` + `_sum` alıyordu ve
        // `live.purchases` şunu basıyordu: **{ completed: 9, revenueUsd: 0 }**.
        // Dokuz satış, sıfır dolar — okuyan kişi bunu "kimse ödemiyor" diye
        // okur. Gerçek şuydu: dokuzunun da tutarı BİLİNMİYOR (hepsi priceUsd
        // kolonundan önce doğdu). SQL `SUM(NULL)`'ı sessizce yutar; yani sayı
        // yalan söylemiyordu, **eksik söylüyordu** — ve bu deponun en pahalı
        // kayıtlı hata sınıfı tam olarak bu: bilinmeyeni sıfır göstermek.
        //
        // Yanı başındaki `funnel.arppu` doğruyu söylüyordu; ama bu blok ondan
        // ÖNCE ve daha kısa olduğu için gözün ilk düştüğü yer burasıydı.
        prisma.purchase.findMany({
          where: { status: 'COMPLETED' },
          select: { priceUsd: true },
        }),
      ]);

    // KİŞİ BAZLI HUNİ (2026-08-16) — bu uç ham SAYI döndürüyordu ve dört
    // sayının hiçbirini vermiyordu. `events.store_view = 23` bir kişinin 23
    // kez bakması olabilir; nitekim öyleydi (3 kişi). Oran KÜMEDEN hesaplanır.
    const funnel = await computeFunnel(
      req.query.funnelDays ? Number(req.query.funnelDays) : undefined,
    );
    const subscriptionRevenue = await computeSubscriptionRevenue();

    res.send({
      ok: true,
      funnel,
      live: {
        dauToday: dauToday.length,
        users: { total: userTotal, verified: userVerified },
        preRegistrations: { pending: preRegPending, completed: preRegCompleted },
        // 🔴 TEKRARLAYAN GELİR AYRI BİR SATIRDIR (2026-08-20).
        // `purchases.revenueUsd`e EKLENMEDİ ve bu bilinçli: var olan bir
        // sayının anlamını sessizce genişletmek, onu okuyan herkesin elindeki
        // tarihsel karşılaştırmayı bozar ve YENİ bir yanlış anlama üretir.
        // İki hat ayrı ölçülür, toplamı isteyen `combined`e bakar.
        subscriptions: subscriptionRevenue,
        /**
         * 🔴 AÇIK BORÇLAR — "para alındı, ürün yok" olayları.
         *
         * Kayıt `PurchaseIncident`e yazılıyor (grant `$transaction` geri
         * alındığında `Purchase` satırı da yazılmadığı için TEK iz odur).
         * Burada GÖRÜNÜR kılınıyor: bir olay doğduğunda kimse bilmiyorsa
         * kaydın hiçbir değeri yoktur.
         *
         * ⚠ OTOMATİK TELAFİ BİLEREK YAZILMADI (2026-08-21). Ölçüm: bugün 0
         * incident var. Sıfır girdiyle test edilemeyen, prod'a PARA VEREN bir
         * yol eklemek, bu oturumun üç kez kovaladığı "var ama koşmuyor"
         * sınıfını dördüncü kez üretirdi. Önce olay doğsun, ölçülsün, sonra
         * telafi yolu ONA GÖRE yazılır.
         *
         * `enEskiAcik` bir YAŞ göstergesidir: açık bir borç ne kadar
         * bekliyorsa oyuncunun güveni o kadar aşınır.
         */
        purchaseIncidents: (() => {
          const acik = incidents.filter(i => i.resolvedAt == null);
          const asamaSayaci: Record<string, number> = {};
          for (const i of acik) asamaSayaci[i.stage] = (asamaSayaci[i.stage] ?? 0) + 1;
          const enEski = acik.reduce<Date | null>(
            (en, i) => (en == null || i.createdAt < en ? i.createdAt : en),
            null,
          );
          return {
            toplam: incidents.length,
            /** 🔴 Çözülmemiş — her biri bir oyuncunun kayıp parası. */
            acik: acik.length,
            cozulmus: incidents.length - acik.length,
            /** Hangi adımda koptuğunun kırılımı (grant_failed vb.). */
            asamaSayaci,
            enEskiAcik: enEski ? enEski.toISOString() : null,
            not:
              acik.length === 0
                ? 'Açık borç yok. Telafi yolu BİLEREK otomatik değil — önce olay doğsun, ölçülsün.'
                : 'AÇIK BORÇ VAR: her satır bir oyuncunun ödediği ama alamadığı üründür.',
          };
        })(),
        purchases: (() => {
          const fiyatli = purchases.filter(p => p.priceUsd != null);
          const bilinmeyen = purchases.length - fiyatli.length;
          return {
            completed: purchases.length,
            /**
             * 🔴 KAPSAM: yalnız TEK SEFERLİK satın almalar (TOPUP/ITEM/PACK).
             * ABONELİK GELİRİ BURADA DEĞİLDİR — `PurchaseType` enum'ında
             * SUBSCRIPTION yok, yani abonelik `Purchase` tablosunda hiç
             * doğmaz. Tekrarlayan hat için `live.subscriptions` okunur.
             */
            scope: 'ONE_TIME_ONLY',
            /** Tutarı BİLİNEN satırların toplamı. Bilinmeyenler dahil DEĞİL. */
            revenueUsd: Number(
              fiyatli.reduce((t, p) => t + Number(p.priceUsd), 0).toFixed(2),
            ),
            /** Toplamın kaç satırdan geldiği — `revenueUsd`i tek başına okumak yasak. */
            revenueFromPurchases: fiyatli.length,
            /** 🔴 Tutarı bilinmeyen satır. >0 iken `revenueUsd` KISMİ bir sayıdır. */
            revenueUnknownPurchases: bilinmeyen,
            revenueNote:
              bilinmeyen > 0
                ? `${bilinmeyen}/${purchases.length} satın almanın tutarı BİLİNMİYOR — revenueUsd bu satırları içermez ve gerçek gelirin TAMAMI değildir. Sebep ayrımı için funnel.arppu.unpricedAfterColumn okunur.`
                : undefined,
          };
        })(),
      },
      /**
       * İKİ HATTIN TOPLAMI — ama "toplam gelir" DEĞİL, çünkü terimleri
       * farklı zaman tabanlarına ait: `oneTimeUsd` HER ZAMANKİ birikimdir,
       * `recurringMonthlyUsd` bir AYLIK ORANDIR (MRR). Toplayıp tek sayı
       * diye sunmak, elmayla armudu toplamaktır — o yüzden ikisi ayrı
       * alanda durur ve `note` bunu açıkça söyler.
       */
      combined: {
        oneTimeUsd: Number(
          purchases
            .filter(p => p.priceUsd != null)
            .reduce((t, p) => t + Number(p.priceUsd), 0)
            .toFixed(2),
        ),
        recurringMonthlyUsd: subscriptionRevenue.mrrUsd,
        note:
          'oneTimeUsd = TÜM ZAMANLARIN tek seferlik birikimi · ' +
          'recurringMonthlyUsd = AYLIK oran (MRR). Farklı zaman tabanları — ' +
          'tek bir "toplam gelir" sayısına indirilemezler.',
      },
      days: series.map(r => r.data),
    });
  } catch (e) {
    next(e);
  }
});

export default router;
