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
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { computeSubscriptionRevenue } from './subscription-revenue.service';
import { computeFunnel, canliligaGoreAyir } from './funnel.service';

const router = Router();

/**
 * Açık-borç DETAY listesinin tavanı. Sayımlar (`toplam`/`acik`/`asamaSayaci`)
 * bu tavandan ETKİLENMEZ — tavan yalnız yanıtın şişmesini engeller. Kesilen
 * kısım `acikKayitGosterilmeyen` ile AÇIKÇA bildirilir.
 */
const ACIK_BORC_LISTE_TAVANI = 50;

router.get('/kpi', async (req, res, next) => {
  try {
    const expected = process.env.ADMIN_API_SECRET;
    if (!expected) {
      // GEREK-1264: istemciye genel 401, sebep yalnız sunucu günlüğüne
      // (daily-challenge ve sinyal paneliyle aynı sözleşme; 2026-09-24'e dek
      // bu dal sessizdi — uç kapalıydı ve kimse sebebini bilmezdi).
      logger.warn('[admin] ADMIN_API_SECRET env var unset — kpi panel disabled');
      throw new HttpError(401, 'Unauthorized');
    }
    if (req.headers['x-admin-secret'] !== expected) {
      throw new HttpError(401, 'Unauthorized');
    }
    const days = Math.min(Math.max(parseInt(String(req.query.days ?? '14'), 10) || 14, 1), 60);

    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const [series, dauToday, userTotal, userVerified, userBots, userGuests, preRegPending, preRegCompleted, incidents, purchases] =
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
        // 18.14 (2026-09-06) — `total` TEK BAŞINA YORUMLANAMAZ.
        // Ölçüldü: 108 satırın 1'i sistem botu, 77'si misafir. Sayıyı
        // daraltmadım (anlamını sessizce değiştirmek okuyanın elindeki
        // tarihsel karşılaştırmayı bozar); yanına ayrıştıranı koydum.
        // ⚠ Bu kırılımda GÖRÜNMEYEN bir sınıf daha var: Firebase karşılığı
        // ölmüş 11 satır (18.11). Onlar DB'den ayırt EDİLEMEZ — mutabakat
        // ölçümü ister, uydurma bir sayı yazılmadı (bkz. 18.13).
        prisma.user.count({ where: { isBot: true } }),
        prisma.user.count({ where: { isGuest: true } }),
        prisma.preRegistrationRequest.count({ where: { status: 'PENDING' } }),
        prisma.preRegistrationRequest.count({ where: { status: 'COMPLETED' } }),
        // 🔴 AÇIK BORÇLAR (2026-08-21). `PurchaseIncident` bir önceki turda
        // doğdu ve "para alındı, ürün yok" anını kaydediyor — ama KAYIT TUTUP
        // BAKMAMAK, kayıt tutmamakla aynı şeydir. Bu oturumun kendi eleştirisi
        // buydu: "veri var, tüketen yok."
        //
        // 🔴 `stage` FİLTRESİ YOK — VE BU BİLİNÇLİDİR (2026-08-22).
        // Sorgu bir `where: { stage: { in: [...] } }` taşısaydı, yeni bir
        // kopma noktası doğduğunda (bugün: `season_orphan_packkey`) satır
        // yazılır ama pano onu GÖRMEZDİ: "kayıt var, gösteren yok"un ikinci
        // sürümü. Liste açık kaldığı sürece her yeni `stage` kendiliğinden
        // `asamaSayaci`ya düşer. Buraya filtre eklemek isteyen önce
        // `tests/purchase/season-orphan-incident.test.ts` içindeki "pano
        // TANIMADIĞI stage'i de sayar" iddiasını okumalıdır.
        prisma.purchaseIncident.findMany({
          select: {
            resolvedAt: true,
            createdAt: true,
            stage: true,
            // 🔴 SAYMAK YETMEZ, EŞLEŞTİRİLEBİLİR OLMALI (2026-08-22).
            // Pano eskiden yalnız SAYI basıyordu: `acik: 3` gören operatör
            // hangi oyuncu, hangi ürün, hangi Apple işlemi olduğunu
            // bilemiyordu — yani iade/telafi YAPILAMIYORDU. Şemanın kendi
            // sözü şudur: "iade ve eşleştirme `transactionId` ile yapılır."
            // O alan panoda yoksa defterin operasyonel değeri sıfırdır.
            transactionId: true,
            originalTransactionId: true,
            userId: true,
            productRef: true,
            errorCode: true,
            payloadJson: true,
          },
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
          // 🔴 `isTest` + `createdAt` DE ÇEKİLİR (2026-08-28). Bu blok fiyat
          // körlüğünü kapatmıştı ama CANLILIK körlüğü açık kalmıştı: prod'da
          // fiyat taşıyan 4 satırın dördü de sandbox'tı ve burası onları
          // `revenueUsd: 20.96` diye basıyordu. Aynı hata sınıfının ikinci
          // yüzü — bu kez "bilinmeyeni sıfır göstermek" değil, **olmayanı
          // var göstermek**.
          select: { priceUsd: true, isTest: true, createdAt: true },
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
        users: {
          total: userTotal,
          verified: userVerified,
          /** Sistem botları — oyuncu DEĞİL. */
          bots: userBots,
          /** Misafir hesaplar — oyuncu ama erken-kuş kontenjanı TÜKETEMEZ. */
          guests: userGuests,
        },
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
          // 🔴 EN ESKİSİ ÖNCE — borç yaşlandıkça güven aşınır; operatörün
          // eline geçen ilk satır en uzun bekleyen olmalı.
          const acikSirali = [...acik].sort(
            (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
          );
          const gosterilen = acikSirali.slice(0, ACIK_BORC_LISTE_TAVANI);
          return {
            toplam: incidents.length,
            /** 🔴 Çözülmemiş — her biri bir oyuncunun kayıp parası. */
            acik: acik.length,
            cozulmus: incidents.length - acik.length,
            /** Hangi adımda koptuğunun kırılımı (grant_failed vb.). */
            asamaSayaci,
            enEskiAcik: enEski ? enEski.toISOString() : null,
            /**
             * 🔴 EYLEME DÖNÜŞTÜRÜLEBİLİR LİSTE (2026-08-22).
             *
             * `acik: 3` bir sayıdır, bir İŞ EMRİ değildir. İade Apple işlem
             * kimliğiyle eşleştirilir, telafi `payloadJson`dan okunur; ikisi
             * de panoda YOKSA operatör sayıyı görür ve hiçbir şey yapamaz —
             * bu deponun "kayıt tutup bakmamak, kayıt tutmamakla aynıdır"
             * eleştirisinin bir üst katı.
             *
             * Liste TAVANLIDIR ve kesildiğinde bunu SÖYLER: sessizce kırpılan
             * bir liste, okuyanı "hepsi bu" diye yanıltır.
             */
            acikKayitlar: gosterilen.map(i => ({
              transactionId: i.transactionId,
              originalTransactionId: i.originalTransactionId,
              userId: i.userId,
              productRef: i.productRef,
              stage: i.stage,
              errorCode: i.errorCode,
              createdAt: i.createdAt.toISOString(),
              /** Ne verilecekti — telafi bu alandan okunur. */
              payloadJson: i.payloadJson,
            })),
            /** Tavana takılıp GÖSTERİLMEYEN açık borç sayısı. */
            acikKayitGosterilmeyen: acik.length - gosterilen.length,
            not:
              acik.length === 0
                ? 'Açık borç yok. Telafi yolu BİLEREK otomatik değil — önce olay doğsun, ölçülsün.'
                : 'AÇIK BORÇ VAR: her satır bir oyuncunun ödediği ama alamadığı üründür.',
          };
        })(),
        purchases: (() => {
          const fiyatli = purchases.filter(p => p.priceUsd != null);
          const bilinmeyen = purchases.length - fiyatli.length;
          // Canlılık kuralı TEK YERDE yaşar (`funnel.service`); burada
          // kopyalanmaz — kopya bir gün ayrışır.
          const canlilik = canliligaGoreAyir(fiyatli);
          const topla = (rows: typeof fiyatli) =>
            Number(rows.reduce((t, p) => t + Number(p.priceUsd), 0).toFixed(2));
          return {
            completed: purchases.length,
            /**
             * 🔴 KAPSAM: yalnız TEK SEFERLİK satın almalar (TOPUP/ITEM/PACK).
             * ABONELİK GELİRİ BURADA DEĞİLDİR — `PurchaseType` enum'ında
             * SUBSCRIPTION yok, yani abonelik `Purchase` tablosunda hiç
             * doğmaz. Tekrarlayan hat için `live.subscriptions` okunur.
             */
            scope: 'ONE_TIME_LIVE_ONLY',
            /** Tutarı bilinen VE CANLI satırların toplamı. Sandbox dahil DEĞİL. */
            revenueUsd: topla(canlilik.canli),
            /** Toplamın kaç satırdan geldiği — `revenueUsd`i tek başına okumak yasak. */
            revenueFromPurchases: canlilik.canli.length,
            /** 🔴 Tutarı bilinmeyen satır. >0 iken `revenueUsd` KISMİ bir sayıdır. */
            revenueUnknownPurchases: bilinmeyen,
            /** 🔴 Sandbox — para GİBİ görünen ama hiç var olmamış tutar. */
            sandboxUsd: topla(canlilik.sandbox),
            sandboxPurchases: canlilik.sandbox.length,
            /** Canlılığı bilinmeyen (isTest kolonundan önce doğmuş) fiyatlı satırlar. */
            unknownLivenessUsd: topla(canlilik.bilinmiyor),
            unknownLivenessPurchases: canlilik.bilinmiyor.length,
            unknownLivenessAfterColumn: canlilik.bilinmiyorKolondanSonra.length,
            revenueNote:
              canlilik.canli.length === 0 && fiyatli.length > 0
                ? `🔴 CANLI GELİR YOK: fiyatı bilinen ${fiyatli.length} satırın ${canlilik.sandbox.length}'i SANDBOX, ${canlilik.bilinmiyor.length}'inin canlılığı bilinmiyor. revenueUsd=0 bir kusur değil, GERÇEK.`
                : bilinmeyen > 0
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
        /** CANLI tek seferlik birikim. Sandbox burada da yoktur. */
        oneTimeUsd: Number(
          canliligaGoreAyir(purchases.filter(p => p.priceUsd != null))
            .canli.reduce((t, p) => t + Number(p.priceUsd), 0)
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
