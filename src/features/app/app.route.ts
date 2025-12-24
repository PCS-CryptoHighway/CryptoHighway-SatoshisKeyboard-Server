import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { requirePermission } from '../../core/middlewares/permission';
import {
  createAppInfoRequestSchema,
  updateAppInfoRequestSchema,
  getAppInfoByPlatformRequestSchema,
} from './app.schema';
import {
  createAppInfoHandler,
  updateAppInfoHandler,
  getAppInfoByPlatformHandler,
} from './app.controller';

const publicRouter = Router();

publicRouter.get(
  '/:platform',
  validator(getAppInfoByPlatformRequestSchema),
  getAppInfoByPlatformHandler,
);

const protectedRouter = Router();

protectedRouter.post(
  '/',
  requirePermission('appInfo/CREATE', ['ADMIN']),
  validator(createAppInfoRequestSchema),
  createAppInfoHandler,
);

protectedRouter.put(
  '/:platform',
  requirePermission('appInfo/UPDATE', ['ADMIN']),
  validator(updateAppInfoRequestSchema),
  updateAppInfoHandler,
);

export { publicRouter as appInfoPublicRouter, protectedRouter as appInfoProtectedRouter };
