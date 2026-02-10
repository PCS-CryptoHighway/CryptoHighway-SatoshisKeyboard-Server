import { Router } from 'express';
import { getShowcaseHandler, updateShowcaseHandler } from './showcase.controller';
import { authenticator } from '../../core/middlewares/auth';
import { validator } from '../../core/middlewares/validator';
import { showcaseRequestSchema } from './showcase.schema';

const router = Router();

router.use(authenticator);

router.get('/', getShowcaseHandler);
router.post('/', validator(showcaseRequestSchema), updateShowcaseHandler);

export default router;
