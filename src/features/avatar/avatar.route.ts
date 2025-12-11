import { Router } from 'express';
import { getAvatarsHandler } from './avatar.controller';

const router = Router();

router.get('/', getAvatarsHandler);

export default router;
