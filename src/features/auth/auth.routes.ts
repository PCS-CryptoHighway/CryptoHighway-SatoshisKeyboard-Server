import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { confirmVerificationSchema, verifyRequestSchema } from './auth.schema';
import { confirmVerificationHandler, sendVerificationCodeHandler } from './auth.controller';

const router = Router();

// TODO: openapi dökümanları yazılacak

router.post('/verifications', validator(verifyRequestSchema), sendVerificationCodeHandler);

router.post(
  '/verifications/confirm',
  validator(confirmVerificationSchema),
  confirmVerificationHandler,
);

export default router;
