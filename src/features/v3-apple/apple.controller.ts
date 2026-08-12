import { Request, Response, NextFunction } from 'express';
import logger from '../../core/config/logger';
import { processAppleWebhook } from '../subscription/subscription.service';

/**
 * Apple StoreKit v2 Server-to-Server notification webhook.
 * Receives JWS signed transaction payloads from Apple.
 *
 * Apple sends: { signedPayload: "<JWS>" }
 * The existing processAppleWebhook already decodes the JWS,
 * extracts notificationType + transactionInfo, and updates subscriptions.
 */
export const webhookV2 = async (req: Request, res: Response, _next: NextFunction) => {
  try {
    const { signedPayload } = req.body;

    if (!signedPayload) {
      logger.warn('[Apple-v3] webhook received without signedPayload');
      return res.sendStatus(200);
    }

    logger.info('[Apple-v3] webhook received', {
      payloadLength: signedPayload.length,
    });

    // Decode JWS and process subscription event
    const result = await processAppleWebhook({ signedPayload });

    logger.info('[Apple-v3] webhook processed', { result });

    return res.sendStatus(200);
  } catch (error) {
    // SESSİZ KAYIP KAPATILDI (2026-08-12).
    //
    // Eski hâl HER hatada 200 dönüyordu ("prevent retries"). Ama servis
    // katmanı ayrımı ZATEN DOĞRU YAPIYOR:
    //   • imza/alan hatası → THROW ETMEZ, `{ success:false }` döner
    //     (tekrar denenecek bir şey yok — 200 doğru)
    //   • işleme hatası (DB/transaction) → THROW EDER
    // Controller ikisini 200'e düzleyince o ayrım yok oluyordu.
    //
    // Bedeli somut: `DID_RENEW`, `expiresAt`i ileri taşıyan TEK olaydır
    // (`subscription.service.ts:87-94`). Yenileme sırasında geçici bir DB
    // hatası olursa satır eski tarihte kalır; aylık telafi cron'u da o
    // aboneliği ATLAR (`subscription-monthly-grant.job.ts:63-66`:
    // `expiresAt < now` → skip). Sonuç: Apple parayı aldı, oyuncu süresi
    // dolmuş görünüyor ve bunu kimse fark etmiyor — bir sonraki ayın
    // bildirimine kadar.
    //
    // Apple ASSN v2 2xx OLMAYAN yanıtta bildirimi TEKRAR GÖNDERİR. 5xx
    // dönmek, kalıcı sessiz kaybı otomatik telafiye çevirir.
    logger.error('[Apple-v3] webhook processing failed — Apple retry bekleniyor', error);
    return res.sendStatus(500);
  }
};
