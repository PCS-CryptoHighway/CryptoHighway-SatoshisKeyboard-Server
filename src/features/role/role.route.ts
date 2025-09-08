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

const router = Router();

router.post('/', validator(createRoleRequestSchema), createRoleHandler);
router.put('/:id', validator(updateRoleRequestSchema), updateRoleHandler);
router.delete('/:id', validator(deleteRoleRequestSchema), deleteRoleHandler);
router.get('/:id', validator(getRoleRequestSchema), getRoleHandler);
router.get('/', validator(listItemRequestSchema), listRoleHandler);
router.post(
  '/:id/permissions',
  validator(addRolePermissionsRequestSchema),
  addRolePermissionsHandler,
);
router.delete(
  '/:id/permissions',
  validator(deleteRolePermissionsRequestSchema),
  deleteRolePermissionsHandler,
);

export default router;
