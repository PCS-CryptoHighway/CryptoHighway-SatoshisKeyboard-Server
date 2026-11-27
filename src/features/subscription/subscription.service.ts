import {
  SubscriptionStatus,
  PaymentProvider,
  SubscriptionGrantReason,
  NotificationTopic,
} from '@prisma/client';
import {
  type AbonelikGoruntusu,
  graceGoruntusuWhere,
  kullanicininAktifAboneligiWhere,
} from './subscription.predicate';
import { AutoRenewStatus, NotificationTypeV2, Subtype } from '@apple/app-store-server-library';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import prisma from '../../core/config/db';
import storeProviderService from '../store-provider';
import { GOOGLE_PACKAGE_NAME } from '../store-provider/google.adapter';
import {
  verifyAndDecodeNotification,
  verifyAndDecodeTransaction,
  verifyAndDecodeRenewalInfo,
  VerificationException,
} from '../store-provider/apple.jws-verifier';
import logger from '../../core/config/logger';
import { grantTierRewards, TierLevel } from './grant/subscription-grant.service';
import { processAppleRefund, reverseAppleRefund } from '../refund/refund.service';
import { sendNotificationEvent } from '../notification/notification.queue';
import { respondToConsumptionRequest } from './consumption.service';
import { removeSubscriptionRoleSafely } from './subscription-role.guard';
import { computeMonthIndex, grantAnchorOf } from './grant/month-index';
import { grantSatiriSec } from '../../jobs/subscription-monthly-grant.job';
import type { MagazaIslemi } from './grant/islem-defteri';
import { arsiviSonlandir } from './abonelik-arsivi';


/**
 * DID_RENEW / SUBSCRIBED sonrası monthly tier grant'ı uygular. Idempotent.
 *
 * 🔴 F20.8 (2026-09-04) — KULLANICI BAŞINA KAPI BURADA DA VAR. Cron yolu
 * 2026-08-22'den beri kullanıcı başına tek satır seçiyordu (en yüksek tier);
 * bu yol ise Apple hangi `originalTransactionId`yi bildirirse ONA grant
 * veriyordu. Bugün güvenli görünmesinin tek sebebi hediye satırlarının
 * originalTx taşımaması — kural iki yolda farklıysa bir gün ayrışır. Aynı
 * saf kural (`secimKurali`) sorulur; gölgedeki satırın yenilemesi grant
 * VERMEZ ve bunu söyler. `export` yalnız test içindir.
 */
export async function applyMonthlyGrantForOriginalTx(
  originalTransactionId: string,
  at: Date = new Date(),
  /** Apple'ın BU işlem için bildirdiği gerçek tutar — biliniyorsa deftere yazılır. */
  odeme?: { priceMilliunits?: number; priceCurrency?: string },
  /**
   * 🔴 #533 — yenilemenin MAĞAZA İŞLEM kimliği (imzalı yükteki `transactionId`).
   *
   * Aylık paket bu işleme bağlanır. Aynı ödeme satın alma ucundan da sunulursa
   * (önce ya da sonra) ikinci bir paket üretemez: sıra hesabı iki yolda farklı
   * çıksa bile işlem kimliği aynıdır. İzole DB'de ölçüldü: süresi geçmiş dönüş
   * ödemesini önce istemci sundu (sıra 1), bildirim sonra geldi ve sayaç ödeme
   * anı için sıra 0 üretti ⇒ tek ödemeye iki paket.
   */
  islemKimligi?: string,
) {
  const sub = await prisma.userSubscription.findUnique({
    where: { originalTransactionId },
    include: { subscriptionPlan: true },
  });
  if (!sub || !sub.subscriptionPlan) {
    logger.warn('[apple-webhook] monthly grant skipped — subscription not found', {
      originalTransactionId,
    });
    return;
  }
  const tierLevel = sub.subscriptionPlan.tierLevel;
  if (tierLevel < 1 || tierLevel > 4) {
    logger.warn('[apple-webhook] monthly grant skipped — unknown tier', {
      originalTransactionId,
      tierLevel,
    });
    return;
  }
  const secilen = await grantSatiriSec(sub.userId);
  if (secilen !== sub.id) {
    logger.info('subscription.webhook.monthlyGrant.golgedeKaldi', {
      originalTransactionId,
      subscriptionId: sub.id,
      userId: sub.userId,
      tierLevel,
      secilen,
      not: 'kullanıcının seçili grant satırı bu değil — çift grant kesildi (cron ile aynı kural)',
    });
    return;
  }
  const monthIndex = computeMonthIndex(grantAnchorOf(sub), at);
  const islem: MagazaIslemi | undefined = islemKimligi
    ? {
        // Bu yol Apple bildirimidir: işlem kimliği Apple'ın imzalı yükünden gelir.
        platform: PaymentProvider.APPLE,
        transactionId: islemKimligi,
        originalTransactionId,
        kaynak: 'webhook',
      }
    : undefined;
  await prisma.$transaction(async tx => {
    await grantTierRewards(
      sub.userId,
      tierLevel as TierLevel,
      {
        reason: SubscriptionGrantReason.MONTHLY_RENEWAL,
        subscriptionId: sub.id,
        monthIndex,
        priceMilliunits: odeme?.priceMilliunits,
        priceCurrency: odeme?.priceCurrency,
        islem,
      },
      tx,
    );
  });
}

// ---------- APPLE WEBHOOK ----------

