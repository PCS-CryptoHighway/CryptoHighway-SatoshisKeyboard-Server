import { NextFunction, Request, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import { unknown } from 'zod';
import {
  AddRolePermissionsCommand,
  AddRolePermissionsRequest,
  CreateRoleCommand,
  CreateRoleRequest,
  DeleteRolePermissionsCommand,
  DeleteRolePermissionsRequest,
  DeleteRoleRequest,
  GetRoleRequest,
  UpdateRoleCommand,
  UpdateRoleRequest,
} from './role.types';
import { ListItemRequest } from '../../core/types/schema';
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
  const { body } = req.body as unknown as CreateRoleRequest;

  const command: CreateRoleCommand = body;

  try {
    const result = await createRole(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function updateRoleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { body, params } = req as unknown as UpdateRoleRequest;

  const command: UpdateRoleCommand = { ...body, ...params };

  try {
    const result = await updateRole(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function deleteRoleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { params } = req as unknown as DeleteRoleRequest;

  try {
    const result = await deleteRole(params.id);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getRoleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { params } = req as unknown as GetRoleRequest;

  try {
    const result = await getRole(params.id);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export const listRoleHandler = async (req: Request, res: Response, next: NextFunction) => {
  const query = req as unknown as ListItemRequest;

  try {
    const result = await listRole(query);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
};

export async function addRolePermissionsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  const { body, params } = req.body as unknown as AddRolePermissionsRequest;

  const command: AddRolePermissionsCommand = { ...body, roleId: params.id };

  try {
    const result = await addRolePermissions(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function deleteRolePermissionsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  const { params, body } = req as unknown as DeleteRolePermissionsRequest;

  const command: DeleteRolePermissionsCommand = { ...body, roleId: params.id };

  try {
    const result = await deleteRolePermissions(command);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}
