import { Router } from 'express';
import campaignRouter from './campaign/campaign.route';
import templateRouter from './template/template.route';
import preferenceRouter from './preference/preference.route';
import deviceRouter from './device/device.route';
import deliveryRouter from './delivery/delivery.route';

const router = Router();

router.use('/campaigns', campaignRouter);
router.use('/templates', templateRouter);
router.use('/preferences', preferenceRouter);
router.use('/devices', deviceRouter);
router.use('/deliveries', deliveryRouter);

export default router;
