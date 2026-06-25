import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { appleWebhookSchema, googleWebhookSchema } from './subscription.schema';
import { handleAppleWebhookHandler, handleGoogleWebhookHandler } from './subscription.controller';

/**
 * PUBLIC abonelik webhook router'ı — app.ts'te `authenticator`'dan ÖNCE mount edilir.
 *
 * Apple App Store Server Notifications V2 ve Google Play RTDN, server-to-server
 * çağrılardır ve Firebase Bearer token İÇERMEZ. Daha önce bu route'lar
 * `/subscriptions` altında auth'un ARKASINDA mount edildiği için gerçek
 * webhook'lar 401 alıp ÖLÜYORDU (yenileme/iptal/iade/expire işlenmiyordu —
 * audit CRITICAL). Webhook'lar kendi içlerinde doğrulanır: Apple JWS imza
 * (processAppleWebhook), Google Pub/Sub.
 */
const router = Router();
router.post('/apple', validator(appleWebhookSchema), handleAppleWebhookHandler);
router.post('/google', validator(googleWebhookSchema), handleGoogleWebhookHandler);
export default router;
