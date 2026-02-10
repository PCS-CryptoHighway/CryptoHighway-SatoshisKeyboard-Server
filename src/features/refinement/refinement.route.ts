import { Router } from 'express';
import { refineItemHandler } from './refinement.controller';
import { validator } from '../../core/middlewares/validator';
import { RefineItemRequestSchema } from './refinement.schema';

const router = Router();

/**
 * Refinement Routes
 * POST /refine -> Attempt to refine item
 */
router.post('/refine', validator(RefineItemRequestSchema), refineItemHandler);

export default router;
