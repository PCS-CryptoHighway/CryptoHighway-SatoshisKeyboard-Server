import { Router } from 'express';
import { clickHandler } from './click.controller';

const router = Router();
router.post('/', clickHandler);

export default router;
