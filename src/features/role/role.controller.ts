import { NextFunction, Request, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import {
  AddRolePermissionsCommand,
  CreateRoleCommand,
  DeleteRolePermissionsCommand,
  UpdateRoleCommand,
} from './role.types';
import { listItemRequestSchema } from '../../core/types/schema';
import {
  addRolePermissions,
  createRole,
  deleteRole,
  deleteRolePermissions,
  getRole,
  listRole,
  updateRole,
} from './role.service';

//TODO: Role endpoint testleri yazılacak

export async function createRoleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { name, status } = req.body;

  const command: CreateRoleCommand = { name, status };

  try {
    const result = await createRole(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function updateRoleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { id } = req.params;
  const { name, status } = req.body;

  const command: UpdateRoleCommand = { id, name, status };

  try {
    const result = await updateRole(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function deleteRoleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { id } = req.params;

  try {
    const result = await deleteRole(id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getRoleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { id } = req.params;

  try {
    const result = await getRole(id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export const listRoleHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listRole(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export async function addRolePermissionsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  const { roleId } = req.params;
  const { permissionIds } = req.body;

  const command: AddRolePermissionsCommand = { roleId, permissionIds };

  try {
    const result = await addRolePermissions(command);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function deleteRolePermissionsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  const { roleId } = req.params;
  const { permissionIds, all } = req.body;

  const command: DeleteRolePermissionsCommand = { roleId, permissionIds, all };

  try {
    const result = await deleteRolePermissions(command);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
