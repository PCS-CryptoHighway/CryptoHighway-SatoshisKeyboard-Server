import { Request, Response, NextFunction } from 'express';
import * as refundService from './refund.service';
import { validate } from '../../utils/validate';
import { processRefundCommandSchema, listRefundsQuerySchema } from './refund.schema';
import logger from '../../core/config/logger';
import { sabitZamanliEsit } from '../../core/http/sabit-zamanli-esit';

/**
 * Manuel refund işlemi (Admin only)
 */
export const processRefund = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const command = validate(processRefundCommandSchema, req.body);
    const result = await refundService.processRefund(command);

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Refund listesi (Admin only)
 */
export const listRefunds = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = validate(listRefundsQuerySchema, req.query);
    const refunds = await refundService.listRefunds(query);

    res.status(200).json({
      success: true,
      data: refunds,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Tekil refund getir (Admin only)
 */
export const getRefund = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const refund = await refundService.getRefund(id);

    res.status(200).json({
      success: true,
      data: refund,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Google Play RTDN Webhook Handler
 *
 * Bu endpoint Cloud Pub/Sub push subscription tarafından çağrılır.
 * Pub/Sub mesajları base64 encoded gelir.
 */
export const handleGoogleWebhook = async (req: Request, res: Response, next: NextFunction) => {
  try {
    // GÜVENLİK (audit HIGH): Pub/Sub push kaynak doğrulaması YOKTU → endpoint'i bilen biri
    // sahte RTDN gövdesiyle iade tetikleyebilirdi. Shared-secret ile gate (Pub/Sub push
    // URL'sine ?token=<GOOGLE_PUBSUB_SECRET> eklenir). FAIL-CLOSED: secret yoksa/eşleşmezse
    // işlenmez (200 ack ile retry önlenir). iOS-only launch'ta Android yoksa zaten no-op.
    //
    // #173 — abonelik ucunun G-4 düzeltmesi (`subscription.controller.ts`) buraya da:
    // (a) iki sebep AYRI ADLA loglanır (yapılandırma eksiği ≠ reddedilen çağıran);
    // (b) karşılaştırma sabit-zamanlı; (c) sır ÖNCE başlıktan okunur (query sırrı
    // access-log'a düşer). Query desteği KALDIRILMADI — canlı Pub/Sub push URL'si
    // koparılmaz; geçiş READER_RUNBOOK › Android açılışı.
    const expectedToken = process.env.GOOGLE_PUBSUB_SECRET;
    const providedToken = req.get('x-pubsub-token') || (req.query.token as string) || '';
    if (!expectedToken) {
      logger.error('refund.webhook.secret_unset', {
        not: 'GOOGLE_PUBSUB_SECRET tanımlı değil — TÜM Google iade bildirimleri işlenmeden ACK ediliyor',
      });
      return res.status(200).send('OK');
    }
    if (!sabitZamanliEsit(providedToken, expectedToken)) {
      logger.warn('refund.webhook.token_mismatch', {
        // ⚠ Ne beklenen ne verilen sır loglanır — yalnız ŞEKİL.
        verilenUzunluk: providedToken.length,
        kaynak: req.get('x-pubsub-token') ? 'header' : req.query.token ? 'query' : 'yok',
      });
      return res.status(200).send('OK');
    }
    // Pub/Sub message format
    const message = req.body?.message;

    if (!message?.data) {
      logger.warn('refund.webhook.no_data', { body: req.body });
      return res.status(200).send('OK - No data'); // Pub/Sub'a 200 dön, retry'ı önle
    }

    // 🔴 AYRIŞTIRMA KENDİ KAPISINDA — bu hata KALICIDIR (2026-08-29, §K-7).
    //
    // Bozuk/ayrıştırılamayan bir mesaj yeniden denendiğinde de ayrıştırılamaz.
    // Ona 5xx dönmek Pub/Sub'ı sonsuz bir zehirli-mesaj döngüsüne sokar.
    // ⇒ 200 (ACK) + GÜRÜLTÜLÜ log. Sessizce yutmak DEĞİL — sebebi yazılır.
    let notification: Record<string, any>;
    try {
      const decodedData = Buffer.from(message.data, 'base64').toString('utf-8');
      notification = JSON.parse(decodedData);
    } catch (error) {
      logger.error('refund.webhook.unparseable', {
        error: String((error as Error)?.message ?? error),
        messageId: message.messageId,
      });
      return res.status(200).send('OK - Unparseable');
    }

    logger.info('refund.webhook.received', {
      notification,
      messageId: message.messageId,
      publishTime: message.publishTime,
    });

    // Handle different notification types
    if (notification.oneTimeProductNotification) {
      const { purchaseToken, sku, notificationType } = notification.oneTimeProductNotification;

      // Type 2 = ONE_TIME_PRODUCT_CANCELED (Voided purchase)
      if (notificationType === 2) {
        logger.info('refund.webhook.voided_purchase', { purchaseToken, sku, notificationType });

        const orderId = notification.orderId || '';

        await refundService.processGoogleRefund(purchaseToken, sku, orderId, notificationType);
      }
    }

    if (notification.subscriptionNotification) {
      const { purchaseToken, subscriptionId, notificationType } =
        notification.subscriptionNotification;

      // Type 12 = SUBSCRIPTION_REVOKED (Refund)
      if (notificationType === 12) {
        logger.info('refund.webhook.subscription_revoked', {
          purchaseToken,
          subscriptionId,
          notificationType,
        });

        const orderId = notification.orderId || '';

        await refundService.processGoogleRefund(
          purchaseToken,
          subscriptionId,
          orderId,
          notificationType,
        );
      }
    }

    // Voided purchases notification (alternative format)
    if (notification.voidedPurchaseNotification) {
      const { purchaseToken, orderId, productType, refundType } =
        notification.voidedPurchaseNotification;

      logger.info('refund.webhook.voided_notification', {
        purchaseToken,
        orderId,
        productType,
        refundType,
      });

      // FIX (audit): refundType filtresizdi → her void FULL-revoke ediliyordu. Google
      // refundType 2 = REFUND_TYPE_QUANTITY_BASED_PARTIAL_REFUND; processRefund yalnız tam
      // grant-revoke yapar, partial'ı doğru ele alamaz → partial'da over-revoke olurdu. Tam
      // iade (1) + bilinmeyen işlenir; partial (2) atlanır (over-revoke önlenir, full iade kaçmaz).
      if (refundType === 2) {
        logger.warn('refund.webhook.voided_partial_skipped', {
          purchaseToken,
          orderId,
          refundType,
        });
      } else {
        await refundService.processGoogleRefund(
          purchaseToken,
          '', // productId not available in this format
          orderId,
          0, // notificationType not applicable
        );
      }
    }

    // Buraya gelindiyse işleme BAŞARILI — ACK.
    res.status(200).send('OK');
  } catch (error) {
    // 🔴 ESKİDEN BURASI DA 200 DÖNÜYORDU — VE İADE KALICI OLARAK KAYBOLUYORDU.
    //
    // Pub/Sub 200'ü ACK sayar ve mesajı BİR DAHA GÖNDERMEZ.
    // `processGoogleRefund` bir DB hatası ya da 409 attığında iade sessizce
    // düşüyordu: oyuncunun parası iade edilmiş, grant'i geri alınmamış olurdu
    // ve hiçbir yerde iz kalmazdı.
    //
    // ⚠ AYRIM ÖNEMLİ: ayrıştırma hatası YUKARIDA 200 ile kapatılır (kalıcı,
    // yeniden denemek fayda etmez). Buraya YALNIZ işleme hataları düşer ve
    // onlar GEÇİCİDİR ⇒ 5xx dön ki Pub/Sub yeniden göndersin.
    //
    // 🪞 Emsal aynı depoda: Apple tarafı (`subscription.service`) bu sınıf
    // için "2xx olmayan dön ki retry olsun" diye YAZILI — bu dosya tersini
    // yapıyordu ([[feedback_muhur_kapsami_tiptir]]).
    logger.error('refund.webhook.processing_failed', {
      error: String((error as Error)?.message ?? error),
      messageId: req.body?.message?.messageId,
    });
    res.status(503).send('RETRY - processing failed');
  }
};
