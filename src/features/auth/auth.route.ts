import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import {
  checkEmailSchema,
  confirmVerificationSchema,
  resetPasswordSchema,
  verifyRequestSchema,
  checkUsernameSchema,
} from './auth.schema';
import {
  checkEmailHandler,
  confirmVerificationHandler,
  resetPasswordHandler,
  sendVerificationCodeHandler,
  checkUsernameHandler,
  checkUserExistenceHandler,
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

router.post('/check-email', validator(checkEmailSchema), checkEmailHandler);
router.post('/check-username', validator(checkUsernameSchema), checkUsernameHandler);
router.post('/check-user-existence', validator(checkEmailSchema), checkUserExistenceHandler);

export default router;
