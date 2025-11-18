import { Router } from 'express';
import {
  cancelRoomHandler,
  changeHostHandler,
  createRoomHandler,
  getRoomHandler,
  joinRoomHandler,
  leaveRoomHandler,
  getParticipantHandler,
  submitScoreHandler,
  startGameHandler,
  mineHandler,
  getRoomListHandler,
} from './room.controller';

import {
  createRoomRequestSchema,
  joinRoomRequestSchema,
  submitScoreRequestSchema,
  mineRequestSchema,
} from './room.schema';
import { validator } from '../../../../core/middlewares/validator';
import { listItemRequestSchema } from '../../../../core/types/schema';
import { requirePermission } from '../../../../core/middlewares/permission';

const router = Router();

router.post('/', validator(createRoomRequestSchema), createRoomHandler);
router.get(
  '/',
  requirePermission('room/READ'),
  validator(listItemRequestSchema),
  getRoomListHandler,
);
router.post('/:id/join', validator(joinRoomRequestSchema), joinRoomHandler);
router.post('/:id/leave', leaveRoomHandler);
router.post('/:id/cancel', cancelRoomHandler);
// router.post('/:id/change-host', changeHostHandler);
router.get('/:id', getRoomHandler);
router.get('/:id/participant', getParticipantHandler);
router.post('/:id/submit-score', validator(submitScoreRequestSchema), submitScoreHandler);
router.post('/:id/start-game', startGameHandler);
router.post('/:id/mine', validator(mineRequestSchema), mineHandler);

export default router;
