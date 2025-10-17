import { Router } from 'express';
import { createMatchHandler, finishMatchAndSubmitScoreHandler } from './match.controller';
import { createMatchRequestSchema, finishMatchAndSubmitScoreRequestSchema } from './match.schema';
import { validator } from '../../../core/middlewares/validator';

const router = Router();

router.post('/', validator(createMatchRequestSchema), createMatchHandler);
router.post(
  '/:id/finish',
  validator(finishMatchAndSubmitScoreRequestSchema),
  finishMatchAndSubmitScoreHandler,
);

export default router;
