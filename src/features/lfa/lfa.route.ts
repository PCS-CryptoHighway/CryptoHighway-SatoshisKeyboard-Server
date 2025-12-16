import { Router } from 'express';
import { claimLfaHandler, submitLfaScoreHandler, getUserLfaStatsHandler } from './lfa.controller';
import { validator } from '../../core/middlewares/validator';
import { lfaClaimSchema, lfaSubmitScoreSchema } from './lfa.schema';

const router = Router();

router.post('/claim', validator(lfaClaimSchema), claimLfaHandler);
router.post('/score', validator(lfaSubmitScoreSchema), submitLfaScoreHandler);
router.get('/stats', getUserLfaStatsHandler);

export default router;