export const processAppleWebhook = async (body: { signedPayload: string }) => {
  try {
    // Notification payload — Apple Root CA chain + ES256 imza doğrulaması ile decode.
    const decodedPayload = await verifyAndDecodeNotification(body.signedPayload);

    const signedTransactionInfo = decodedPayload.data?.signedTransactionInfo;
    if (!signedTransactionInfo) {
      logger.warn('[apple-webhook] data.signedTransactionInfo yok', {
        notificationType: decodedPayload.notificationType,
      });
      return { success: false, reason: 'missing_signedTransactionInfo' };
    }

    const transactionInfo = await verifyAndDecodeTransaction(signedTransactionInfo);

    const originalTransactionId = transactionInfo.originalTransactionId;
    if (!originalTransactionId) {
      logger.warn('[apple-webhook] transactionInfo.originalTransactionId yok');
      return { success: false, reason: 'missing_originalTransactionId' };
    }

    // ═══ 🔴 "YOK" İLE "ŞİMDİ" AYNI ŞEY DEĞİLDİR (D-2, 2026-08-31) ═══════
    //
    // Eski hâl: `expiresDate` yoksa `new Date()` — yani **ŞU AN**. Ve o
    // değer AKTİF dala da gidiyordu (`DID_RENEW` · `SUBSCRIBED` ·
    // `RENEWAL_EXTENDED`).
    //
    // Zincir: Apple *"bu abonelik AKTİF"* der ama tarihi göndermez →
    // sunucu satırı `ACTIVE` yazar ve bitişini **şu ana** çeker → oyuncu
    // ÖDEMİŞ olduğu hâlde aboneliği **o saniye biter**. Hiçbir hata
    // yükselmez, hiçbir log kırmızı yanmaz; yalnız ödeyen oyuncu hakkını
    // kaybeder. ([[feedback_vakum_basari]]: yanlışın şekli doğrununkiyle
    // aynı.)
    //
    // ⚠ `RENEWAL_EXTENDED` bunun en olası kapısı: uzatma bilgisi
    // `renewalInfo`da yaşar ve `transactionInfo.expiresDate` gelmeyebilir.
    //
    // ⇒ EKSİK BİR TARİH BİR TARİH DEĞİLDİR. `null` döndürülür; aşağıdaki
    // AKTİF dal bunu görünce **mevcut bitişe DOKUNMAZ** (oyuncunun lehine
    // olan tek güvenli davranış), sonlandırma dalları ise "şimdi"yi
    // kendileri seçer — çünkü orada "şimdi" GERÇEKTEN doğru cevaptır.
    const gelenBitis: Date | null = transactionInfo.expiresDate
      ? new Date(Number(transactionInfo.expiresDate))
      : null;
    if (!gelenBitis) {
      logger.warn('subscription.webhook.expiresDate_yok', {
        originalTransactionId,
        notificationType: decodedPayload.notificationType,
      });
    }
    // Sonlandırma dalları için: bitiş gerçekten ŞİMDİDİR.
    const newExpiresAt = gelenBitis ?? new Date();

    switch (decodedPayload.notificationType) {
      // ---- Aktif / yenilenen abonelik ----
      case NotificationTypeV2.DID_RENEW:
      case NotificationTypeV2.SUBSCRIBED:
      case NotificationTypeV2.RENEWAL_EXTENDED:
        // ⚠ `gelenBitis` — `newExpiresAt` DEĞİL. Tarih gelmediyse `null`
        // geçilir ve yazma yolu mevcut bitişe DOKUNMAZ. `newExpiresAt`
        // burada kullanılsaydı, "aktif" bildirimi aboneliği ŞU AN
        // bitirirdi (bkz. yukarıdaki blok).
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.ACTIVE,
          gelenBitis,
        );
        // DID_RENEW → tier monthly grant (MONTHLY_RENEWAL). İdempotent.
        // SUBSCRIBED / RENEWAL_EXTENDED de aynı yolu kullanır; FIRST_PURCHASE
        // ilk satın alımda purchaseSubscription tarafından çağrıldı, burası monthly tick.
        if (decodedPayload.notificationType === NotificationTypeV2.DID_RENEW) {
          // 🔴 `newExpiresAt` GEÇİLİYORDU — o GELECEK dönemin BİTİŞİ (2026-08-21).
          // `applyMonthlyGrantForOriginalTx` parametreyi doğrudan `now` yerine
          // koyup `computeMonthIndex(çapa, at)` çağırıyor; gelecek bir tarih
          // vermek her ödemenin index'ini BİR İLERİ talep ettiriyordu.
          // Doğrusu ödemenin GERÇEKLEŞTİĞİ an: Apple'ın `purchaseDate`i, yoksa şimdi.
          const odemeAni = transactionInfo.purchaseDate
            ? new Date(Number(transactionInfo.purchaseDate))
            : new Date();
          await applyMonthlyGrantForOriginalTx(
            originalTransactionId,
            odemeAni,
            {
              // Apple yenileme tutarını BU olayda gönderiyor; katalog tahmini
              // yerine ÖLÇÜLEN tutar deftere geçer.
              priceMilliunits: transactionInfo.price,
              priceCurrency: transactionInfo.currency,
            },
            // #533 — paket yenilemenin KENDİ işlemine bağlanır.
            transactionInfo.transactionId,
          );
        }
        break;

      // ---- Auto-renew toggle ----
      case NotificationTypeV2.DID_CHANGE_RENEWAL_STATUS:
      case NotificationTypeV2.DID_CHANGE_RENEWAL_PREF: {
        const signedRenewalInfo = decodedPayload.data?.signedRenewalInfo;
        if (!signedRenewalInfo) {
          logger.warn('[apple-webhook] renewal info yok', {
            notificationType: decodedPayload.notificationType,
          });
          break;
        }
        const renewalInfo = await verifyAndDecodeRenewalInfo(signedRenewalInfo);
        const isAutoRenewOn = renewalInfo.autoRenewStatus === AutoRenewStatus.ON;
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewOn);
        break;
      }

      // ---- 🔴 BILLING GRACE PERIOD — ÖDEYEN ABONE ERKEN DÜŞÜRÜLMEZ ----
      //
      // 2026-08-17'de yakalandı: The Reader ASC'de "Turn On Billing Grace
      // Period" diyaloğunu açtı ve diyaloğun kendi cümlesi şunu şart koşuyor:
      //   *"As the developer, you'll be required to ... provide paid services
      //    to subscribers during this grace period."*
      //
      // Bu blok `DID_FAIL_TO_RENEW`i `EXPIRED` ile AYNI DALDA tutuyordu ve
      // `subtype`ı hiç okumuyordu. Grace KAPALIYKEN bu DOĞRUYDU (grace diye
      // bir şey yoktu). Ama grace AÇILDIĞI AN aynı kod, Apple'ın grace'i
      // BAŞLATTIĞI bildirimde aboneyi ANINDA düşürürdü:
      //   · özelliğin tüm faydası sıfırlanır (abone yine erişimini kaybeder),
      //   · ve Apple'ın yukarıdaki şartı İHLAL edilir.
      // Yani ASC'de düğmeye basmak, bu düzeltme olmadan işe yaramazdı —
      // "açtım ama hiçbir şey değişmedi" sınıfının bir örneği daha olurdu.
      //
      // APPLE'IN SEMANTİĞİ (kütüphane sabitleriyle, tahminle değil):
      //   `DID_FAIL_TO_RENEW` + subtype `GRACE_PERIOD` → grace BAŞLADI,
      //       abone ERİŞİMİNİ KORUR; Apple 16 güne kadar yeniden dener.
      //   `DID_FAIL_TO_RENEW` (subtype YOK)            → grace yok, biter.
      //   `GRACE_PERIOD_EXPIRED`                       → grace kurtarmadı, biter.
      //   `EXPIRED`                                    → biter.
      case NotificationTypeV2.DID_FAIL_TO_RENEW:
        if (decodedPayload.subtype === Subtype.GRACE_PERIOD) {
          // DURUM DEĞİŞMEZ. Abonelik ACTIVE kalır ve `expiresAt`e
          // DOKUNULMAZ — Apple bu aşamada yeni bir bitiş tarihi vaat etmez;
          // yazmak, kurtarma olursa yanlış tarihi çivilemek olurdu.
          logger.info('[apple-webhook] billing grace period BAŞLADI — erişim korunuyor', {
            originalTransactionId,
            subtype: decodedPayload.subtype,
          });
          // 🔴 PK-ekonomi-05 — GRACE'İN KANITI YAZILIR (2026-09-07).
          //
          // `status` bilerek ACTIVE bırakılıyor (yukarıdaki karar) ve
          // `expiresAt`e dokunulmuyor ⇒ dışarıdan bakan hiç kimse bu satırın
          // grace'te olduğunu ANLAYAMIYORDU. Sonuç: `/subscriptions/active`
          // yüklemi `expiresAt > now` istediği için NULL dönüyor ve ödeyen
          // oyuncu uygulamada "aboneliğin yok" görüyordu — üstelik rol kapısı
          // ona hakkını vermeye devam ederken. İki defter, iki gerçek.
          //
          // ⚠ Bu kolon olmadan grace ÇIKARILAMAZ: "expiresAt geçmiş + ACTIVE"
          // deseni, DÜŞEN BİR WEBHOOK'un sonsuza dek ACTIVE bıraktığı satırla
          // birebir aynı görünür (`subscription.predicate.ts` bunu prod
          // ölçümüyle yazıyor). Çoktan bitmiş oyuncuya "Apple yeniden deniyor"
          // demek sessiz kalmaktan KÖTÜDÜR. Grace çıkarılmaz, KANITLANIR.
          await prisma.userSubscription
            .update({
              where: { originalTransactionId },
              data: { graceStartedAt: new Date() },
            })
            .catch(e =>
              // Satır yoksa haber yine gitsin; grace işareti bir yan defterdir,
              // bildirimi düşürmemeli.
              logger.warn('subscription.grace.mark_failed', {
                originalTransactionId,
                error: e instanceof Error ? e.message : String(e),
              }),
            );
          // 20.9 — oyuncunun DÜZELTEBİLECEĞİ pencere: haber verilir.
          await bildirBillingDurumu(originalTransactionId, 'subscription_billing_grace');
          break;
        }
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.EXPIRED,
          newExpiresAt,
        );
        break;

      // ---- Pasif duruma geçiş ----
      case NotificationTypeV2.EXPIRED:
      case NotificationTypeV2.GRACE_PERIOD_EXPIRED:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.EXPIRED,
          newExpiresAt,
        );
        // 20.9 — SONUCU da söylenir; ama YALNIZ grace'ten geleni. Normal
        // süre sonu (`EXPIRED`) bir ÖDEME SORUNU değildir ve oyuncuya
        // "ödeme alınamadı" demek YANLIŞ BİLGİ olurdu.
        if (decodedPayload.notificationType === NotificationTypeV2.GRACE_PERIOD_EXPIRED) {
          await bildirBillingDurumu(originalTransactionId, 'subscription_billing_grace_ended');
        }
        break;

      // ---- İptal / iade ----
      case NotificationTypeV2.REVOKE:
      case NotificationTypeV2.REFUND:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.CANCELED,
          new Date(),
        );
        // BUG-AVI 1 (2026-08-09) — CONSUMABLE İADE KÖPRÜSÜ: bu bildirim bir
        // TOPUP/ITEM/PACK iadesiyse yukarıdaki satır no-op'tu (abonelik
        // satırı yok) ve para iade edilip Gold/item CEPTE kalıyordu; grace/
        // suspend iade-borcu makinesi hiç ateşlenmiyordu. Google RTDN ile
        // aynı boğaz (processRefund) — Purchase yoksa köprü sessiz null
        // (bildirim aboneliğe aittir, üst satır işledi).
        //
        // ═══ 🔴 SÖZLEŞME TERS YAZILMIŞTI (2026-08-19) ════════════════════
        // Eski yorum: *"Hata non-fatal: webhook 200 dönmeli ki Apple sağlıklı
        // retry etsin."* — TAM TERSİ. Apple ASSN v2'de **2xx = ONAY**;
        // bildirim BİR DAHA GÖNDERİLMEZ. Retry, 2xx OLMAYAN yanıtta olur.
        //
        // Ve doğrusu AYNI DEPODA zaten yazılı: `v3-apple/apple.controller.ts`
        //   *"Apple ASSN v2 2xx OLMAYAN yanıtta bildirimi TEKRAR GÖNDERİR.
        //     5xx dönmek, kalıcı sessiz kaybı otomatik telafiye çevirir."*
        // Aynı sözleşme bir dosyada doğru, burada tersti.
        //
        // Bedeli somut: `processRefund` gerçek hâllerde FIRLATIR — pack
        // kataloğundan düşmüşse 409 ('Pack definition missing'), memoryCore
        // yoksa 404. O anda hata yutuluyor, handler `{success:true}` dönüyor,
        // controller 200 basıyordu → **para oyuncuya iade edilmiş, Gold ve
        // item'lar oyuncuda kalmış, `Purchase.status` hâlâ COMPLETED.**
        // Sessiz ve KALICI: Apple bir daha sormaz.
        //
        // Artık fırlatıyoruz → `next(error)` → 2xx olmayan yanıt → Apple
        // otomatik yeniden dener. Geçici hatalar (DB/bağlantı) kendiliğinden
        // telafi olur.
        //
        // ⚠ DÜRÜST SINIR: kalıcı hatada (pack kataloğdan silinmiş) retry'ler
        // tükenir ve Apple pes eder. O hâlde log ELDE KALAN TEK İZDİR — bu
        // yüzden ayırt edici bir ad taşıyor ve "elle iade gerekir" diyor.
        try {
          await processAppleRefund(originalTransactionId, transactionInfo.transactionId);
        } catch (error) {
          const mesaj = String((error as Error)?.message ?? error);
          const kalici = mesaj.includes('Pack definition missing');
          logger.error('[apple-webhook] refund.bridge.failed', {
            originalTransactionId,
            transactionId: transactionInfo.transactionId,
            error: mesaj,
            kalici,
            sonuc: kalici
              ? 'ELLE İADE GEREKİR — Apple retry bunu çözemez, Purchase COMPLETED kalır'
              : 'Apple YENİDEN GÖNDERECEK (2xx olmayan yanıt)',
          });
          throw error;
        }
        break;

      // ---- İade geri alındı → abonelik yeniden aktif ----
      case NotificationTypeV2.REFUND_REVERSED:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.ACTIVE,
          newExpiresAt,
        );
        // 🔴 EKSİK OLAN YARI (2026-08-19). Bu dal YALNIZ abonelik satırını
        // ACTIVE yapıyordu. Bildirim bir TOPUP/ITEM/PACK satın almasına aitse
        // üstteki satır no-op'tur ve içerik HİÇ geri verilmiyordu:
        // `Purchase.status` REFUNDED kalıyor, düşülen `UserItem.quantity` geri
        // yüklenmiyor, `Refund` satırı durduğu için sonraki gerçek iade de
        // 409'a çarpıyordu. Ama REFUND_REVERSED "iade İPTAL edildi" demektir —
        // **para oyuncunun kartından YİNE tahsil edilmiştir.**
        // Yani oyuncu ödemiş ve hiçbir şeyi yok. REFUND dalının aynadaki hâli.
        try {
          await reverseAppleRefund(originalTransactionId, transactionInfo.transactionId);
        } catch (error) {
          // Aynı sözleşme: 2xx OLMAYAN yanıt → Apple yeniden gönderir.
          logger.error('[apple-webhook] refund.reversal.failed', {
            originalTransactionId,
            error: String((error as Error)?.message ?? error),
          });
          throw error;
        }
        logger.info('[apple-webhook] refund reversed — subscription reactivated', {
          originalTransactionId,
        });
        break;

      // ---- KALKAN §6-6: Apple "teslim ettin mi" diye soruyor — CEVAPLA ----
      // (İade savunmasının ikinci yarısı: köprü sonucu işler, bu cevap
      // kararı bilgilendirir. Rıza kapısı responder'ın içinde; hata
      // non-fatal — webhook 200 dönmeli.)
      case NotificationTypeV2.CONSUMPTION_REQUEST:
        try {
          const outcome = await respondToConsumptionRequest(
            originalTransactionId,
            transactionInfo.transactionId,
          );
          logger.info('[apple-webhook] consumption request handled', {
            originalTransactionId,
            outcome,
          });
        } catch (error) {
          logger.error('[apple-webhook] consumption responder failed', {
            originalTransactionId,
            error: String((error as Error)?.message ?? error),
          });
        }
        break;

      // ---- State değişikliği yok, log yeterli ----
      case NotificationTypeV2.REFUND_DECLINED:
      case NotificationTypeV2.PRICE_INCREASE:
      case NotificationTypeV2.OFFER_REDEEMED:
      case NotificationTypeV2.ONE_TIME_CHARGE:
      case NotificationTypeV2.EXTERNAL_PURCHASE_TOKEN:
      case NotificationTypeV2.TEST:
        logger.info('[apple-webhook] notification received (no state change)', {
          notificationType: decodedPayload.notificationType,
          subtype: decodedPayload.subtype,
          originalTransactionId,
        });
        break;

      default:
        logger.warn('[apple-webhook] unknown notificationType', {
          notificationType: decodedPayload.notificationType,
          subtype: decodedPayload.subtype,
        });
        break;
    }

    return { success: true };
  } catch (error) {
    if (error instanceof VerificationException) {
      // Signed payload Apple'ın beklediği cert chain / imzaya uymuyor.
      // State değişikliği yok, controller tarafı Apple'a 200 döner (retry olmasın, log yeterli).
      logger.error('[apple-webhook] signedPayload doğrulaması başarısız', {
        status: error.status,
        message: error.message,
      });
      return { success: false, reason: 'verification_failed', status: error.status };
    }
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'WebhookApple');
  }
};

