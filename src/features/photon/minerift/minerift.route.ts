import { Router } from 'express';
import roomRouter from './room/room.route';

const router = Router();

router.use('/rooms', roomRouter);

export default router;
