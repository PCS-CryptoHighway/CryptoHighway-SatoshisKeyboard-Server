import { Router } from 'express';
import {
  createNotificationCampaignHandler,
  executeNotificationCampaignHandler,
  getNotificationCampaignByIdHandler,
  getNotificationCampaignsHandler,
  getNotificationCampaignRunsHandler,
  updateNotificationCampaignHandler,
} from './campaign.controller';
import { requirePermission } from '../../../core/middlewares/permission';
import { validator } from '../../../core/middlewares/validator';
import {
  createNotificationCampaignRequestSchema,
  updateNotificationCampaignRequestSchema,
} from './campaign.schema';

const router = Router();

router.post(
  '/',
  validator(createNotificationCampaignRequestSchema),
  requirePermission('notification/campaign/CREATE', ['ADMIN']),
  createNotificationCampaignHandler,
);
router.get(
  '/runs',
  requirePermission('notification/campaign/READ', ['ADMIN']),
  getNotificationCampaignRunsHandler,
);
router.get(
  '/:id',
  requirePermission('notification/campaign/READ', ['ADMIN']),
  getNotificationCampaignByIdHandler,
);
router.get(
  '/',
  requirePermission('notification/campaign/READ', ['ADMIN']),
  getNotificationCampaignsHandler,
);
router.put(
  '/:id',
  validator(updateNotificationCampaignRequestSchema),
  requirePermission('notification/campaign/UPDATE', ['ADMIN']),
  updateNotificationCampaignHandler,
);
router.post(
  '/:id/execute',
  requirePermission('notification/campaign/EXECUTE', ['ADMIN']),
  executeNotificationCampaignHandler,
);

export default router;