// ---------- GOOGLE WEBHOOK (GERÇEK PLAY API ENTEGRE) ----------

type GooglePubSubBody = {
  message: {
    data: string; // base64
    messageId?: string;
    publishTime?: string;
  };
  subscription?: string;
};

type GoogleSubscriptionNotification = {
  version: string;
  packageName: string;
  eventTimeMillis: string;
  subscriptionNotification?: {
    version: string;
    notificationType: number;
    purchaseToken: string;
    subscriptionId: string;
  };
};

export const processGoogleWebhook = async (body: GooglePubSubBody) => {
  try {
    const dataBuffer = Buffer.from(body.message.data, 'base64');
    const dataJson = JSON.parse(dataBuffer.toString('utf-8')) as GoogleSubscriptionNotification;

    // 🔴 G-4 · PAKET ADI DOĞRULANIR (2026-08-30).
    //
    // `packageName` bu tipte ZATEN vardı ama hiçbir yerde okunmuyordu: geçerli
    // bir token taşıyan bir çağıran, BAŞKA bir uygulamanın paketine ait bir
    // bildirim gönderebilirdi ve sunucu onu kendi aboneliklerimiz sanardı.
    // Token tek savunmayken bu, derinlemesine savunmanın eksik katmanıydı.
    //
    // ⚠ Beklenen değer UYDURULMADI: `google.adapter.ts`in Play API çağrılarında
    // kullandığı AYNI sabit okunuyor (`GOOGLE_PACKAGE_NAME`). İkinci bir kopya
    // yazmak, bir gün ayrışacak iki gerçek üretirdi.
    if (dataJson.packageName && dataJson.packageName !== GOOGLE_PACKAGE_NAME) {
      logger.error('google.webhook.package_mismatch', {
        beklenen: GOOGLE_PACKAGE_NAME,
        gelen: dataJson.packageName,
      });
      return;
    }

    const { subscriptionNotification } = dataJson;
    if (!subscriptionNotification) return;

    const { notificationType, purchaseToken, subscriptionId } = subscriptionNotification;

    const subDetails = await storeProviderService.getSubscriptionDetails(
      PaymentProvider.GOOGLE,
      purchaseToken,
      subscriptionId,
    );

    if (!subDetails) {
      return;
    }

    const originalTransactionId = subDetails.orderId || purchaseToken;
    const newExpiresAt = new Date(subDetails.expiryTimeMillis);
    const isAutoRenewing = subDetails.autoRenewing;

    switch (notificationType) {
      case 2:
      case 4:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.ACTIVE,
          newExpiresAt,
        );
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
        break;

      case 3:
        await updateAutoRenewStatus(originalTransactionId, false);
        break;

      case 5:
      case 6:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.PAST_DUE,
          newExpiresAt,
        );
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
        break;

      case 12:
      case 13:
        await updateSubscriptionStatus(
          originalTransactionId,
          SubscriptionStatus.EXPIRED,
          newExpiresAt,
        );
        await updateAutoRenewStatus(originalTransactionId, isAutoRenewing);
        break;

      default:
        break;
    }

    return { success: true };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'WebhookGoogle');
  }
};

