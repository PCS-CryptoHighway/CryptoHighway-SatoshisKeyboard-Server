import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import {
  createUser,
  getUser,
  updateUser,
  deleteUser,
  getUserItems,
  getUserWallet,
} from './user.service';
import { createWallet } from '../wallet/wallet.service';
import { ResponseModelBuilder } from '../../core/rest/responseModel';
import { Item } from '@prisma/client';
import { listItemRequestSchema } from '../../core/types/schema';
import { toCreateCommand, toUpdateCommand } from './user.mapper';
import { UserItemView } from './user.types';

const userItemBuilder = new ResponseModelBuilder<UserItemView>();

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
    const model = await userItemBuilder.toCollectionModel(result, query);
    res.status(200).json(model);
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
