import { Router } from 'express';
import { claimLfaHandler } from './lfa.controller';
import { validator } from '../../core/middlewares/validator';
import { lfaClaimSchema } from './lfa.schema';

const router = Router();

router.post('/claim', validator(lfaClaimSchema), claimLfaHandler);

export default router;