// BUG-AVI / KALKAN §6-8 (2026-08-09) — createOrUpdateSubscription SÖKÜLDÜ:
// çağıranı yoktu ve `storeProductId: string`'i doğrudan create'e yazıyordu —
// bugün P2003'e sebep olan alanın ta kendisi (H3'ün uyuyan kopyası). Uyuyan
// tehlikeli kod, korunan bilgi değildir; ihtiyaç doğarsa doğru desen
// subscription-purchase.service'in ÇÖZÜMLEMELİ yazımıdır (id→apple/google
// → kaydın UUID'si).

/**
 * 🔴 20.9 (2026-09-07) — BILLING PENCERESİ OYUNCUYA SÖYLENİR.
 *
 * ═══ ÖLÇÜLEN KUSUR ═══════════════════════════════════════════════════════
 * Grace dalı DOĞRU işleniyordu (erişim korunur, `expiresAt`e dokunulmaz) ama
 * bu dosyada `sendNotificationEvent` **0 isabetti** ve grace/billing için
 * ŞABLON DA YOKTU. Yani Apple kartı çekemiyor, oyuncunun düzeltmek için
 * 16 güne kadar penceresi var — ve oyuncu bunu HİÇ duymuyor. 16. günde
 * erişim sessizce kayboluyor: sessiz kayıp + önlenebilir (gönülsüz) churn.
 *
 * ⚠ BİLDİRİM ASIL AKIŞI DÜŞÜREMEZ. Apple ASSN v2'de **2xx = ONAY** ve
 * bildirim BİR DAHA GÖNDERİLMEZ; buradan fırlatmak, abonelik durumunu doğru
 * yazmış bir webhook'u başarısız göstermek olurdu. Bu yüzden hata YUTULMAZ
 * ama SAYILIR: `logger.error` ile ayrı bir olay olarak basılır
 * ([[feedback_nonfatal_sayilmali]] — "düşerse devam" dalı görünür kalmalı).
 */
