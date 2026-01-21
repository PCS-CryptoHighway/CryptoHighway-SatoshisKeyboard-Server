import { Router } from 'express';
import {
  claimLfa3Handler,
  submitLfa3ScoreHandler,
  getUserLfa3StatsHandler,
} from './lfa3.controller';
import { validator } from '../../core/middlewares/validator';
import { lfa3ClaimSchema, lfa3SubmitScoreSchema } from './lfa3.schema';

const router = Router();

router.post('/claim', validator(lfa3ClaimSchema), claimLfa3Handler);
router.post('/score', validator(lfa3SubmitScoreSchema), submitLfa3ScoreHandler);
router.get('/stats', getUserLfa3StatsHandler);

export default router;
