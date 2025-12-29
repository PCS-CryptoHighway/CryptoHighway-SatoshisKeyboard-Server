import { Router } from 'express';
import * as refundController from './refund.controller';
import { authenticator } from '../../core/middlewares/auth';

const router = Router();

// Admin routes (requires authentication)
router.post('/process', authenticator, refundController.processRefund);
router.get('/list', authenticator, refundController.listRefunds);
router.get('/:id', authenticator, refundController.getRefund);

// Google Play RTDN Webhook (no auth - Pub/Sub uses service account)
// IMPORTANT: Bu endpoint için IP whitelist veya signature verification eklenebilir
router.post('/webhook/google', refundController.handleGoogleWebhook);

export default router;
