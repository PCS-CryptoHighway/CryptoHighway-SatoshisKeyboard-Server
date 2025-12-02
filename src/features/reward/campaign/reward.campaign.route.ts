import { Router } from 'express';
import {
  createRewardCampaignHandler,
  getRewardCampaignByIdHandler,
  getRewardCampaignsHandler,
} from './reward.campaign.controller';
import { validator } from '../../../core/middlewares/validator';
import { requirePermission } from '../../../core/middlewares/permission';
import { createRewardCampaignRequestSchema } from './reward.campaign.schema';

const router = Router();

router.post(
  '/',
  validator(createRewardCampaignRequestSchema),
  requirePermission('reward/campaign/CREATE', ['ADMIN']),
  createRewardCampaignHandler,
);

router.get(
  '/:id',
  requirePermission('reward/campaign/READ', ['ADMIN']),
  getRewardCampaignByIdHandler,
);

router.get(
  '/',
  requirePermission('reward/campaign/READ', ['ADMIN']),
  getRewardCampaignsHandler,
);

export default router;


