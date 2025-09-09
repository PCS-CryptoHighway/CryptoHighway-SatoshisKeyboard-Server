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
  validator(createConfigurationRequestSchema),
  validateConfigValue,
  createConfigurationHandler,
);

router.put(
  '/:id',
  validator(updateConfigurationRequestSchema),
  validateConfigValue,
  updateConfigurationHandler,
);

router.delete('/:id', validator(deleteConfigurationRequestSchema), deleteConfigurationHandler);

router.get('/:id', validator(getConfigurationRequestSchema), getConfigurationHandler);

router.get('/', validator(listItemRequestSchema), listConfigurationHandler);

export default router;