async function bildirBillingDurumu(
  originalTransactionId: string,
  templateKey: 'subscription_billing_grace' | 'subscription_billing_grace_ended',
): Promise<void> {
  try {
    const sub = await prisma.userSubscription.findUnique({
      where: { originalTransactionId },
      select: { userId: true },
    });
    if (!sub) {
      // Abonelik satırı yoksa haber verilecek kimse yoktur — ama bu da
      // sessiz geçmez: bildirim gelmiş, karşılığı bulunamamıştır.
      logger.warn('subscription.billing.notify_no_row', { originalTransactionId, templateKey });
      return;
    }
    await sendNotificationEvent({
      userId: sub.userId,
      topic: NotificationTopic.SYSTEM,
      templateKey,
      data: {},
    });
  } catch (err) {
    logger.error('subscription.billing.notify_failed', {
      originalTransactionId,
      templateKey,
      err: String(err),
    });
  }
}

async function updateSubscriptionStatus(
  originalTransactionId: string,
  status: SubscriptionStatus,
  /**
   * 🔴 `Date | null` — VE `null` "ŞİMDİ" DEMEK DEĞİL, "BİLİNMİYOR" DEMEK.
   *
   * Apple bir bildirimde `expiresDate` göndermeyebilir (en olası kapı
   * `RENEWAL_EXTENDED`). Eski imza `Date` istiyordu ve çağıran `new Date()`
   * uyduruyordu ⇒ *"abonelik AKTİF"* diyen bir bildirim, ödeyen oyuncunun
   * aboneliğini **o saniye bitiriyordu**.
   *
   * ⇒ `null` geldiğinde MEVCUT bitişe DOKUNULMAZ. Var olan bir hakkı
   * bilinmeyen bir veriyle kısaltmak, bu deponun kayıtlı en pahalı kusur
   * sınıfıdır: sessiz kayıp.
   *
   * ⚠ YARATMA dalında `null` gelirse abonelik satırı DOĞMAZ — çünkü bir
   * aboneliği bitişi bilinmeden yaratmak, uydurma bir tarih yazmakla aynı
   * şeydir. Apple bildirimi yeniden gönderir.
   */
  expiresAt: Date | null,
) {
  // Önce mevcut aboneliği bul
  // ⚠ `let`: yaratma dalı bu değişkeni YENİDEN ATIYOR ve ortak güncelleme
  // yoluna düşüyor (aşağıya bak) — iki dal ayrı kod yürütmüyor.
  let subscription = await prisma.userSubscription.findUnique({
    where: { originalTransactionId },
    include: {
      subscriptionPlan: true,
    },
  });

  // Eğer abonelik yoksa, Purchase'tan userId'yi bul ve yeni abonelik oluştur
  if (!subscription) {
    // ═══ 🔴 #534 A · SİLİNEN HESABIN ARŞİVİ BAYAT KALMAZ ═══════════════════
    //
    // Canlı satır yoksa abonelik silinen bir hesabın arşivinde olabilir
    // (#382). İade / iptal / bitiş bildirimi burada hiçbir şey yazmıyordu:
    // arşiv ACTIVE kalıyor, aynı mağaza işlemini sunan yeni hesap aboneliği
    // CANLI ve rolüyle geri kuruyordu (izole DB'de ölçüldü: silme → iade →
    // yeni hesap ⇒ ACTIVE, dönem sonu cron aylık paketi). Kural: sonlandıran
    // bildirim, satır yaşasaydı ona ne yazacaksa arşive de onu yazar.
    if (status === SubscriptionStatus.CANCELED || status === SubscriptionStatus.EXPIRED) {
      await arsiviSonlandir(prisma, originalTransactionId, status, expiresAt);
    }
    // Purchase'tan userId'yi bul
    const purchase = await prisma.purchase.findFirst({
      where: {
        originalTransactionId: originalTransactionId,
        type: 'ITEM', // Subscription bir ITEM olarak satın alınmış olabilir
      },
      include: {
        caravanItem: {
          include: {
            storeProduct: {
              include: {
                subscriptionPlans: true,
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!purchase || !purchase.caravanItem?.storeProduct) {
      logger.warn('subscription.update.noPurchase', { originalTransactionId });
      return null;
    }

    const storeProduct = purchase.caravanItem.storeProduct;
    if (storeProduct.subscriptionPlans.length === 0) {
      logger.warn('subscription.update.noPlan', { storeProductId: storeProduct.id });
      return null;
    }

    const subscriptionPlan = storeProduct.subscriptionPlans[0];
    const userId = purchase.userId;

    // ⚠ Bitiş bilinmeden abonelik YARATILMAZ — uydurma bir tarih yazmak,
    // uydurma bir hak yazmaktır. Apple bildirimi yeniden gönderir.
    if (!expiresAt) {
      logger.warn('subscription.create.expiresAt_yok', { originalTransactionId, status });
      return null;
    }

    // ═══ 🔴 O-3 · YARATMA ARTIK ATOMİK SAHİPLENME (2026-08-29) ═══════════
    //
    // ESKİ HÂL OKU-SONRA-YAZ İDİ: `findUnique` → (yok) → `create`. Aynı
    // `originalTransactionId` için iki webhook eşzamanlı gelirse İKİSİ de
    // `null` görüyor, ikinci `create` `originalTransactionId @unique` üzerinde
    // **P2002** ile patlıyordu. Apple bir hata gördüğünde AYNI bildirimi
    // yeniden gönderir — ve her denemede aynı hatayı alır. SONSUZ RETRY.
    //
    // ⚠ Desen O-2 ile AYNI ve bu bilinçli: `createMany({ skipDuplicates })`
    // → `ON CONFLICT DO NOTHING`. Tek sözlük, iki farklı çözüm değil.
    const sahiplenme = await prisma.userSubscription.createMany({
      data: [
        {
          userId,
          subscriptionPlanId: subscriptionPlan.id,
          storeProductId: storeProduct.id,
          originalTransactionId,
          latestTransactionId: originalTransactionId,
          platform: purchase.provider,
          status,
          startsAt: new Date(),
          expiresAt,
          isAutoRenewing: true,
        },
      ],
      skipDuplicates: true,
    });

    logger.info(
      sahiplenme.count === 1
        ? 'subscription.created.fromWebhook'
        : 'subscription.createRace.fromWebhook',
      { userId, originalTransactionId, status },
    );

    // ═══ 🔴 VE İKİNCİ AÇIK: YARATILAN ABONELİK ROL ALMIYORDU ═════════════
    //
    // Eski kod burada `return newSubscription` diyordu — yani webhook'la
    // DOĞAN bir abonelik `roleToAssignId`i HİÇ atamıyordu. Rol ancak bir
    // SONRAKİ webhook (satır bulunduğunda) geldiğinde veriliyordu; arada
    // oyuncu ödediği hâlde rolsüz kalıyordu. Bu rapor kaleminde yazılı
    // DEĞİLDİ; kod okunurken çıktı ve gizlenmiyor.
    //
    // ⇒ İki dal BİRLEŞTİRİLDİ: yaratma artık `return` etmiyor, aşağıdaki
    //   ORTAK güncelleme + rol yoluna düşüyor. Tek yol = ayrışamaz yol
    //   ([[feedback_muhur_kapsami_tiptir]]).
    subscription = await prisma.userSubscription.findUnique({
      where: { originalTransactionId },
      include: { subscriptionPlan: true },
    });
    if (!subscription) {
      logger.error('subscription.claim.lost', { originalTransactionId, userId });
      return null;
    }
  }

  // Aboneliği güncelle ve rol yönetimini yap
  const roleToAssignId = subscription.subscriptionPlan.roleToAssignId;
  const userId = subscription.userId;

  await prisma.$transaction(async tx => {
    // Status güncelle
    await tx.userSubscription.update({
      where: { id: subscription.id },
      data: {
        status,
        // ⚠ `expiresAt` YOKSA ALANA HİÇ DOKUNULMAZ — `undefined` Prisma'da
        // "bu kolonu yazma" demektir, `null` ise "boşalt". Aradaki fark bir
        // oyuncunun hakkıdır: bilinmeyen bir tarih, var olan bitişi
        // kısaltamaz.
        ...(expiresAt ? { expiresAt } : {}),
        // 🔴 GRACE BİTTİ Mİ — PK-ekonomi-05 (2026-09-07).
        // ACTIVE  → ödeme KURTARILDI (DID_RENEW), grace bitti.
        // EXPIRED/CANCELED → grace kurtarmadı ya da hak sona erdi.
        // PAST_DUE → hâlâ borçlu; işaret KALIR (dokunulmaz, `undefined`).
        // ⚠ Temizlemeyi unutmak, kurtulmuş bir oyuncuya sonsuza dek "ödemen
        // alınamadı" demek olurdu — düzeltilen kusurun aynadaki hâli.
        ...(status === SubscriptionStatus.ACTIVE ||
        status === SubscriptionStatus.EXPIRED ||
        status === SubscriptionStatus.CANCELED
          ? { graceStartedAt: null }
          : {}),
        isAutoRenewing: subscription.isAutoRenewing,
      },
    });

    // Rol yönetimi
    if (roleToAssignId) {
      if (status === SubscriptionStatus.ACTIVE) {
        // Aktif abonelik - rolü ata
        // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
        await tx.userRole.createMany({ data: { userId, roleId: roleToAssignId }, skipDuplicates: true });

        logger.info('subscription.role.assigned', {
          userId,
          roleId: roleToAssignId,
          reason: 'webhook_active',
        });
      } else if (status === SubscriptionStatus.EXPIRED || status === SubscriptionStatus.CANCELED) {
        // Expired veya Canceled — GÜVENLİ söküm (§6-10: temel USER rolü
        // aboneliğin malı değildir; başka canlı abonelik veriyorsa da kalır).
        await removeSubscriptionRoleSafely(tx, userId, roleToAssignId, {
          excludeSubscriptionId: subscription.id,
          reason: `webhook_${status.toLowerCase()}`,
        });
      }
      // PAST_DUE durumunda rol kalır (grace period)
    }
  });
}

async function updateAutoRenewStatus(originalTransactionId: string, isAutoRenewing: boolean) {
  await prisma.userSubscription.updateMany({
    where: { originalTransactionId },
    data: { isAutoRenewing },
  });
}

// ---------- USER SUBSCRIPTION QUERIES ----------

/**
 * Kullanıcının aktif aboneliğini getirir.
 * Aktif abonelik: status = ACTIVE ve (expiresAt null veya expiresAt > now)
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 🔴 SIRALAMA ÖLÇÜTÜ: "EN YENİ" DEĞİL, "EN YÜKSEK TIER" (T0-3, 2026-08-17)
 *
 * Burası ÇOKLU aktif aboneliği tek bir satıra indiriyor ve bu indirgeme
 * eskiden `createdAt: 'desc'` ile yapılıyordu — yani **en son alınan**
 * abonelik kazanıyordu, en çok ödenen değil.
 *
 * Çoklu aktif abonelik bir kenar durum DEĞİL, tasarımın sonucu: kurucu
 * hediyesi **ömür boyu Basic** veriyor (`early-user-reward.service.ts`,
 * 10.000 slot). Yani ücretli bir tier alan HER kurucuda iki aktif abonelik
 * olur. Prod ölçümü (2026-08-17): 14 aktif abonelik / 13 kullanıcı, biri
 * çift (Ultimate tier 4 + ömür boyu Basic tier 1) — ve kod DOĞRU cevabı
 * yalnızca TESADÜFEN veriyordu, çünkü ücretli olan sonra oluşmuştu.
 *
 * Tesadüfün bozulduğu gerçek senaryo: downgrade/crossgrade. Ultimate'tan
 * Basic'e geçen oyuncunun Ultimate'ı dönem sonuna kadar AKTİF kalır; eski
 * sıralamada uygulama ona "Basic" derdi — ödediğinin altı. Ve
 * `requireSubscription({ minTierLevel })` bir rotaya bağlandığı gün
 * (bugün hiçbir rotada kullanılmıyor) o oyuncu ÖDEDİĞİ özellikten
 * reddedilirdi.
 *
 * Kardeş fonksiyon `mission.progress.service.syncPaidTier` aynı soruyu
 * ZATEN `max(tierLevel)` ile cevaplıyor (N-16). Çivilenen invaryant
 * `paid-tier-sync.test.ts`teki ile aynıdır: **iki fonksiyon "bu oyuncunun
 * aboneliği nedir" sorusuna farklı cevap veremez.**
 */
export async function getUserActiveSubscription(userId: string) {
  try {
    const now = new Date();
    const subscription = await prisma.userSubscription.findFirst({
      // TEK YÜKLEM (2026-08-17) — dört kopya tek kaynağa bağlandı.
      where: kullanicininAktifAboneligiWhere(userId, now),
      include: {
        subscriptionPlan: {
          include: {
            roleToAssign: true,
          },
        },
      },
      orderBy: [
        { subscriptionPlan: { tierLevel: 'desc' } }, // ÖNCE: en çok ödenen kazanır
        { createdAt: 'desc' }, // eşit tier'da: en yeni
      ],
    });

    return subscription;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserSubscription');
  }
}

/**
 * 🔴 OYUNCUYA GÖSTERİLECEK ABONELİK HÂLİ — üç değer (PK-ekonomi-05, 2026-09-07).
 *
 * `getUserActiveSubscription` bir YETKİ sorusudur ve grace'te NULL döner;
 * uygulama bunu *"aboneliğin yok"* diye çizerdi. Oysa oyuncu ödemiş, hakkı
 * sürüyor (rol kapısı veriyor) ve yalnız kartı düşmüş. Ona bunu SÖYLEMEK
 * geri kazanılabilir gelirdir; söylememek sessiz kayıptır.
 *
 * ⚠ `data` alanı ESKİ İSTEMCİLER İÇİN BOZULMAZ: grace'te artık dolu döner,
 * yani eski uygulama "aboneliği var" çizer — bu DOĞRUDUR (hakkı sürüyor).
 * Yeni istemci `state`i okuyup grace şeridini gösterir. İki istemci de
 * yanlış bir şey görmez.
 */
export async function getSubscriptionView(userId: string) {
  const now = new Date();
  const aktif = await getUserActiveSubscription(userId);
  if (aktif) return { state: 'active' as AbonelikGoruntusu, subscription: aktif };

  const grace = await prisma.userSubscription.findFirst({
    where: graceGoruntusuWhere(userId, now),
    include: { subscriptionPlan: { include: { roleToAssign: true } } },
    orderBy: [{ subscriptionPlan: { tierLevel: 'desc' } }, { createdAt: 'desc' }],
  });
  if (grace) return { state: 'inGrace' as AbonelikGoruntusu, subscription: grace };

  return { state: 'none' as AbonelikGoruntusu, subscription: null };
}

/**
 * Kullanıcının aktif aboneliği var mı kontrol eder.
 */
export async function hasActiveSubscription(userId: string): Promise<boolean> {
  const subscription = await getUserActiveSubscription(userId);
  return subscription !== null;
}

/**
 * Kullanıcının tüm aboneliklerini getirir.
 */
export async function getUserSubscriptions(userId: string) {
  try {
    const subscriptions = await prisma.userSubscription.findMany({
      where: { userId },
      include: {
        subscriptionPlan: {
          include: {
            roleToAssign: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return subscriptions;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserSubscription');
  }
}
