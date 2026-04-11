import { Router } from 'express';
import { claimPassiveHarvestHandler } from './tycoon.controller';

const router = Router();

router.post('/overload', claimPassiveHarvestHandler);

export default router;
