import { Router } from 'express';
import campaignRouter from './campaign/campaign.route';
import templateRouter from './template/template.route';
import preferenceRouter from './preference/preference.route';
import deviceRouter from './device/device.route';

const router = Router();

router.use('/campaigns', campaignRouter);
router.use('/templates', templateRouter);
router.use('/preferences', preferenceRouter);
router.use('/devices', deviceRouter);

export default router;
