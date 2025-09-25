import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import {
  createUser,
  getUser,
  updateUser,
  deleteUser,
  getUserItems,
  getUserWallet,
  listUsers,
} from './user.service';
import { listItemRequestSchema } from '../../core/types/schema';
import { toCreateCommand, toUpdateCommand } from './user.mapper';

/** Kimliği doğrulanmış kullanıcıyı oluşturur. */
export async function createUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const command = toCreateCommand(req);
    const user = await createUser(command);
    res.status(201).json(user);
  } catch (error) {
    next(error);
  }
}

/** Kimliği doğrulanmış kullanıcıyı günceller. */
export async function updateUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const command = toUpdateCommand(req);
    const user = await updateUser(command);
    res.status(201).json(user);
  } catch (error) {
    next(error);
  }
}

/** Kimliği doğrulanmış kullanıcıyı siler. */
export async function deleteUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    await deleteUser(userId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/** Kimliği doğrulanmış kullanıcıyı getirir. */
export async function getUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    const user = await getUser(userId);
    res.status(200).json(user);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcının item'larını listeler (paged/list). */
export async function getUserItemsHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await getUserItems(query, userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcının cüzdanını getirir. */
export async function getUserWalletHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { id: userId } = req.params;
    const wallet = await getUserWallet(userId);
    res.status(200).json(wallet);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcıları listeler (paged/list). */
export async function listUsersHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const query = listItemRequestSchema.parse({ query: req.query });
    const result = await listUsers(query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
