import { Router } from 'express';
import { authenticateCitadel, executeCommand } from './citadel.controller';

const router = Router();

router.post('/api/command', authenticateCitadel, executeCommand);

export default router;
