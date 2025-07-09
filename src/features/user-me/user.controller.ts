import { AuthRequest } from '../../core/types/request';
import { NextFunction, Response } from 'express';
import {
  createAuthUser,
  getAuthUser,
  updateAuthUser,
  deleteAuthUser,
  sendVerificationCode,
} from './user.service';
import { CreateUserCommand, UpdateUserCommand } from './user.types';
import { HttpError } from '../../core/types/error';
import { providerMap } from '../../utils/providerMap';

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
    provider: providerMap[user.firebase.sign_in_provider],
    platform,
    avatarUrl: avatarUrl ?? user.picture,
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
    await deleteAuthUser(req.user!.uid);
    res.status(200).json({ message: 'User deleted' });
  } catch (error) {
    next(error);
  }
}

export async function getAuthUserHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const user = await getAuthUser(req.user!.uid);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
}
