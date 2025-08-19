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
import { ResponseModelBuilder } from '../../core/rest/response';
import { Item } from '@prisma/client';
import { listItem } from '../item/item.service';
import { listItemRequestSchema } from '../../core/types/schema';

const itemBuilder = new ResponseModelBuilder<Item>();

export async function createAuthUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const command = toCreateCommand(req);
    const user = await createAuthUser(command);
    res.status(201).json({ user });
  } catch (error) {
    next(error);
  }
}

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

export async function updateAuthUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const command = toUpdateCommand(req);
    const user = await updateAuthUser(command);
    res.status(201).json({ user });
  } catch (error) {
    next(error);
  }
}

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

export async function getUserItemsHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    const query = listItemRequestSchema.parse({ query: req.query });
    if (!userId) {
      return next(new HttpError(401, 'Unauthorized: User ID not found in token.'));
    }
    const parsedQuery = listItemRequestSchema.parse({ query: req.query }).query;
    const originalQuery = parsedQuery.query;
    let newQuery: string[];

    const userQueryString = `userId==${userId}`;

    if (!originalQuery) {
      newQuery = [userQueryString];
    } else if (Array.isArray(originalQuery)) {
      newQuery = [...originalQuery, userQueryString];
    } else {
      newQuery = [originalQuery, userQueryString];
    }

    const modifiedRequest = {
      query: {
        ...parsedQuery,
        query: newQuery,
      },
    };
    const pageResult = await listItem(modifiedRequest);
    const model = await itemBuilder.toPageModel(
      pageResult.data,
      query,
      pageResult.page,
      pageResult.size,
      pageResult.totalItems,
    );
    res.status(200).json(model);
  } catch (error) {
    next(error);
  }
}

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

export async function createUserWalletHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    const { solanaWalletAddress } = req.body;
    if (!userId) {
      return next(new HttpError(401, 'Unauthorized: User ID not found in token.'));
    }
    const createWalletCommand: CreateWalletCommand = {
      userId,
      usdBalance: 0,
      pcsBalance: 0,
      solanaWalletAddress,
    };
    const wallet = createWallet(createWalletCommand);
    res.status(201).json(wallet);
  } catch (error) {
    next(error);
  }
}

export async function updateUserWalletHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    const { solanaWalletAddress } = req.body;
    if (!userId) {
      return next(new HttpError(401, 'Unauthorized: User ID not found in token.'));
    }
    const updateWalletCommand: UpdateWalletCommand = {
      solanaWalletAddress,
    };
    const wallet = updateWallet(updateWalletCommand);
    res.status(201).json(wallet);
  } catch (error) {
    next(error);
  }
}
