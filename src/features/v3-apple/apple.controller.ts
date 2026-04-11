import { Request, Response, NextFunction } from 'express';
import logger from '../../core/config/logger';

/**
 * Apple StoreKit v2 Server-to-Server notification webhook.
 * Receives JWS signed transaction payloads from Apple.
 */
export const webhookV2 = async (req: Request, res: Response, _next: NextFunction) => {
  try {
    const { signedPayload } = req.body;

    if (!signedPayload) {
      logger.warn('[Apple] webhook received without signedPayload');
      return res.sendStatus(200);
    }

    // TODO: Verify JWS signature using Apple's root certificate
    // TODO: Decode payload and process transaction
    // TODO: Credit TIME_REVERSAL_CORE or other IAP items to user inventory

    logger.info('[Apple] webhook received', {
      payloadLength: signedPayload.length,
    });

    return res.sendStatus(200);
  } catch (error) {
    logger.error('[Apple] webhook error', error);
    return res.sendStatus(200); // Always 200 to Apple
  }
};
