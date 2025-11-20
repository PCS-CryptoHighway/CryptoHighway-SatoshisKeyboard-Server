import {
  createFightArenaRequestSchema,
  joinFightArenaRequestSchema,
  completeFightArenaRequestSchema,
} from './fight-arena.schema';
import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import {
  createFightArenaHandler,
  joinFightArenaHandler,
  quitFightArenaHandler,
  readyToStartParticipantHandler,
  runFightArenaHandler,
  completeFightArenaHandler,
  listFightArenasHandler,
  getFightArenaHandler,
  cancelFightArenaHandler,
} from './fight-arena.controller';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router();

router.post('/', validator(createFightArenaRequestSchema), createFightArenaHandler);
router.post('/:id/join', validator(joinFightArenaRequestSchema), joinFightArenaHandler);
router.post('/:id/quit', quitFightArenaHandler);
router.post('/:id/ready', readyToStartParticipantHandler);
router.delete('/:id', cancelFightArenaHandler);
router.post('/:id/run', runFightArenaHandler);
router.post('/:id/complete', validator(completeFightArenaRequestSchema), completeFightArenaHandler);
router.get('/', validator(listItemRequestSchema), listFightArenasHandler);
router.get('/:id', getFightArenaHandler);
export default router;
