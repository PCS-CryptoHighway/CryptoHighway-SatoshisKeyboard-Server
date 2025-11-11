import logger from '../config/logger';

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

// TODO: Implement real Firebase Admin SDK sendEach method
export const sendPushNotificationBatch = async (messages: FcmMessage[]): Promise<FcmResponse[]> => {
  logger.info(`[FirebasePushService] Simulating sending ${messages.length} messages...`);

  const results: FcmResponse[] = messages.map(msg => {
    if (msg.token === 'INVALID_TOKEN_FOR_TESTING') {
      return {
        success: false,
        error: {
          code: 'messaging/registration-token-not-registered',
          message: 'The provided registration token is not registered.',
        },
      };
    }
    return {
      success: true,
      messageId: `fake-fcm-id-${Math.random().toString(36).substring(2, 10)}`,
    };
  });

  await new Promise(resolve => setTimeout(resolve, 250));

  logger.info(`[FirebasePushService] Simulation complete.`);
  return results;
};
