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
  assignRole,
  createRole,
  deleteRole,
  deleteRolePermissions,
  getRole,
  listRole,
  removeRole,
  updateRole,
} from './role.service';
import { ResponseModelBuilder } from '../../core/rest/responseModel';
import { roleIncludeFetchers, RoleIncludeMap } from './role.fetchers';
import { Role } from '@prisma/client';

const builder = new ResponseModelBuilder<Role, RoleIncludeMap>(roleIncludeFetchers);

/** Rol oluşturur. */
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

/** Rol günceller. */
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

/** Rol siler. */
export async function deleteRoleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { id } = req.params;

  try {
    await deleteRole(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/** Tekil rol getirir. Includes destekler. */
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

/** Rol listesini döner. */
export const listRoleHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const pageResult = await listRole(query);
    const response = await builder.toCollectionModel(pageResult, query);

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

/** Role permission ekler. */
export async function addRolePermissionsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  // 🔴 `req.params.roleId` İDİ — VE ROTA `/:id` DİYOR (2026-08-31).
  //
  // Yani değer DAİMA `undefined`; şema `roleId`yi zorunlu tuttuğu için
  // `POST/DELETE /roles/:id/permissions` **her çağrıda** doğrulamada
  // patlıyordu. Kalıcı bozuk bir uç, ve sessiz: derleyici görmez
  // (`req.params` `Record<string,string>`), test yoksa kimse bilmez.
  //
  // ⚠ Bugün ayrıca ULAŞILAMAZ (route `app.ts`e mount edilmemiş) — ama
  // ulaşılamaz olması onu DOĞRU yapmaz: mount edildiği gün ilk çağrıda
  // patlardı ve sebep bu satırda aranmazdı.
  const { id: roleId } = req.params;
  const { permissionIds } = req.body;

  const command: AddRolePermissionsCommand = { roleId, permissionIds };

  try {
    const result = await addRolePermissions(command);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcıya rol atar. */
export async function assignRoleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { roleName, userId } = req.body;
  const assignedBy = req.user!.uid;

  try {
    const result = await assignRole({ roleName, userId, assignedBy });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcıdan rol kaldırır. */
export async function removeRoleHandler(req: AuthRequest, res: Response, next: NextFunction) {
  const { roleName, userId } = req.body;

  try {
    await removeRole({ roleName, userId });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/** Role permission siler. */
export async function deleteRolePermissionsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  // 🔴 `req.params.roleId` İDİ — VE ROTA `/:id` DİYOR (2026-08-31).
  //
  // Yani değer DAİMA `undefined`; şema `roleId`yi zorunlu tuttuğu için
  // `POST/DELETE /roles/:id/permissions` **her çağrıda** doğrulamada
  // patlıyordu. Kalıcı bozuk bir uç, ve sessiz: derleyici görmez
  // (`req.params` `Record<string,string>`), test yoksa kimse bilmez.
  //
  // ⚠ Bugün ayrıca ULAŞILAMAZ (route `app.ts`e mount edilmemiş) — ama
  // ulaşılamaz olması onu DOĞRU yapmaz: mount edildiği gün ilk çağrıda
  // patlardı ve sebep bu satırda aranmazdı.
  const { id: roleId } = req.params;
  const { permissionIds, all } = req.body;

  const command: DeleteRolePermissionsCommand = { roleId, permissionIds, all };

  try {
    await deleteRolePermissions(command);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}
