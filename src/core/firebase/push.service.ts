import logger from '../config/logger';
import admin from '../../core/config/firebase';

type BatchSendResponseItem = {
  success: boolean;
  messageId?: string;
  error?: {
    code?: string;
    message?: string;
  };
};

export type FcmMessage = {
  token: string;
  title: string;
  body: string;
  data?: { [key: string]: string };
};

export type FcmResponse = {
  success: boolean;
  messageId?: string;
  error?: { code: string; message: string };
};

// ⚠ Buradaki `// TODO: Implement real Firebase Admin SDK sendEach method`
// satırı 2026-09-07'de SİLİNDİ: BAYATTI. Gövde zaten
// `admin.messaging().sendEach(fcmMessages)` çağırıyor — yorum, kodun
// yapmadığını söylüyordu. Kodun yapmadığını söyleyen bir yorum bir yalandır
// ve okuyanı yanlış yere gönderir ([[feedback_yorum_kodu_taklit_eder]]).
export const sendPushNotificationBatch = async (messages: FcmMessage[]): Promise<FcmResponse[]> => {
  if (messages.length === 0) {
    return [];
  }

  // 🛡️ DEV modunda gerçek bildirim gönderme
  if (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') {
    logger.warn(
      `[FirebasePushService] DEV MODE - Skipping ${messages.length} push notifications (not sent to real users)`,
    );
    return messages.map(() => ({
      success: true,
      messageId: 'DEV_MODE_MOCK',
    }));
  }

  const fcmMessages = messages.map(msg => ({
    token: msg.token,
    notification: {
      title: msg.title,
      body: msg.body,
    },
    data: msg.data || {},
  }));

  try {
    logger.info(`[FirebasePushService] Sending ${messages.length} messages via FCM...`);
    const batchResponse = await admin.messaging().sendEach(fcmMessages);
    const results: FcmResponse[] = batchResponse.responses.map((resp: BatchSendResponseItem) => {
      if (resp.success) {
        return {
          success: true,
          messageId: resp.messageId,
        };
      } else {
        return {
          success: false,
          error: {
            code: resp.error?.code || 'unknown-error',
            message: resp.error?.message || 'Unknown FCM error',
          },
        };
      }
    });

    logger.info(
      `[FirebasePushService] Batch complete. Success: ${batchResponse.successCount}, Failure: ${batchResponse.failureCount}`,
    );

    return results;
  } catch (error) {
    logger.error('[FirebasePushService] Critical error sending batch', { error });

    return messages.map(() => ({
      success: false,
      error: {
        code: 'batch-network-error',
        message: 'Entire batch failed due to an exception',
      },
    }));
  }
};
