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

router.post('/', validator(createPermissionRequestSchema), createPermissionHandler);

router.put('/:id', validator(updatePermissionRequestSchema), updatePermissionHandler);

router.delete('/:id', validator(permissionIdParamSchema), deletePermissionHandler);

router.get('/:id', validator(permissionIdParamSchema), getPermissionHandler);

router.get('/', validator(listItemRequestSchema), listPermissionHandler);

export default router;
