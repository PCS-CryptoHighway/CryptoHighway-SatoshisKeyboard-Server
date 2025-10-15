import { Router } from 'express';
import {
  cancelRoomHandler,
  changeHostHandler,
  createRoomHandler,
  getRoomHandler,
  joinRoomHandler,
  leaveRoomHandler,
} from './room.controller';
import { createRoomRequestSchema, joinRoomRequestSchema } from './room.schema';
import { validator } from '../../../core/middlewares/validator';

const router = Router();

router.post('/', validator(createRoomRequestSchema), createRoomHandler);
router.post('/:id/join', validator(joinRoomRequestSchema), joinRoomHandler);
router.post('/:id/leave', leaveRoomHandler);
router.post('/:id/cancel', cancelRoomHandler);
router.post('/:id/change-host', changeHostHandler);
router.get('/:id', getRoomHandler);

export default router;
