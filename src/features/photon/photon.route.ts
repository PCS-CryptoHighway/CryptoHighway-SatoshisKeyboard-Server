import { Router } from 'express';
import keyRouter from './key/key.route';
import roomRouter from './room/room.route';
import { validateApiKey } from './photon.middleware';
import { validator } from '../../core/middlewares/validator';
import { listItemRequestSchema } from '../../core/types/schema';
import { getRoomListHandler } from './room/room.controller';
import matchRouter from './match/match.route';

const router = Router();

router.use('/key', keyRouter);
router.get('/rooms', validator(listItemRequestSchema), getRoomListHandler);
router.use('/rooms', validateApiKey(['room:create', 'room:join']), roomRouter);
router.use('/matches', validateApiKey(['score:submit']), matchRouter);

export default router;
