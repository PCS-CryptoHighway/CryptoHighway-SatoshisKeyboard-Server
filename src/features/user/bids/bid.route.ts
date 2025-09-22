import { Router } from 'express';
import { validator } from '../../../core/middlewares/validator';
import { listBidHandler } from './bid.controller';
import { listItemRequestSchema } from '../../../core/types/schema';

const router = Router({ mergeParams: true });

router.get('/', validator(listItemRequestSchema), listBidHandler);

export default router;
