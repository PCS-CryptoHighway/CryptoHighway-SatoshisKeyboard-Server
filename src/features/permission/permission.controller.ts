import { NextFunction, Request, Response } from 'express';
import {
  createPermission,
  updatePermission,
  deletePermission,
  getPermission,
  listPermission,
} from './permission.service';
import { listItemRequestSchema } from '../../core/types/schema';

export async function createPermissionHandler(req: Request, res: Response, next: NextFunction) {
  const { resourceName, action } = req.body;
  try {
    const result = await createPermission({ resourceName, action });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

/** Permission günceller. */
export async function updatePermissionHandler(req: Request, res: Response, next: NextFunction) {
  const { id } = req.params;
  const { resourceName, action } = req.body;
  try {
    const result = await updatePermission({ id, resourceName, action });
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/** Permission siler. */
export async function deletePermissionHandler(req: Request, res: Response, next: NextFunction) {
  const { id } = req.params;
  try {
    await deletePermission(id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/** Tekil permission getirir. */
export async function getPermissionHandler(req: Request, res: Response, next: NextFunction) {
  const { id } = req.params;
  try {
    const result = await getPermission(id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/** Permission listesini döner. */
export const listPermissionHandler = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listPermission(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};
