import { Router } from 'express';
import {
  createWalletRequestSchema,
  getWalletRequestSchema,
  updateWalletRequestSchema,
} from './wallet.schema';
import { validator } from '../../core/middlewares/validator';
import { requirePermission } from '../../core/middlewares/permission';
import {
  createWalletHandler,
  getWalletHandler,
  listWalletHandler,
  updateWalletHandler,
} from './wallet.controller';
import { listItemRequestSchema } from '../../core/types/schema';

const router = Router();

/**
 * Wallet Routes
 * POST   /      -> Cüzdan oluştur
 * PUT    /:id   -> Cüzdan güncelle
 * GET    /:id   -> Cüzdan getir (includes destekler)
 * GET    /      -> Cüzdan listele
 */
router.post(
  '/',
  requirePermission('wallet/CREATE', ['ADMIN']),
  validator(createWalletRequestSchema),
  createWalletHandler,
);

router.put(
  '/:id',
  requirePermission('wallet/UPDATE', ['ADMIN']),
  validator(updateWalletRequestSchema),
  updateWalletHandler,
);

router.get(
  '/:id',
  requirePermission('wallet/READ', ['ADMIN']),
  validator(getWalletRequestSchema),
  getWalletHandler,
);

router.get(
  '/',
  requirePermission('wallet/QUERY', ['ADMIN']),
  validator(listItemRequestSchema),
  listWalletHandler,
);

export default router;
