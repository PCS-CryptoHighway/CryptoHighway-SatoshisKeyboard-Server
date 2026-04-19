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
    logger.error('[Apple-v3] webhook error', error);
    // Always return 200 to Apple to prevent retries
    return res.sendStatus(200);
  }
};
