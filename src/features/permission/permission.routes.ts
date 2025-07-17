import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { requirePermission } from '../../core/middlewares/permission';
import {
  createPermissionRequestSchema,
  updatePermissionRequestSchema,
  permissionIdParamSchema,
} from './permission.schema';
import {
  createPermissionHandler,
  updatePermissionHandler,
  deletePermissionHandler,
  getPermissionHandler,
  listPermissionHandler,
} from './permission.controller';
import { listItemRequestSchema } from '../../core/types/schema';

const router = Router();

// TODO: openapi dökümanı yazılacak

router.post(
  '/',
  requirePermission('permission/CREATE', ['ADMIN']),
  validator(createPermissionRequestSchema),
  createPermissionHandler,
);

router.put(
  '/:id',
  requirePermission('permission/UPDATE', ['ADMIN']),
  validator(updatePermissionRequestSchema),
  updatePermissionHandler,
);

router.delete(
  '/:id',
  requirePermission('permission/DELETE', ['ADMIN']),
  validator(permissionIdParamSchema),
  deletePermissionHandler,
);

router.get(
  '/:id',
  requirePermission('permission/READ', ['ADMIN']),
  validator(permissionIdParamSchema),
  getPermissionHandler,
);

router.get(
  '/',
  requirePermission('permission/READ', ['ADMIN']),
  validator(listItemRequestSchema),
  listPermissionHandler,
);

export default router;
