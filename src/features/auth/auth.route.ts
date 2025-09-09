import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { confirmVerificationSchema, resetPasswordSchema, verifyRequestSchema } from './auth.schema';
import {
  confirmVerificationHandler,
  resetPasswordHandler,
  sendVerificationCodeHandler,
} from './auth.controller';

const router = Router();

/**
 * Auth Routes
 * POST /verifications         -> Doğrulama kodu gönder
 * POST /verifications/confirm -> Doğrulama kodunu onayla
 */

router.post('/verifications', validator(verifyRequestSchema), sendVerificationCodeHandler);

router.post(
  '/verifications/confirm',
  validator(confirmVerificationSchema),
  confirmVerificationHandler,
);

router.post('/reset-password', validator(resetPasswordSchema), resetPasswordHandler);

export default router;
