import { Router } from 'express';
import {
  preRegistrationRequestSchema,
  preRegistrationVerifySchema,
} from './pre-registration.schema';
import { validator } from '../../core/middlewares/validator';
import {
  preRegistrationRequestHandler,
  preRegistrationVerifyHandler,
  getPreRegistrationsHandler,
} from './pre-registration.controller';
import { authenticator } from '../../core/middlewares/auth';
import { listItemRequestSchema } from '../../core/types/schema';

const router = Router();

router.post('/request', validator(preRegistrationRequestSchema), preRegistrationRequestHandler);
router.get('/verify', validator(preRegistrationVerifySchema), preRegistrationVerifyHandler);
router.get('/', authenticator, validator(listItemRequestSchema), getPreRegistrationsHandler);

export default router;
