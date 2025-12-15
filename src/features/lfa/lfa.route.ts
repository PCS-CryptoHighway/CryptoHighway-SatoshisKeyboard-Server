import { Router } from 'express';
import { claimLfaHandler, submitLfaScoreHandler } from './lfa.controller';
import { validator } from '../../core/middlewares/validator';
import { lfaClaimSchema, lfaSubmitScoreSchema } from './lfa.schema';

const router = Router();

router.post('/claim', validator(lfaClaimSchema), claimLfaHandler);
router.post('/score', validator(lfaSubmitScoreSchema), submitLfaScoreHandler);

export default router;
