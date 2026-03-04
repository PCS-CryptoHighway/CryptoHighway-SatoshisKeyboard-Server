import { Router } from 'express';
import { refineItemHandler, getPreviewHandler, getBlueprintsHandler } from './refinement.controller';
import { validator } from '../../core/middlewares/validator';
import { RefineItemRequestSchema } from './refinement.schema';

const router = Router();

/**
 * Refinement Routes
 */

// Get all item blueprints (Scaling stats)
router.get('/blueprints', getBlueprintsHandler);

// Get preview of next level (Cost, Chance, Materials)
router.get('/preview/:userItemId', getPreviewHandler);

// Attempt to refine item
router.post('/refine', validator(RefineItemRequestSchema), refineItemHandler);

export default router;
