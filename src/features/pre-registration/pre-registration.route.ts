import { Router } from 'express';
import {
  preRegistrationRequestSchema,
  preRegistrationVerifySchema,
} from './pre-registration.schema';
import { validator } from '../../core/middlewares/validator';
import {
  preRegistrationRequestHandler,
  preRegistrationVerifyHandler,
} from './pre-registration.controller';

const router = Router();

router.post('/request', validator(preRegistrationRequestSchema), preRegistrationRequestHandler);
router.get('/verify', validator(preRegistrationVerifySchema), preRegistrationVerifyHandler);

export default router;
