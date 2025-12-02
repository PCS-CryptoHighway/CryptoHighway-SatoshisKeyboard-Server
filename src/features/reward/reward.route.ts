import { Router } from 'express';
import campaignRouter from './campaign/reward.campaign.route';

const router = Router();

router.use('/campaigns', campaignRouter);

export default router;


