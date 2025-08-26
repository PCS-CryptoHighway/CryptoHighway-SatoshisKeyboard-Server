import { Router } from 'express';
import { requirePermission } from '../../core/middlewares/permission';
import { validateConfigValue } from './configuration.middleware';
import { listItemRequestSchema } from '../../core/types/schema';
import { validator } from '../../core/middlewares/validator';
import {
  createConfigurationRequestSchema,
  deleteConfigurationRequestSchema,
  getConfigurationRequestSchema,
  updateConfigurationRequestSchema,
} from './configuration.schema';
import {
  createConfigurationHandler,
  deleteConfigurationHandler,
  getConfigurationHandler,
  listConfigurationHandler,
  updateConfigurationHandler,
} from './configuration.controller';

const router = Router();

/**
 * Configuration Routes
 * POST   /      -> Konfigürasyon oluştur
 * PUT    /:id   -> Konfigürasyon güncelle
 * DELETE /:id   -> Konfigürasyon sil
 * GET    /:id   -> Konfigürasyon getir
 * GET    /      -> Konfigürasyon listele
 */
router.post(
  '/',
  requirePermission('configuration/CREATE', ['ADMIN']),
  validator(createConfigurationRequestSchema),
  validateConfigValue,
  createConfigurationHandler,
);

router.put(
  '/:id',
  requirePermission('configuration/UPDATE', ['ADMIN']),
  validator(updateConfigurationRequestSchema),
  validateConfigValue,
  updateConfigurationHandler,
);

router.delete(
  '/:id',
  requirePermission('configuration/CREATE', ['ADMIN']),
  validator(deleteConfigurationRequestSchema),
  deleteConfigurationHandler,
);

router.get(
  '/:id',
  requirePermission('configuration/CREATE', ['ADMIN']),
  validator(getConfigurationRequestSchema),
  getConfigurationHandler,
);

router.get(
  '/',
  requirePermission('configuration/CREATE', ['ADMIN']),
  validator(listItemRequestSchema),
  listConfigurationHandler,
);

export default router;
