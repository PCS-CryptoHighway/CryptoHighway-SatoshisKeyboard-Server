import { Router } from 'express';
import {
  createNotificationTemplateHandler,
  createNotificationTemplateVariantHandler,
  getNotificationTemplateByIdHandler,
  getNotificationTemplatesHandler,
  getNotificationVariantTemplatesHandler,
} from './template.controller';
import { validator } from '../../../core/middlewares/validator';
import {
  createNotificationTemplateRequestSchema,
  createNotificationTemplateVariantRequestSchema,
} from './template.schema';
import { listItemRequestSchema } from '../../../core/types/schema';
import { requirePermission } from '../../../core/middlewares/permission';

const router = Router();

router.post(
  '/',
  validator(createNotificationTemplateRequestSchema),
  requirePermission('notification/template/CREATE', ['ADMIN']),
  createNotificationTemplateHandler,
);
router.post(
  '/:id/variants',
  validator(createNotificationTemplateVariantRequestSchema),
  requirePermission('notification/template/CREATE', ['ADMIN']),
  createNotificationTemplateVariantHandler,
);
router.get(
  '/',
  validator(listItemRequestSchema),
  requirePermission('notification/template/READ', ['ADMIN']),
  getNotificationTemplatesHandler,
);
router.get(
  '/:id',
  requirePermission('notification/template/READ', ['ADMIN']),
  getNotificationTemplateByIdHandler,
);
router.get(
  '/:id/variants',
  validator(listItemRequestSchema),
  requirePermission('notification/template/READ', ['ADMIN']),
  getNotificationVariantTemplatesHandler,
);

export default router;
