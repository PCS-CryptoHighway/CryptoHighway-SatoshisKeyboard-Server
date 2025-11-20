import {
  createMergefallHandler,
  finishMergefallHandler,
  submitMergefallScoreHandler,
} from './mergefall.controller';
import { Router } from 'express';
const router = Router();

router.post('/', createMergefallHandler);
router.post('/:id/score', submitMergefallScoreHandler);
router.post('/:id/finish', finishMergefallHandler);

export default router;
