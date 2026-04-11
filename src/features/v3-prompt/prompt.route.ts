import { Router } from 'express';
import { getRadarIntelHandler, executePromptHandler } from './prompt.controller';

const router = Router();

router.get('/radar', getRadarIntelHandler);
router.post('/execute', executePromptHandler);

export default router;
