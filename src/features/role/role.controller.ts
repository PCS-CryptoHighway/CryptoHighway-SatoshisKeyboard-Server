import { NextFunction, Request, Response } from 'express';
import { AuthRequest } from '../../core/types/request';
import {
  AddRolePermissionsCommand,
  CreateRoleCommand,
  DeleteRolePermissionsCommand,
  UpdateRoleCommand,
} from './role.types';
import { listItemRequestSchema, requestSchema } from '../../core/types/schema';
import {
  addRolePermissions,
  createRole,
  deleteRole,
  deleteRolePermissions,
  getRole,
  listRole,
  updateRole,
} from './role.service';
import { ResponseModelBuilder } from '../../core/rest/responseModel';
import { roleIncludeFetchers, RoleIncludeMap } from './role.fetchers';
import { Role } from '@prisma/client';

const builder = new ResponseModelBuilder<Role, RoleIncludeMap>(roleIncludeFetchers);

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
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function deleteRoleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { id } = req.params;

  try {
    await deleteRole(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function getRoleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { id } = req.params;
  const query = requestSchema.parse({ query: req.query });
  try {
    const result = await getRole(id);
    const responseModel = await builder.toModel(result, query);
    res.status(200).json(responseModel);
  } catch (error) {
    next(error);
  }
}

export const listRoleHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const pageResult = await listRole(query);
    const response = await builder.toPageModel(
      pageResult.data,
      query,
      pageResult.page,
      pageResult.size,
      pageResult.totalItems,
    );

    res.status(200).json(response);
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
    await deleteRolePermissions(command);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}
