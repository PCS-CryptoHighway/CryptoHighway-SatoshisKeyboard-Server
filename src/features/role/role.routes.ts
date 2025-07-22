import { Router } from 'express';
import { validator } from '../../core/middlewares/validator';
import { listItemRequestSchema } from '../../core/types/schema';
import {
  createRoleRequestSchema,
  deleteRoleRequestSchema,
  updateRoleRequestSchema,
  addRolePermissionsRequestSchema,
  deleteRolePermissionsRequestSchema,
  getRoleRequestSchema,
} from './role.schema';
import {
  addRolePermissionsHandler,
  createRoleHandler,
  deleteRoleHandler,
  deleteRolePermissionsHandler,
  getRoleHandler,
  listRoleHandler,
  updateRoleHandler,
} from './role.controller';
import { requirePermission } from '../../core/middlewares/permission';

const router = Router();

// TODO: openapi dökümanı yazılacak role endpointleri

router.post(
  '/',
  requirePermission('role/CREATE', ['ADMIN']),
  validator(createRoleRequestSchema),
  createRoleHandler,
);
router.put(
  '/:id',
  requirePermission('role/UPDATE', ['ADMIN']),
  validator(updateRoleRequestSchema),
  updateRoleHandler,
);
router.delete(
  '/:id',
  requirePermission('role/DELETE', ['ADMIN']),
  validator(deleteRoleRequestSchema),
  deleteRoleHandler,
);
router.get(
  '/:id',
  requirePermission('role/READ', ['ADMIN']),
  validator(getRoleRequestSchema),
  getRoleHandler,
);
router.get(
  '/',
  requirePermission('role/READ', ['ADMIN']),
  validator(listItemRequestSchema),
  listRoleHandler,
);
router.post(
  '/:id/permissions',
  requirePermission('role/ADD_PERMISSION', ['ADMIN']),
  validator(addRolePermissionsRequestSchema),
  addRolePermissionsHandler,
);
router.delete(
  '/:id/permissions',
  requirePermission('role/DELETE_PERMISSION', ['ADMIN']),
  validator(deleteRolePermissionsRequestSchema),
  deleteRolePermissionsHandler,
);

export default router;
