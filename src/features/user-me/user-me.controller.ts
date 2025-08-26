import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import {
  createAuthUser,
  getAuthUser,
  updateAuthUser,
  deleteAuthUser,
  getUserItems,
  getUserWallet,
} from './user-me.service';
import { CreateUserCommand, UpdateUserCommand } from './user-me.types';
import { HttpError } from '../../core/types/error';
import { createWallet, updateWallet } from '../wallet/wallet.service';
import { CreateWalletCommand, UpdateWalletCommand } from '../wallet/wallet.types';
import { ResponseModelBuilder } from '../../core/rest/responseModel';
import { Item } from '@prisma/client';
import { listItemRequestSchema } from '../../core/types/schema';

const itemBuilder = new ResponseModelBuilder<Item>();

/** Kimliği doğrulanmış kullanıcıyı oluşturur. */
export async function createAuthUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const command = toCreateCommand(req);
    const user = await createAuthUser(command);
    res.status(201).json({ user });
  } catch (error) {
    next(error);
  }
}

/** İstekten CreateUserCommand üretir. */
function toCreateCommand(req: AuthRequest): CreateUserCommand {
  const user = req.user;
  if (!user) throw new HttpError(401, 'Unauthorized');
  const { platform, username, avatarUrl } = req.body;
  const email = user.email;
  const id = user.uid;
  if (!email) {
    throw new HttpError(400, 'Email is required in token');
  }
  const command: CreateUserCommand = {
    id,
    username,
    email,
    status: 'ACTIVE',
    provider: user.firebase.sign_in_provider,
    identities: user.firebase.identities,
    platform,
    avatarUrl: avatarUrl,
    isVerified: user.email_verified ?? false,
  };
  return command;
}

/** Kimliği doğrulanmış kullanıcıyı günceller. */
export async function updateAuthUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const command = toUpdateCommand(req);
    const user = await updateAuthUser(command);
    res.status(201).json({ user });
  } catch (error) {
    next(error);
  }
}

/** İstekten UpdateUserCommand üretir. */
function toUpdateCommand(req: AuthRequest): UpdateUserCommand {
  const user = req.user;
  if (!user) throw new HttpError(401, 'Unauthorized');
  const { avatarUrl } = req.body;
  const id = user.uid;
  const command: UpdateUserCommand = {
    id,
    avatarUrl,
  };

  return command;
}

/** Kimliği doğrulanmış kullanıcıyı siler. */
export async function deleteAuthUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      return next(new HttpError(401, 'Unauthorized: User ID not found in token.'));
    }
    await deleteAuthUser(userId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/** Kimliği doğrulanmış kullanıcıyı getirir. */
export async function getAuthUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      return next(new HttpError(401, 'Unauthorized: User ID not found in token.'));
    }
    const user = await getAuthUser(userId);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
}

/** Kullanıcının item'larını listeler (paged/list). */
export async function getUserItemsHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    const query = listItemRequestSchema.parse({ query: req.query });
    if (!userId) {
      return next(new HttpError(401, 'Unauthorized: User ID not found in token.'));
    }
    const pageResult = await getUserItems(query, userId);
    const model = await itemBuilder.toCollectionModel(pageResult, query);
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcının cüzdanını getirir. */
export async function getUserWalletHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      return next(new HttpError(401, 'Unauthorized: User ID not found in token.'));
    }
    const wallet = await getUserWallet(userId);
    res.status(200).json(wallet);
  } catch (error) {
    next(error);
  }
}

/** Kullanıcı için cüzdan oluşturur. */
export async function createUserWalletHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    const solanaWalletAddress = req.body?.solanaWalletAddress;
    if (!userId) {
      return next(new HttpError(401, 'Unauthorized: User ID not found in token.'));
    }
    const createWalletCommand: CreateWalletCommand = {
      userId,
      usdBalance: 0,
      pcsBalance: 0,
      solanaWalletAddress,
    };
    const wallet = await createWallet(createWalletCommand);
    if (wallet) res.status(201).json(wallet);
    else res.status(204).send();
  } catch (error) {
    next(error);
  }
}

/** Kullanıcının cüzdanını günceller. */
export async function updateUserWalletHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    const { solanaWalletAddress, id } = req.body;
    if (!userId) {
      return next(new HttpError(401, 'Unauthorized: User ID not found in token.'));
    }
    const updateWalletCommand: UpdateWalletCommand = {
      solanaWalletAddress,
      id,
    };
    const wallet = updateWallet(updateWalletCommand);
    res.status(201).json(wallet);
  } catch (error) {
    next(error);
  }
}
